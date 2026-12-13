import 'server-only';
import crypto from 'node:crypto';

/*
  Cliente mínimo da API da Pluggy (Open Finance), sem SDK.
  Variáveis de ambiente (só no servidor):
    PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET  credenciais do painel da Pluggy
    PLUGGY_WEBHOOK_SECRET                   segredo do webhook cadastrado no painel (whsec_...)
  - POST /auth devolve uma apiKey que vale 2 horas; ela fica em memória por 1h50.
  - O connect token (POST /connect_token) vale 30 minutos e é o único dado que vai para o navegador.
  - Transações pela rota paginada por cursor /v2/transactions (a /transactions antiga sai do ar em 2027).
*/

const BASE = 'https://api.pluggy.ai';

export function pluggyConfigurado() {
  return Boolean(process.env.PLUGGY_CLIENT_ID && process.env.PLUGGY_CLIENT_SECRET);
}

let chaveEmCache: { valor: string; expira: number } | null = null;

async function apiKey() {
  if (chaveEmCache && chaveEmCache.expira > Date.now()) return chaveEmCache.valor;
  const resposta = await fetch(`${BASE}/auth`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ clientId: process.env.PLUGGY_CLIENT_ID, clientSecret: process.env.PLUGGY_CLIENT_SECRET }),
    cache: 'no-store',
  });
  if (!resposta.ok) throw new Error(`Pluggy recusou as credenciais (HTTP ${resposta.status}).`);
  const dados = (await resposta.json()) as { apiKey?: string };
  if (!dados.apiKey) throw new Error('Pluggy não devolveu a chave de acesso.');
  chaveEmCache = { valor: dados.apiKey, expira: Date.now() + 110 * 60 * 1000 };
  return dados.apiKey;
}

async function chamar<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  const chave = await apiKey();
  const resposta = await fetch(`${BASE}${caminho}`, {
    ...init,
    headers: { 'content-type': 'application/json', 'X-API-KEY': chave, ...(init.headers || {}) },
    cache: 'no-store',
  });
  if (resposta.status === 401) chaveEmCache = null;
  if (!resposta.ok) {
    const corpo = await resposta.text().catch(() => '');
    throw Object.assign(new Error(`Pluggy ${init.method || 'GET'} ${caminho.split('?')[0]} falhou (HTTP ${resposta.status}).`), {
      status: resposta.status,
      corpo: corpo.slice(0, 300),
    });
  }
  if (resposta.status === 204) return undefined as T;
  return (await resposta.json()) as T;
}

export type PluggyItem = {
  id: string;
  status: string; // UPDATED, UPDATING, LOGIN_ERROR, OUTDATED, WAITING_USER_INPUT
  executionStatus?: string;
  clientUserId?: string | null;
  connector?: { id: number; name: string; imageUrl?: string | null; primaryColor?: string | null };
  error?: { code?: string; message?: string } | null;
  lastUpdatedAt?: string | null;
};

export type PluggyConta = {
  id: string;
  type: 'BANK' | 'CREDIT' | string;
  subtype?: string;
  name: string;
  marketingName?: string | null;
  number?: string | null;
  balance: number;
  currencyCode?: string;
  creditData?: { availableCreditLimit?: number | null; creditLimit?: number | null; balanceDueDate?: string | null } | null;
};

export type PluggyTransacao = {
  id: string;
  date: string;
  description: string;
  descriptionRaw?: string | null;
  amount: number;
  type: 'DEBIT' | 'CREDIT';
  status?: 'POSTED' | 'PENDING' | string;
  category?: string | null;
  merchant?: { name?: string | null; businessName?: string | null } | null;
};

export async function criarConnectToken(params: { clientUserId: string; itemId?: string | null; webhookUrl?: string | null }) {
  const opcoes: Record<string, unknown> = { clientUserId: params.clientUserId, avoidDuplicates: true };
  if (params.webhookUrl) opcoes.webhookUrl = params.webhookUrl;
  const dados = await chamar<{ accessToken: string }>('/connect_token', {
    method: 'POST',
    body: JSON.stringify({ ...(params.itemId ? { itemId: params.itemId } : {}), options: opcoes }),
  });
  return dados.accessToken;
}

export const buscarItem = (itemId: string) => chamar<PluggyItem>(`/items/${encodeURIComponent(itemId)}`);

export const apagarItem = (itemId: string) => chamar<void>(`/items/${encodeURIComponent(itemId)}`, { method: 'DELETE' });

/** Pede para a Pluggy buscar dados novos no banco agora (sem esperar a atualização automática). */
export const atualizarItem = (itemId: string) => chamar<PluggyItem>(`/items/${encodeURIComponent(itemId)}`, { method: 'PATCH', body: '{}' });

export async function listarContas(itemId: string) {
  const dados = await chamar<{ results: PluggyConta[] }>(`/accounts?itemId=${encodeURIComponent(itemId)}`);
  return dados.results || [];
}

export async function listarTransacoes(accountId: string, de: string, ate: string) {
  const todas: PluggyTransacao[] = [];
  let cursor: string | null = null;
  for (let pagina = 0; pagina < 40; pagina++) {
    const consulta = new URLSearchParams({ accountId, dateFrom: de, dateTo: ate });
    if (cursor) consulta.set('after', cursor);
    const dados = await chamar<{ results: PluggyTransacao[]; next?: string | null }>(`/v2/transactions?${consulta.toString()}`);
    todas.push(...(dados.results || []));
    cursor = dados.next || null;
    if (!cursor) break;
  }
  return todas;
}

/** Confere o cabeçalho X-Pluggy-Signature ("t=<segundos>,v1=<hmac>"): HMAC-SHA256 de "<t>.<corpo>" com o segredo. */
export function assinaturaValida(corpo: string, cabecalho: string | null, segredo: string, toleranciaSegundos = 300) {
  if (!cabecalho || !segredo) return false;
  const partes = Object.fromEntries(
    cabecalho.split(',').map((parte) => {
      const [chave, ...resto] = parte.trim().split('=');
      return [chave, resto.join('=')];
    })
  ) as Record<string, string>;
  const t = Number(partes.t);
  if (!partes.v1 || !Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > toleranciaSegundos) return false;
  const esperado = crypto.createHmac('sha256', segredo).update(`${partes.t}.${corpo}`).digest('hex');
  const a = Buffer.from(esperado, 'hex');
  const b = Buffer.from(partes.v1, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

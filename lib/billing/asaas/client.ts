import 'server-only';

import { asaasBaseUrl, asaasEnv, normalizeAsaasKey } from '@/lib/billing/asaas/rules';

/*
 * Cliente REST do Asaas: fetch com o cabeçalho access_token. ASAAS_ENV=production usa api.asaas.com/v3;
 * qualquer outro valor usa o sandbox (api-sandbox.asaas.com/v3).
 */

export class AsaasError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const BILLING_UNAVAILABLE_MESSAGE =
  'As assinaturas pagas estão temporariamente indisponíveis. Você pode continuar usando o plano Free normalmente.';

export function isAsaasConfigured() {
  return normalizeAsaasKey(process.env.ASAAS_API_KEY).length > 0;
}

type AsaasErrorBody = { errors?: Array<{ code?: string; description?: string }> };

export async function asaasRequest<T = Record<string, unknown>>(
  path: string,
  init: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; query?: Record<string, string | number | undefined> } = {}
): Promise<T> {
  const key = normalizeAsaasKey(process.env.ASAAS_API_KEY);
  if (!key) {
    throw new AsaasError(503, 'BILLING_NOT_CONFIGURED', BILLING_UNAVAILABLE_MESSAGE);
  }

  const url = new URL(asaasBaseUrl(asaasEnv()) + path);
  for (const [name, value] of Object.entries(init.query || {})) {
    if (value !== undefined && value !== '') url.searchParams.set(name, String(value));
  }

  const response = await fetch(url, {
    method: init.method ?? 'GET',
    headers: {
      access_token: key,
      'Content-Type': 'application/json',
      'User-Agent': 'CoteFinance',
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  });

  const text = await response.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = {};
    }
  }

  if (!response.ok) {
    // Registra só o código e a descrição do erro do Asaas (sem chave nem dados do cliente).
    const errors = (data as AsaasErrorBody)?.errors ?? [];
    const summary = errors.map((item) => `${item.code ?? ''}: ${item.description ?? ''}`).join(' | ');
    console.warn('[asaas]', init.method ?? 'GET', path.split('?')[0], response.status, summary);
    const description = errors[0]?.description || 'Falha ao falar com o provedor de pagamento.';
    throw new AsaasError(response.status >= 500 ? 502 : 400, errors[0]?.code || 'PAYMENT_PROVIDER_ERROR', description);
  }

  return data as T;
}

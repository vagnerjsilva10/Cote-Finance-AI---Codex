import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { buscarItem, listarContas, listarTransacoes, type PluggyConta, type PluggyTransacao } from '@/lib/server/pluggy';
import { importarLancamentos } from '@/lib/server/importar-lancamentos';

/*
  Sincronização do Open Finance: cada conta do banco conectado vira uma carteira do app e as transações entram pela
  mesma importação do extrato (sem repetir, com categoria e saldo igual ao do banco).
  - Primeira vez: últimos 90 dias. Depois: desde a última sincronização menos 10 dias (o banco às vezes lança atrasado).
  - Só transações confirmadas (POSTED): as pendentes do cartão mudam de id quando fecham.
  - Pagamento de fatura: se o mesmo banco tem cartão conectado, o pagamento sai da conta e entra no cartão; as compras
    já estão no cartão, então essas duas linhas ficam de fora (senão o gasto contaria duas vezes). O saldo das duas
    carteiras fica certo porque cada sincronização acerta o saldo pelo do banco.
*/

export type ContaVinculada = { accountId: string; walletId: string; nome: string; tipo: string };

const DIA_MS = 24 * 60 * 60 * 1000;
const chaveDia = (d: Date) => new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

/**
  Quem vê e quem pode conectar banco. Durante o teste (trial da Pluggy), OPEN_FINANCE_TESTE_EMAILS limita tudo aos
  e-mails da lista (separados por vírgula), em qualquer plano. Sem a variável: todos veem; conectam Pro e Premium.
*/
export function acessoOpenFinance(email: string | null | undefined, plano: string) {
  const lista = (process.env.OPEN_FINANCE_TESTE_EMAILS || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (lista.length > 0) {
    const naLista = Boolean(email && lista.includes(email.trim().toLowerCase()));
    return { visivel: naLista, liberado: naLista };
  }
  return { visivel: true, liberado: plano === 'PRO' || plano === 'PREMIUM' };
}

export function tabelaAusente(erro: unknown) {
  if (erro instanceof Prisma.PrismaClientKnownRequestError) return erro.code === 'P2021' || erro.code === 'P2022';
  return /(relation|table|column)[^\n]*(BankConnection|syncing_until)[^\n]*does not exist/i.test(erro instanceof Error ? erro.message : String(erro || ''));
}

/** Categoria da Pluggy (em inglês) para as categorias do app. */
function categoriaDaPluggy(categoria: string | null | undefined, entrada: boolean): string | null {
  const c = String(categoria || '').toLowerCase();
  if (!c) return null;
  if (entrada) {
    if (/salary|payroll|wage/.test(c)) return 'Salário';
    if (/investment|interest|dividend|yield/.test(c)) return 'Investimentos';
    if (/refund|reimburse|cashback/.test(c)) return 'Reembolso';
    return null;
  }
  if (/grocer|supermarket|food|eating|restaurant|bakery|delivery/.test(c)) return 'Alimentação';
  if (/transport|taxi|ride|gas station|fuel|parking|toll|vehicle|public transit/.test(c)) return 'Transporte';
  if (/health|pharma|drugstore|hospital|clinic|dentist|gym|fitness|insurance - health/.test(c)) return 'Saúde';
  if (/educat|school|course|university|book/.test(c)) return 'Educação';
  if (/housing|rent|electric|water|utilit|internet|telecom|mobile|phone|condominium/.test(c)) return 'Moradia';
  if (/leisure|entertain|streaming|travel|hotel|airline|ticket|game|bar|culture/.test(c)) return 'Lazer';
  if (/advertis|marketing/.test(c)) return 'Marketing';
  return null;
}

const ehPagamentoDeFatura = (t: PluggyTransacao) =>
  /credit card payment|card bill|pagamento de fatura|pagto fatura|pag fatura|fatura cart/i.test(`${t.category || ''} ${t.description || ''} ${t.descriptionRaw || ''}`);

function tipoDaCarteira(conta: PluggyConta) {
  if (conta.type === 'CREDIT') return 'CREDIT_CARD';
  if (/SAVINGS/i.test(conta.subtype || '')) return 'INVESTMENT';
  return 'BANK';
}

async function nomeLivre(workspaceId: string, desejado: string) {
  const base = desejado.slice(0, 70);
  const existentes = new Set(
    (await prisma.wallet.findMany({ where: { workspace_id: workspaceId, name: { startsWith: base } }, select: { name: true } })).map((w) => w.name)
  );
  if (!existentes.has(base)) return base;
  for (let i = 2; i < 50; i++) if (!existentes.has(`${base} ${i}`)) return `${base} ${i}`;
  return `${base} ${Date.now().toString(36)}`;
}

export type ResultadoSincronizacao = { status: string; contas: number; importados: number; erro?: string; ocupada?: boolean };

export async function sincronizarConexao(conexaoId: string): Promise<ResultadoSincronizacao> {
  const conexao = await prisma.bankConnection.findUnique({ where: { id: conexaoId } });
  if (!conexao || conexao.status === 'DELETED') return { status: 'DELETED', contas: 0, importados: 0 };

  // Webhook, botão e acompanhamento da tela podem chegar juntos: só uma sincronização por conexão de cada vez.
  const agoraTrava = new Date();
  const trava = await prisma.bankConnection.updateMany({
    where: { id: conexao.id, OR: [{ syncing_until: null }, { syncing_until: { lt: agoraTrava } }] },
    data: { syncing_until: new Date(agoraTrava.getTime() + 3 * 60 * 1000) },
  });
  if (trava.count === 0) return { status: conexao.status, contas: 0, importados: 0, ocupada: true };

  try {
    const item = await buscarItem(conexao.item_id);
    const status = String(item.status || 'UPDATING').toUpperCase();
    const base = {
      status,
      connector_id: item.connector?.id ?? conexao.connector_id,
      connector_name: item.connector?.name ?? conexao.connector_name,
      connector_logo: item.connector?.imageUrl ?? conexao.connector_logo,
      error_message: item.error?.message ? String(item.error.message).slice(0, 300) : null,
    };
    if (status !== 'UPDATED') {
      await prisma.bankConnection.update({ where: { id: conexao.id }, data: base });
      return { status, contas: 0, importados: 0 };
    }

    const contas = await listarContas(conexao.item_id);
    const vinculadas = (Array.isArray(conexao.contas) ? conexao.contas : []) as unknown as ContaVinculada[];
    const temCartao = contas.some((c) => c.type === 'CREDIT');
    const agora = new Date();
    const de = conexao.last_sync_at ? new Date(conexao.last_sync_at.getTime() - 10 * DIA_MS) : new Date(agora.getTime() - 90 * DIA_MS);
    let importados = 0;
    const novasVinculadas: ContaVinculada[] = [];

    for (const conta of contas) {
      let vinculo = vinculadas.find((v) => v.accountId === conta.id);
      if (vinculo) {
        const carteira = await prisma.wallet.findFirst({ where: { id: vinculo.walletId, workspace_id: conexao.workspace_id }, select: { id: true } });
        if (!carteira) vinculo = undefined; // a pessoa apagou a carteira: cria de novo
      }
      if (!vinculo) {
        const nomeConta = conta.marketingName || conta.name || (conta.type === 'CREDIT' ? 'Cartão' : 'Conta');
        // No Meu Pluggy as contas já vêm de vários bancos: o nome da conta basta, sem o prefixo "MeuPluggy".
        const prefixo = /meu\s*pluggy/i.test(base.connector_name || '') ? '' : `${base.connector_name || 'Banco'} · `;
        const nome = await nomeLivre(conexao.workspace_id, `${prefixo}${nomeConta}`);
        const carteira = await prisma.wallet.create({
          data: { workspace_id: conexao.workspace_id, name: nome, type: tipoDaCarteira(conta), balance: 0 },
          select: { id: true },
        });
        vinculo = { accountId: conta.id, walletId: carteira.id, nome, tipo: conta.type };
      }
      novasVinculadas.push(vinculo);

      const transacoes = await listarTransacoes(conta.id, chaveDia(de), chaveDia(agora));
      const linhas = transacoes
        .filter((t) => (t.status || 'POSTED').toUpperCase() === 'POSTED')
        .filter((t) => !(temCartao && ehPagamentoDeFatura(t)))
        .map((t) => {
          const entrada = t.type === 'CREDIT';
          const valor = Math.abs(Number(t.amount) || 0);
          return {
            id: `pluggy:${t.id}`,
            data: String(t.date || '').slice(0, 10),
            descricao: (t.merchant?.name || t.description || t.descriptionRaw || (entrada ? 'Entrada' : 'Saída')).replace(/\s+/g, ' ').trim(),
            valor: entrada ? valor : -valor,
            categoria: categoriaDaPluggy(t.category, entrada),
          };
        })
        .filter((l) => l.valor !== 0 && /^\d{4}-\d{2}-\d{2}$/.test(l.data));

      const saldoBanco = Number(conta.balance) || 0;
      const resultado = await importarLancamentos({
        workspaceId: conexao.workspace_id,
        walletId: vinculo.walletId,
        linhas,
        origem: 'OPEN_FINANCE',
        cartao: conta.type === 'CREDIT',
        // no cartão a Pluggy manda o valor da fatura em aberto (positivo); no app o cartão fica negativo
        saldoHoje: conta.type === 'CREDIT' ? -Math.abs(saldoBanco) : saldoBanco,
      });
      importados += resultado.importados;
    }

    await prisma.bankConnection.update({
      where: { id: conexao.id },
      data: { ...base, contas: novasVinculadas as unknown as Prisma.InputJsonValue, last_sync_at: agora, error_message: null },
    });
    return { status, contas: contas.length, importados };
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : 'Falha ao sincronizar.';
    await prisma.bankConnection
      .update({ where: { id: conexao.id }, data: { error_message: mensagem.slice(0, 300) } })
      .catch(() => null);
    return { status: conexao.status, contas: 0, importados: 0, erro: mensagem };
  } finally {
    await prisma.bankConnection.update({ where: { id: conexao.id }, data: { syncing_until: null } }).catch(() => null);
  }
}

export async function listarConexoes(workspaceId: string) {
  const conexoes = await prisma.bankConnection.findMany({
    where: { workspace_id: workspaceId, status: { not: 'DELETED' } },
    orderBy: { created_at: 'asc' },
  });
  return conexoes.map((c) => ({
    id: c.id,
    banco: c.connector_name || 'Banco',
    logo: c.connector_logo,
    status: c.status,
    erro: c.error_message,
    ultimaSincronizacao: c.last_sync_at ? c.last_sync_at.toISOString() : null,
    sincronizando: Boolean(c.syncing_until && c.syncing_until.getTime() > Date.now()),
    contas: ((Array.isArray(c.contas) ? c.contas : []) as unknown as ContaVinculada[]).map((v) => ({ nome: v.nome, tipo: v.tipo })),
  }));
}

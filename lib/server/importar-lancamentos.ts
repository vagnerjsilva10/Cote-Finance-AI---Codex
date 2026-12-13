import 'server-only';
import { prisma } from '@/lib/prisma';
import { categoriaPorRegra, formaPorDescricao, normalizarDescricao } from '@/lib/categorizar';

/*
  Grava lançamentos vindos de fora (arquivo de extrato ou Open Finance) numa carteira, sem duplicar:
  - cada linha tem um id estável da origem; ele vira origin_id "<carteira>:<id>", e o índice
    [workspace_id, origin_type, origin_id] faz a busca dos que já entraram;
  - lançamentos feitos à mão na mesma carteira, no mesmo dia, com o mesmo valor e o mesmo tipo contam como o mesmo
    lançamento (a pessoa anotou e depois importou o extrato) e a linha do extrato é pulada;
  - a categoria vem da memória do workspace (CategorySuggestion), depois das regras de palavras, depois "Outros";
  - o saldo da carteira muda pela soma das linhas gravadas, como em qualquer lançamento (o razão continua certo se
    alguém editar ou excluir depois). Se vier o saldo de hoje (o do extrato ou o informado), a diferença vira um
    lançamento "Ajuste de saldo" e a carteira fica exatamente com ele.
*/

export type LinhaParaImportar = {
  id: string;
  data: string;
  descricao: string;
  valor: number;
  /** Categoria sugerida pela origem (o Open Finance já manda uma); vale depois da memória do workspace. */
  categoria?: string | null;
};

export type ResultadoImportacao = {
  importados: number;
  jaImportados: number;
  iguaisAoManual: number;
  ajuste: number;
  saldoFinal: number;
  categorias: Record<string, number>;
};

const DIA_MS = 24 * 60 * 60 * 1000;
const MEIO_DIA_BRASILIA = 15; // 12:00 em Brasília = 15:00 UTC: a data não muda em nenhum fuso do Brasil

const dataDaLinha = (dia: string) => new Date(`${dia}T${String(MEIO_DIA_BRASILIA).padStart(2, '0')}:00:00.000Z`);
const chaveDia = (d: Date) => new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
const centavos = (v: unknown) => Math.round(Number(v) * 100);

async function idsDasCategorias(nomes: string[]) {
  const unicos = Array.from(new Set(nomes));
  const existentes = await prisma.category.findMany({ where: { name: { in: unicos } }, select: { id: true, name: true } });
  const mapa = new Map<string, string>();
  for (const c of existentes) if (!mapa.has(c.name)) mapa.set(c.name, c.id);
  for (const nome of unicos) {
    if (mapa.has(nome)) continue;
    const criada = await prisma.category.create({ data: { name: nome }, select: { id: true } });
    mapa.set(nome, criada.id);
  }
  return mapa;
}

async function memoriaDeCategorias(workspaceId: string, chaves: string[]) {
  const mapa = new Map<string, string>();
  if (chaves.length === 0) return mapa;
  try {
    const achados = await prisma.categorySuggestion.findMany({
      where: { workspace_id: workspaceId, keyword: { in: Array.from(new Set(chaves)).slice(0, 1000) } },
      select: { keyword: true, category_name: true },
    });
    for (const a of achados) if (a.category_name) mapa.set(a.keyword, a.category_name);
  } catch {
    /* tabela de memória ausente em bancos antigos: segue só com as regras */
  }
  return mapa;
}

export async function importarLancamentos(params: {
  workspaceId: string;
  walletId: string;
  linhas: LinhaParaImportar[];
  origem: 'IMPORT' | 'OPEN_FINANCE';
  /** Fatura de cartão: tudo é compra no cartão. */
  cartao?: boolean;
  /** Saldo que a carteira deve ter depois da importação (null = só soma as linhas). */
  saldoHoje?: number | null;
}): Promise<ResultadoImportacao> {
  const { workspaceId, walletId, origem } = params;
  const carteira = await prisma.wallet.findFirst({ where: { id: walletId, workspace_id: workspaceId }, select: { id: true, balance: true } });
  if (!carteira) throw Object.assign(new Error('Carteira não encontrada.'), { status: 404 });

  // linhas válidas, sem repetir id dentro do próprio arquivo
  const vistas = new Set<string>();
  const linhas = params.linhas.filter((l) => {
    if (!l || typeof l.id !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(l.data) || !Number.isFinite(l.valor) || l.valor === 0) return false;
    if (vistas.has(l.id)) return false;
    vistas.add(l.id);
    return true;
  });

  const origemId = (l: LinhaParaImportar) => `${walletId}:${l.id}`.slice(0, 190);

  // 1. já importadas antes
  const jaGravadas = new Set<string>();
  const todosIds = linhas.map(origemId);
  for (let i = 0; i < todosIds.length; i += 500) {
    const lote = await prisma.transaction.findMany({
      where: { workspace_id: workspaceId, origin_type: origem, origin_id: { in: todosIds.slice(i, i + 500) } },
      select: { origin_id: true },
    });
    lote.forEach((t) => t.origin_id && jaGravadas.add(t.origin_id));
  }
  const novas = linhas.filter((l) => !jaGravadas.has(origemId(l)));

  // 2. iguais a um lançamento feito à mão (mesma carteira, dia, valor e tipo); cada manual cobre uma linha só
  let iguaisAoManual = 0;
  let paraGravar = novas;
  if (novas.length > 0) {
    const dias = novas.map((l) => l.data).sort();
    const manuais = await prisma.transaction.findMany({
      where: {
        workspace_id: workspaceId,
        wallet_id: walletId,
        origin_type: { notIn: ['IMPORT', 'OPEN_FINANCE'] },
        status: { notIn: ['CANCELLED', 'CANCELED'] },
        type: { in: ['INCOME', 'EXPENSE', 'PIX_IN', 'PIX_OUT'] },
        date: { gte: new Date(dataDaLinha(dias[0]).getTime() - DIA_MS), lte: new Date(dataDaLinha(dias[dias.length - 1]).getTime() + DIA_MS) },
      },
      select: { date: true, amount: true, type: true },
    });
    const livres = new Map<string, number>();
    for (const m of manuais) {
      const fluxo = m.type === 'INCOME' || m.type === 'PIX_IN' ? 'e' : 's';
      const chave = `${chaveDia(m.date)}|${centavos(m.amount)}|${fluxo}`;
      livres.set(chave, (livres.get(chave) || 0) + 1);
    }
    paraGravar = novas.filter((l) => {
      const chave = `${l.data}|${Math.abs(centavos(l.valor))}|${l.valor > 0 ? 'e' : 's'}`;
      const n = livres.get(chave) || 0;
      if (n > 0) {
        livres.set(chave, n - 1);
        iguaisAoManual += 1;
        return false;
      }
      return true;
    });
  }

  // 3. categorias
  const chaves = paraGravar.map((l) => normalizarDescricao(l.descricao).slice(0, 120));
  const memoria = await memoriaDeCategorias(workspaceId, chaves);
  const nomes = paraGravar.map((l, i) => {
    const fluxo = l.valor > 0 ? 'entrada' : 'saida';
    return memoria.get(chaves[i]) || l.categoria || categoriaPorRegra(l.descricao, fluxo) || 'Outros';
  });
  const ids = await idsDasCategorias([...nomes, 'Outros']);

  const delta = paraGravar.reduce((s, l) => s + centavos(l.valor), 0) / 100;
  const saldoDepois = Math.round((Number(carteira.balance) + delta) * 100) / 100;
  const ajuste =
    typeof params.saldoHoje === 'number' && Number.isFinite(params.saldoHoje)
      ? Math.round((params.saldoHoje - saldoDepois) * 100) / 100
      : 0;

  const contagem: Record<string, number> = {};
  nomes.forEach((n) => (contagem[n] = (contagem[n] || 0) + 1));

  const agora = new Date();
  await prisma.$transaction([
    ...(paraGravar.length
      ? [
          prisma.transaction.createMany({
            data: paraGravar.map((l, i) => ({
              workspace_id: workspaceId,
              wallet_id: walletId,
              category_id: ids.get(nomes[i]) || ids.get('Outros') || null,
              type: l.valor > 0 ? 'INCOME' : 'EXPENSE',
              payment_method: formaPorDescricao(l.descricao, params.cartao),
              amount: Math.abs(l.valor),
              date: dataDaLinha(l.data),
              description: (l.descricao || (l.valor > 0 ? 'Entrada' : 'Saída')).slice(0, 240),
              status: 'CONFIRMED',
              origin_type: origem,
              origin_id: origemId(l),
            })),
          }),
        ]
      : []),
    ...(Math.abs(ajuste) >= 0.01
      ? [
          prisma.transaction.create({
            data: {
              workspace_id: workspaceId,
              wallet_id: walletId,
              category_id: ids.get('Outros') ?? undefined,
              type: ajuste > 0 ? 'INCOME' : 'EXPENSE',
              payment_method: 'OTHER',
              amount: Math.abs(ajuste),
              date: agora,
              description: 'Ajuste de saldo',
              status: 'CONFIRMED',
              origin_type: origem,
              origin_id: `ajuste:${walletId}:${agora.getTime()}`,
            },
          }),
        ]
      : []),
    prisma.wallet.update({ where: { id: walletId }, data: { balance: { increment: Math.round((delta + ajuste) * 100) / 100 } } }),
  ]);

  return {
    importados: paraGravar.length,
    jaImportados: linhas.length - novas.length,
    iguaisAoManual,
    ajuste,
    saldoFinal: Math.round((saldoDepois + ajuste) * 100) / 100,
    categorias: contagem,
  };
}

/* Converte o que as rotas /api devolvem (mesmos formatos de sempre) nos objetos que as telas novas recebem. As regras
   de tipo, forma de pagamento e categoria são as mesmas do app antigo (mapApiTransactionToClientTransaction). */

import type { LancamentoTela, MetaTela, TipoLancamento } from '@/components/telas/tipos';
import type { FormaPagamento } from '@/components/telas/categorias';
import type { ContaFixaTela, DividaTela } from '@/components/telas/dividas/regras';
import type { InvestimentoTela } from '@/components/telas/investimentos/regras';
import { mapLegacyDebtStatusToLabel } from '@/lib/debts';

export function tipoDoBackend(tipo: string): TipoLancamento {
  const valor = String(tipo || '');
  if (valor === 'INCOME' || valor === 'PIX_IN' || valor === 'income') return 'income';
  if (valor === 'TRANSFER' || valor === 'transfer') return 'transfer';
  return 'expense';
}

export function tipoParaBackend(tipo: TipoLancamento) {
  if (tipo === 'income') return 'INCOME';
  if (tipo === 'transfer') return 'TRANSFER';
  return 'EXPENSE';
}

/** Mesmo "flowType" que o app antigo manda junto com o type. */
export function fluxoParaBackend(tipo: TipoLancamento) {
  if (tipo === 'income') return 'Entrada';
  if (tipo === 'transfer') return 'Transferência';
  return 'Saida';
}

export function formaDoBackend(valor: unknown): FormaPagamento {
  const normalizado = String(valor || '')
    .trim()
    .toUpperCase();
  if (normalizado === 'PIX') return 'PIX';
  if (normalizado === 'CARD' || normalizado === 'CARTAO' || normalizado === 'CARTÃO') return 'Cartão';
  if (normalizado === 'CASH' || normalizado === 'DINHEIRO') return 'Dinheiro';
  if (normalizado === 'BANK_TRANSFER' || normalizado === 'TRANSFERENCIA_BANCARIA' || normalizado === 'TRANSFERENCIA BANCARIA') {
    return 'Transferência bancária';
  }
  if (normalizado === 'BOLETO') return 'Boleto';
  if (normalizado === 'DEBIT' || normalizado === 'DEBITO') return 'Débito';
  return 'Outro';
}

export function formaParaBackend(forma: string) {
  if (forma === 'PIX') return 'PIX';
  if (forma === 'Cartão') return 'CARD';
  if (forma === 'Dinheiro') return 'CASH';
  if (forma === 'Transferência bancária') return 'BANK_TRANSFER';
  if (forma === 'Boleto') return 'BOLETO';
  if (forma === 'Débito') return 'DEBIT';
  return 'OTHER';
}

export function mapearLancamentoApi(tx: any): LancamentoTela {
  const tipoBruto = String(tx?.type || '');
  return {
    id: String(tx?.id ?? ''),
    descricao: String(tx?.description || ''),
    categoria: tx?.category?.name || 'Geral',
    data: typeof tx?.date === 'string' ? tx.date : new Date(tx?.date || Date.now()).toISOString(),
    valor: Math.abs(Number(tx?.amount || 0)),
    tipo: tipoDoBackend(tipoBruto),
    carteira: tx?.wallet?.name || 'Carteira',
    carteiraDestino: tx?.destination_wallet?.name || null,
    formaPagamento: formaDoBackend(tx?.payment_method || (tipoBruto === 'PIX_IN' || tipoBruto === 'PIX_OUT' ? 'PIX' : undefined)),
    status: String(tx?.status || 'CONFIRMED').toUpperCase(),
  };
}

export function mapearMetaApi(meta: any): MetaTela {
  return {
    id: String(meta?.id ?? ''),
    nome: String(meta?.name || 'Meta'),
    atual: Number(meta?.current_amount || 0),
    alvo: Number(meta?.target_amount || 0),
    prazo: typeof meta?.deadline === 'string' ? meta.deadline : null,
  };
}

/** Saídas confirmadas somadas por categoria (mesmo critério do painel: tipo EXPENSE/PIX_OUT e status CONFIRMED). */
export function somarSaidasPorCategoria(transacoes: any[]) {
  const mapa = new Map<string, number>();
  for (const tx of transacoes) {
    const tipo = String(tx?.type || '');
    const status = String(tx?.status || 'CONFIRMED').toUpperCase();
    if ((tipo !== 'EXPENSE' && tipo !== 'PIX_OUT') || status !== 'CONFIRMED') continue;
    const nome = tx?.category?.name || 'Sem categoria';
    mapa.set(nome, (mapa.get(nome) || 0) + Math.abs(Number(tx?.amount || 0)));
  }
  return Array.from(mapa, ([nome, valor]) => ({ nome, valor }));
}

export function mapearDividaApi(item: any): DividaTela {
  return {
    id: String(item?.id ?? ''),
    credor: String(item?.creditor || ''),
    valorOriginal: Number(item?.original_amount || 0),
    valorRestante: Number(item?.remaining_amount || 0),
    jurosMensal: Number(item?.interest_rate_monthly || 0),
    diaVencimento: Number(item?.due_day || 1),
    vencimento: typeof item?.due_date === 'string' ? item.due_date : null,
    categoria: String(item?.category || 'Outros'),
    status: mapLegacyDebtStatusToLabel(item?.status) as DividaTela['status'],
  };
}

export function mapearContaFixaApi(item: any): ContaFixaTela {
  const status = String(item?.status || '').toUpperCase();
  return {
    id: String(item?.id ?? ''),
    credor: String(item?.creditor || ''),
    valor: Number(item?.amount || 0),
    categoria: String(item?.category || 'Outros'),
    frequencia: String(item?.frequency || 'MONTHLY').toUpperCase() as ContaFixaTela['frequencia'],
    intervalo: Number(item?.interval || 1),
    inicio: typeof item?.start_date === 'string' ? item.start_date : new Date().toISOString(),
    fim: typeof item?.end_date === 'string' ? item.end_date : null,
    diaVencimento: item?.due_day === null || item?.due_day === undefined ? null : Number(item.due_day),
    proximoVencimento: typeof item?.next_due_date === 'string' ? item.next_due_date : new Date().toISOString(),
    status: status === 'PAUSED' ? 'Pausada' : status === 'ENDED' ? 'Encerrada' : 'Ativa',
    observacoes: item?.notes ? String(item.notes) : null,
    origem: item?.source === 'legacy_debt' ? 'legacy_debt' : 'recurring_debt',
    dividaLegadaId: item?.legacy_debt_id ? String(item.legacy_debt_id) : null,
  };
}

/** Mesmos campos que o app antigo lia (mapApiInvestmentToClientInvestment). A carteira do investimento é gravada pelo
    nome, no campo institution. */
export function mapearInvestimentoApi(item: any): InvestimentoTela {
  return {
    id: String(item?.id ?? ''),
    nome: String(item?.name || ''),
    tipo: String(item?.type || 'Outros'),
    carteira: String(item?.institution || 'Não informado'),
    investido: Number(item?.invested_amount || 0),
    atual: Number(item?.current_amount || 0),
    rendimentoAnual: Number(item?.expected_return_annual || 0),
  };
}

/* Tipos e contas da tela de Investimentos. A carteira do investimento é gravada pelo nome (campo institution da API). */

/** Tipos que o app antigo oferecia (mesmos nomes gravados no banco). */
export const TIPOS_INVESTIMENTO = ['Renda fixa', 'Renda variável', 'Tesouro', 'CDB', 'LCI/LCA', 'Ações', 'Fundos', 'Cripto', 'Outros'];

export type InvestimentoTela = {
  id: string;
  nome: string;
  tipo: string;
  /** Nome da carteira onde o investimento está. */
  carteira: string;
  /** Quanto foi aplicado. */
  investido: number;
  /** Quanto vale hoje. */
  atual: number;
  /** Rendimento esperado ao ano, em %. */
  rendimentoAnual: number;
};

export function lucroDoInvestimento(investimento: Pick<InvestimentoTela, 'investido' | 'atual'>) {
  return investimento.atual - investimento.investido;
}

/** Rendimento em % sobre o valor aplicado (0 quando não há valor aplicado). */
export function rendimentoPercentual(investimento: Pick<InvestimentoTela, 'investido' | 'atual'>) {
  return investimento.investido > 0 ? ((investimento.atual - investimento.investido) / investimento.investido) * 100 : 0;
}

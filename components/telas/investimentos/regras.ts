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

export type DadosFormInvestimento = {
  nome: string;
  tipo: string;
  /** Carteira escolhida (vazio na edição = manter a atual). */
  carteiraId: string;
  investido: number;
  atual: number;
  rendimentoAnual: number;
};

export function resumirInvestimentos(lista: InvestimentoTela[]) {
  const investido = lista.reduce((total, item) => total + item.investido, 0);
  const atual = lista.reduce((total, item) => total + item.atual, 0);
  const rendimento = atual - investido;
  return { investido, atual, rendimento, percentual: investido > 0 ? (rendimento / investido) * 100 : 0 };
}

/** Valor de hoje somado por tipo, para o gráfico "Por tipo". */
export function somarPorTipo(lista: InvestimentoTela[]) {
  const mapa = new Map<string, number>();
  for (const item of lista) mapa.set(item.tipo, (mapa.get(item.tipo) || 0) + item.atual);
  return Array.from(mapa, ([nome, valor]) => ({ nome, valor }));
}

/** Lê "10,5" ou "10.5" como número (vazio = 0; texto inválido = NaN). */
export function lerPercentual(texto: string) {
  const limpo = texto.trim().replace('%', '').replace(',', '.');
  if (!limpo) return 0;
  return /^\d+(\.\d+)?$/.test(limpo) ? Number(limpo) : Number.NaN;
}

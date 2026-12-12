/* Formatos de dados que as telas novas recebem por props. O app real monta estes objetos a partir das rotas /api;
   o /demo usa os dados fixos de lib/demo/dados.ts. */

export type TipoLancamento = 'income' | 'expense' | 'transfer';

export type LancamentoTela = {
  id: string;
  descricao: string;
  categoria: string;
  /** Data ISO (AAAA-MM-DD ou completa). */
  data: string;
  /** Valor positivo; o tipo diz se é entrada ou saída. */
  valor: number;
  tipo: TipoLancamento;
  carteira: string;
  carteiraDestino?: string | null;
  /** Rótulo da forma de pagamento (PIX, Cartão, Dinheiro...). */
  formaPagamento: string;
  status: string;
};

export type ContaProxima = {
  id: string;
  titulo: string;
  data: string;
  valor: number | null;
  fluxo: 'in' | 'out' | 'neutral';
  status: string;
  categoria?: string | null;
};

export type MetaTela = {
  id: string;
  nome: string;
  atual: number;
  alvo: number;
  prazo?: string | null;
};

export type CategoriaValor = { nome: string; valor: number };

export type AlertaTela = { id: string; tom: 'danger' | 'warning' | 'info' | 'success'; titulo: string; mensagem: string };

export type DadosInicio = {
  nome: string;
  periodoRotulo: string;
  saldoAtual: number;
  entradasMes: number;
  saidasMes: number;
  resultadoMes: number;
  /** Variação das saídas em relação ao período anterior, em %. */
  variacaoSaidas?: number | null;
  rotuloComparacao?: string | null;
  categorias: CategoriaValor[];
  proximasContas: ContaProxima[];
  metas: MetaTela[];
  ultimosLancamentos: LancamentoTela[];
  alertas: AlertaTela[];
};

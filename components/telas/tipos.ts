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

export type MetaTela = {
  id: string;
  nome: string;
  atual: number;
  alvo: number;
  prazo?: string | null;
};

export type CategoriaValor = { nome: string; valor: number };

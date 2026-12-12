/* Resumo financeiro que acompanha cada pergunta ao assistente. É o mesmo objeto que o app antigo mandava em
   context.financialSummary para POST /api/ai/chat (a rota monta o texto de apoio da IA com estes campos).
   Funções puras: o app alimenta com os dados das rotas e o /demo com os dados de exemplo. */

import type { LancamentoTela, MetaTela } from '@/components/telas/tipos';
import type { ContaFixaTela, DividaTela } from '@/components/telas/dividas/regras';
import type { InvestimentoTela } from '@/components/telas/investimentos/regras';
import { chaveDia, paraData } from '@/components/telas/formatos';

export type DadosContextoAssistente = {
  /** Soma dos saldos das carteiras. */
  saldoAtual: number;
  /** Lançamentos do mês atual. */
  lancamentos: LancamentoTela[];
  metas: MetaTela[];
  investimentos: InvestimentoTela[];
  dividas: DividaTela[];
  contasFixas: ContaFixaTela[];
};

export type ResumoFinanceiroAssistente = {
  balance: number;
  totalIncome: number;
  totalExpenses: number;
  monthIncome: number;
  monthExpenses: number;
  monthBalance: number;
  monthSavingsRate: number;
  topExpenseCategories: { category: string; amount: number }[];
  recentTransactions: {
    date: string;
    description: string;
    category: string;
    type: string;
    amount: number;
    wallet: string;
  }[];
  goals: { name: string; target: number; current: number; progress: number }[];
  investments: {
    totalInvested: number;
    totalCurrent: number;
    profit: number;
    profitability: number;
    topInvestments: { name: string; type: string; walletName: string; invested: number; currentValue: number }[];
  };
  debts: {
    activeCount: number;
    totalRemaining: number;
    totalOriginal: number;
    highestDebt: { creditor: string; category: string; remainingAmount: number; interestRateMonthly: number } | null;
  };
};

const confirmado = (item: LancamentoTela) => item.status === 'CONFIRMED';

/** Saídas confirmadas do mês somadas por categoria, da maior para a menor. */
export function gastosPorCategoria(lancamentos: LancamentoTela[]) {
  const mapa = new Map<string, number>();
  for (const item of lancamentos) {
    if (item.tipo !== 'expense' || !confirmado(item)) continue;
    const nome = item.categoria || 'Outros';
    mapa.set(nome, (mapa.get(nome) || 0) + item.valor);
  }
  return Array.from(mapa, ([categoria, valor]) => ({ categoria, valor })).sort((a, b) => b.valor - a.valor);
}

/** Dívidas em aberto e contas fixas ativas, como no app antigo. */
export function dividasAtivas(dados: Pick<DadosContextoAssistente, 'dividas' | 'contasFixas'>) {
  return {
    dividas: dados.dividas.filter((item) => item.status !== 'Quitada'),
    contas: dados.contasFixas.filter((item) => item.status === 'Ativa'),
  };
}

export function montarResumoFinanceiro(dados: DadosContextoAssistente): ResumoFinanceiroAssistente {
  const doMes = dados.lancamentos.filter(confirmado);
  const entradas = doMes.filter((item) => item.tipo === 'income').reduce((total, item) => total + item.valor, 0);
  const saidas = doMes.filter((item) => item.tipo === 'expense').reduce((total, item) => total + item.valor, 0);
  const resultado = entradas - saidas;

  const recentes = [...doMes]
    .sort((a, b) => (paraData(b.data)?.getTime() ?? 0) - (paraData(a.data)?.getTime() ?? 0))
    .slice(0, 8)
    .map((item) => ({
      date: (() => {
        const data = paraData(item.data);
        return data ? chaveDia(data) : item.data.slice(0, 10);
      })(),
      description: item.descricao,
      category: item.categoria,
      type: item.tipo,
      amount: item.valor,
      wallet: item.carteira,
    }));

  const investido = dados.investimentos.reduce((total, item) => total + item.investido, 0);
  const atual = dados.investimentos.reduce((total, item) => total + item.atual, 0);

  const { dividas, contas } = dividasAtivas(dados);
  const maiorDivida = [...dividas].sort((a, b) => b.valorRestante - a.valorRestante)[0] ?? null;
  const maiorConta = [...contas].sort((a, b) => b.valor - a.valor)[0] ?? null;
  let maior: ResumoFinanceiroAssistente['debts']['highestDebt'] = null;
  if (maiorDivida && (!maiorConta || maiorDivida.valorRestante >= maiorConta.valor)) {
    maior = {
      creditor: maiorDivida.credor,
      category: maiorDivida.categoria,
      remainingAmount: maiorDivida.valorRestante,
      interestRateMonthly: maiorDivida.jurosMensal,
    };
  } else if (maiorConta) {
    maior = { creditor: maiorConta.credor, category: maiorConta.categoria, remainingAmount: maiorConta.valor, interestRateMonthly: 0 };
  }

  return {
    balance: dados.saldoAtual,
    totalIncome: entradas,
    totalExpenses: saidas,
    monthIncome: entradas,
    monthExpenses: saidas,
    monthBalance: resultado,
    monthSavingsRate: entradas > 0 ? (resultado / entradas) * 100 : 0,
    topExpenseCategories: gastosPorCategoria(dados.lancamentos)
      .slice(0, 5)
      .map((item) => ({ category: item.categoria, amount: item.valor })),
    recentTransactions: recentes,
    goals: dados.metas.map((meta) => ({
      name: meta.nome,
      target: meta.alvo,
      current: meta.atual,
      progress: meta.alvo > 0 ? (meta.atual / meta.alvo) * 100 : 0,
    })),
    investments: {
      totalInvested: investido,
      totalCurrent: atual,
      profit: atual - investido,
      profitability: investido > 0 ? ((atual - investido) / investido) * 100 : 0,
      topInvestments: [...dados.investimentos]
        .sort((a, b) => b.atual - a.atual)
        .slice(0, 5)
        .map((item) => ({
          name: item.nome,
          type: item.tipo,
          walletName: item.carteira,
          invested: item.investido,
          currentValue: item.atual,
        })),
    },
    debts: {
      activeCount: dividas.length + contas.length,
      totalRemaining:
        dividas.reduce((total, item) => total + item.valorRestante, 0) + contas.reduce((total, item) => total + item.valor, 0),
      totalOriginal: dividas.reduce((total, item) => total + item.valorOriginal, 0),
      highestDebt: maior,
    },
  };
}

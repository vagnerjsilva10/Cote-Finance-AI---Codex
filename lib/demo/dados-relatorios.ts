/* Relatório do /demo montado a partir dos lançamentos de exemplo, com as mesmas regras de
   application/reports/build-reports-overview.ts (partes iguais do período, categorias de saída e comparação com o
   período anterior). Nada aqui chama API. */

import type { LancamentoTela } from '@/components/telas/tipos';
import type { ReportsOverviewPayload } from '@/domain/reports/report-overview';
import { formatarMoeda, formatarPercentual } from '@/components/telas/formatos';
import { getComparisonRange, resolveDateRange } from '@/lib/date/period-resolver';
import type { PeriodoDemo } from './dados';

const FUSO = 'America/Sao_Paulo';
const DIA = 86_400_000;

type Intervalo = { start: Date; end: Date };

function dentro(item: LancamentoTela, intervalo: Intervalo) {
  const data = new Date(item.data).getTime();
  return data >= intervalo.start.getTime() && data <= intervalo.end.getTime();
}

function confirmado(item: LancamentoTela) {
  return !item.status || item.status === 'CONFIRMED';
}

function rotuloDia(data: Date) {
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: FUSO });
}

function partes(intervalo: Intervalo & { totalDays: number }, itens: LancamentoTela[], quantidade: number) {
  const totalDias = Math.max(1, intervalo.totalDays);
  const total = Math.max(1, Math.min(quantidade, totalDias));
  const tamanho = Math.max(1, Math.ceil(totalDias / total));
  const baldes = Array.from({ length: total }, (_, indice) => {
    const inicio = new Date(intervalo.start.getTime() + indice * tamanho * DIA);
    const fim = new Date(Math.min(intervalo.end.getTime(), inicio.getTime() + tamanho * DIA - 1));
    const label = rotuloDia(inicio) === rotuloDia(fim) ? rotuloDia(inicio) : `${rotuloDia(inicio)}-${rotuloDia(fim)}`;
    return { label, income: 0, expense: 0 };
  });
  for (const item of itens) {
    const deslocamento = Math.floor((new Date(item.data).getTime() - intervalo.start.getTime()) / DIA);
    const indice = Math.max(0, Math.min(total - 1, Math.floor(deslocamento / tamanho)));
    if (item.tipo === 'income') baldes[indice].income += item.valor;
    else if (item.tipo === 'expense') baldes[indice].expense += item.valor;
  }
  return baldes;
}

function porCategoria(itens: LancamentoTela[]) {
  const mapa = new Map<string, { total: number; quantidade: number }>();
  for (const item of itens) {
    if (item.tipo !== 'expense') continue;
    const atual = mapa.get(item.categoria) || { total: 0, quantidade: 0 };
    mapa.set(item.categoria, { total: atual.total + item.valor, quantidade: atual.quantidade + 1 });
  }
  return mapa;
}

export function montarRelatorioDemo(
  lancamentos: LancamentoTela[],
  periodo: PeriodoDemo,
  saldoAtual: number,
  agora = new Date()
): ReportsOverviewPayload {
  const intervalo = resolveDateRange({ period: periodo, timeZone: FUSO, now: agora });
  const anterior = getComparisonRange(intervalo);
  const doPeriodo = lancamentos.filter((item) => confirmado(item) && dentro(item, intervalo));
  const doAnterior = lancamentos.filter((item) => confirmado(item) && dentro(item, anterior));

  const totalIncome = doPeriodo.filter((item) => item.tipo === 'income').reduce((soma, item) => soma + item.valor, 0);
  const totalExpenses = doPeriodo.filter((item) => item.tipo === 'expense').reduce((soma, item) => soma + item.valor, 0);

  const categoriasAtuais = porCategoria(doPeriodo);
  const categoriasAnteriores = porCategoria(doAnterior);
  const saidasAtuais = doPeriodo.filter((item) => item.tipo === 'expense');
  const atualTotal = totalExpenses;
  const anteriorTotal = doAnterior.filter((item) => item.tipo === 'expense').reduce((soma, item) => soma + item.valor, 0);
  const maior = [...saidasAtuais].sort((a, b) => b.valor - a.valor)[0] ?? null;
  const ordenadas = Array.from(categoriasAtuais, ([name, dados]) => ({ name, value: dados.total })).sort((a, b) => b.value - a.value);

  return {
    generatedAt: agora.toISOString(),
    summary: { totalIncome, totalExpenses, balance: totalIncome - totalExpenses },
    revenueExpense12Months: partes(intervalo, doPeriodo, 12),
    savingsRate6Months: partes(intervalo, doPeriodo, 6).map((item) => ({
      ...item,
      savingsRate: item.income > 0 ? ((item.income - item.expense) / item.income) * 100 : 0,
    })),
    categoryData: ordenadas.map((item) => ({ ...item, color: '' })),
    expenseDeepDive: {
      currentMonthTotal: atualTotal,
      previousMonthTotal: anteriorTotal,
      monthOverMonthVariation: anteriorTotal > 0 ? ((atualTotal - anteriorTotal) / anteriorTotal) * 100 : null,
      topCurrentCategory: ordenadas[0] ?? null,
      growingCategories: ordenadas
        .map((item) => {
          const antes = categoriasAnteriores.get(item.name)?.total ?? 0;
          const diff = item.value - antes;
          return { name: item.name, currentValue: item.value, previousValue: antes, diff, variation: antes > 0 ? (diff / antes) * 100 : 100 };
        })
        .filter((item) => item.diff > 0)
        .sort((a, b) => b.diff - a.diff)
        .slice(0, 3),
      recurringHeavyCategories: Array.from(categoriasAtuais, ([name, dados]) => ({ name, count: dados.quantidade, total: dados.total }))
        .filter((item) => item.count >= 2)
        .sort((a, b) => b.total - a.total)
        .slice(0, 3),
      largestExpense: maior
        ? { id: maior.id, amount: maior.valor, description: maior.descricao, category: maior.categoria, date: maior.data }
        : null,
    },
    balanceForecast: {
      projections: [7, 15, 30].map((days) => ({ days, projectedBalance: saldoAtual })),
      dailyNetFlow: 0,
      trend: 'stable',
      projectedNegativeInDays: null,
      source: 'read-model',
    },
    premiumSmartAlerts: [],
  };
}

/** Texto da "análise" do /demo: regras simples sobre os mesmos números que o app mandaria para a IA. */
export function analiseDemo(resumo: ReportsOverviewPayload) {
  const { totalIncome, totalExpenses, balance } = resumo.summary;
  if (totalIncome === 0 && totalExpenses === 0) return 'Ainda não há lançamentos neste período para analisar.';
  const linhas: string[] = [];
  if (balance >= 0) {
    const parte = totalIncome > 0 ? ` (${formatarPercentual((balance / totalIncome) * 100)} das entradas)` : '';
    linhas.push(`1. Entraram ${formatarMoeda(totalIncome)} e saíram ${formatarMoeda(totalExpenses)}. Sobraram ${formatarMoeda(balance)}${parte}.`);
  } else {
    linhas.push(`1. Saíram ${formatarMoeda(totalExpenses)} e entraram ${formatarMoeda(totalIncome)}. Faltaram ${formatarMoeda(-balance)} no período.`);
  }
  const topo = resumo.expenseDeepDive.topCurrentCategory;
  if (topo && totalExpenses > 0) {
    linhas.push(`2. ${topo.name} foi a categoria que mais pesou: ${formatarMoeda(topo.value)}, ${formatarPercentual((topo.value / totalExpenses) * 100)} das saídas.`);
  }
  const cresceu = resumo.expenseDeepDive.growingCategories[0];
  linhas.push(
    cresceu
      ? `${linhas.length + 1}. ${cresceu.name} subiu ${formatarMoeda(cresceu.diff)} em relação ao período anterior. Vale olhar esses gastos.`
      : `${linhas.length + 1}. Nenhuma categoria cresceu em relação ao período anterior.`
  );
  return linhas.join('\n');
}

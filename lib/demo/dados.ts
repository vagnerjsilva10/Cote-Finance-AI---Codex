/* Dados de exemplo do modo demonstração (/demo). Nada aqui chama API nem banco: são listas fixas de valores e
   descrições. Só as datas são calculadas a partir de "hoje" (fuso de Brasília), para o mês mostrado ser sempre o atual. */

import type { DadosInicio, LancamentoTela, MetaTela, TipoLancamento } from '@/components/telas/tipos';
import type { ResumoAssinatura } from '@/components/telas/assinatura/tela-assinatura';
import type {
  FinancialCalendarAlert,
  FinancialCalendarDayGroup,
  FinancialCalendarOccurrence,
  FinancialCalendarSnapshot,
  FinancialEventStatus,
  FinancialEventType,
} from '@/lib/financial-calendar/types';

const FUSO = 'America/Sao_Paulo';

export const USUARIO_DEMO = { nome: 'Ana Souza', email: 'ana.souza@exemplo.com.br' };
export const WORKSPACE_DEMO = { id: 'demo-casa', name: 'Casa da Ana' };
export const CARTEIRAS_DEMO = ['Conta corrente', 'Cartão de crédito', 'Carteira', 'Reserva'];

/** Saldo das carteiras antes do primeiro lançamento de exemplo (três meses atrás). */
const SALDO_INICIAL = 2_480.35;

export type CarteiraDemo = { id: string; nome: string; saldoInicial: number };

/** As carteiras de exemplo e o saldo de cada uma antes dos lançamentos. A soma dá o SALDO_INICIAL, então o saldo do
    Início bate com a soma das carteiras. */
export function criarCarteirasDemo(): CarteiraDemo[] {
  return [
    { id: 'demo-c-1', nome: 'Conta corrente', saldoInicial: -5_286 },
    { id: 'demo-c-2', nome: 'Cartão de crédito', saldoInicial: 1_274 },
    { id: 'demo-c-3', nome: 'Carteira', saldoInicial: 465 },
    { id: 'demo-c-4', nome: 'Reserva', saldoInicial: 6_027.35 },
  ];
}

/** Saldo de hoje de cada carteira: saldo inicial, mais entradas, menos saídas, e as transferências entre elas. */
export function saldosDasCarteiras(carteiras: CarteiraDemo[], lancamentos: LancamentoTela[]) {
  const saldos = new Map(carteiras.map((carteira) => [carteira.nome, carteira.saldoInicial]));
  const somar = (nome: string | null | undefined, valor: number) => {
    if (nome && saldos.has(nome)) saldos.set(nome, (saldos.get(nome) || 0) + valor);
  };
  for (const item of lancamentos) {
    if (item.tipo === 'income') somar(item.carteira, item.valor);
    else if (item.tipo === 'expense') somar(item.carteira, -item.valor);
    else {
      somar(item.carteira, -item.valor);
      somar(item.carteiraDestino, item.valor);
    }
  }
  return carteiras.map((carteira) => ({ id: carteira.id, nome: carteira.nome, saldo: arredondar(saldos.get(carteira.nome) || 0) }));
}

/* ----------------------------------------------------------------------------------------------- datas */

type Dia = { ano: number; mes: number; dia: number };

function hojeEmBrasilia(agora = new Date()): Dia {
  const [ano, mes, dia] = agora.toLocaleDateString('en-CA', { timeZone: FUSO }).split('-').map(Number);
  return { ano, mes: mes - 1, dia };
}

function diasNoMes(ano: number, mes: number) {
  return new Date(ano, mes + 1, 0).getDate();
}

function chave(ano: number, mes: number, dia: number) {
  const data = new Date(ano, mes, 1);
  const a = data.getFullYear();
  const m = data.getMonth();
  const d = Math.min(Math.max(dia, 1), diasNoMes(a, m));
  return `${a}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function chaveHoje(agora = new Date()) {
  const hoje = hojeEmBrasilia(agora);
  return chave(hoje.ano, hoje.mes, hoje.dia);
}

/* ----------------------------------------------------------------------------------------- lançamentos */

type ModeloLancamento = {
  dia: number;
  descricao: string;
  categoria: string;
  valor: number;
  tipo: TipoLancamento;
  carteira: string;
  carteiraDestino?: string;
  formaPagamento: string;
  /** Valor que muda um pouco de um mês para outro (mercado, combustível...). */
  variavel?: boolean;
};

const MODELO_MES: ModeloLancamento[] = [
  { dia: 1, descricao: 'Aluguel', categoria: 'Moradia', valor: 1450, tipo: 'expense', carteira: 'Conta corrente', formaPagamento: 'Boleto' },
  { dia: 2, descricao: 'Supermercado', categoria: 'Alimentação', valor: 412.37, tipo: 'expense', carteira: 'Cartão de crédito', formaPagamento: 'Cartão', variavel: true },
  { dia: 3, descricao: 'Corrida de aplicativo', categoria: 'Transporte', valor: 23.9, tipo: 'expense', carteira: 'Cartão de crédito', formaPagamento: 'Cartão', variavel: true },
  { dia: 5, descricao: 'Salário', categoria: 'Salário', valor: 5200, tipo: 'income', carteira: 'Conta corrente', formaPagamento: 'Transferência bancária' },
  { dia: 6, descricao: 'Farmácia', categoria: 'Saúde', valor: 68.4, tipo: 'expense', carteira: 'Cartão de crédito', formaPagamento: 'PIX', variavel: true },
  { dia: 8, descricao: 'Conta de luz', categoria: 'Moradia', valor: 187.52, tipo: 'expense', carteira: 'Conta corrente', formaPagamento: 'Boleto', variavel: true },
  { dia: 9, descricao: 'Padaria', categoria: 'Alimentação', valor: 18.5, tipo: 'expense', carteira: 'Carteira', formaPagamento: 'Dinheiro', variavel: true },
  { dia: 10, descricao: 'Internet', categoria: 'Moradia', valor: 99.9, tipo: 'expense', carteira: 'Conta corrente', formaPagamento: 'Débito' },
  { dia: 11, descricao: 'Freela de design', categoria: 'Freelance', valor: 850, tipo: 'income', carteira: 'Cartão de crédito', formaPagamento: 'PIX', variavel: true },
  { dia: 12, descricao: 'Cinema', categoria: 'Lazer', valor: 64, tipo: 'expense', carteira: 'Cartão de crédito', formaPagamento: 'Cartão', variavel: true },
  { dia: 14, descricao: 'Combustível', categoria: 'Transporte', valor: 220, tipo: 'expense', carteira: 'Cartão de crédito', formaPagamento: 'Cartão', variavel: true },
  { dia: 15, descricao: 'Curso de inglês', categoria: 'Educação', valor: 189, tipo: 'expense', carteira: 'Conta corrente', formaPagamento: 'Boleto' },
  { dia: 16, descricao: 'Guardar na reserva', categoria: 'Outros', valor: 500, tipo: 'transfer', carteira: 'Conta corrente', carteiraDestino: 'Reserva', formaPagamento: 'Transferência bancária' },
  { dia: 18, descricao: 'Feira', categoria: 'Alimentação', valor: 76.3, tipo: 'expense', carteira: 'Carteira', formaPagamento: 'Dinheiro', variavel: true },
  { dia: 20, descricao: 'Restaurante', categoria: 'Lazer', valor: 132.8, tipo: 'expense', carteira: 'Cartão de crédito', formaPagamento: 'Cartão', variavel: true },
  { dia: 22, descricao: 'Supermercado', categoria: 'Alimentação', valor: 298.15, tipo: 'expense', carteira: 'Cartão de crédito', formaPagamento: 'Cartão', variavel: true },
  { dia: 24, descricao: 'Academia', categoria: 'Saúde', valor: 119.9, tipo: 'expense', carteira: 'Cartão de crédito', formaPagamento: 'Cartão' },
  { dia: 25, descricao: 'Água e esgoto', categoria: 'Moradia', valor: 84.12, tipo: 'expense', carteira: 'Conta corrente', formaPagamento: 'Boleto', variavel: true },
  { dia: 27, descricao: 'Reembolso do plano de saúde', categoria: 'Reembolso', valor: 140, tipo: 'income', carteira: 'Conta corrente', formaPagamento: 'PIX' },
  { dia: 28, descricao: 'Presente de aniversário', categoria: 'Lazer', valor: 150, tipo: 'expense', carteira: 'Cartão de crédito', formaPagamento: 'PIX', variavel: true },
];

/** Fator de variação por mês (0 = mês atual, 1 = mês passado...). */
const VARIACAO_MES = [1, 1.07, 0.94];

function arredondar(valor: number) {
  return Math.round(valor * 100) / 100;
}

/** Lançamentos dos três últimos meses, só até hoje. No mês atual os dias são comprimidos até hoje, para o mês
    nunca aparecer vazio no começo. */
export function criarLancamentosDemo(agora = new Date()): LancamentoTela[] {
  const hoje = hojeEmBrasilia(agora);
  const lista: LancamentoTela[] = [];
  for (let deslocamento = 2; deslocamento >= 0; deslocamento -= 1) {
    const base = new Date(hoje.ano, hoje.mes - deslocamento, 1);
    const ano = base.getFullYear();
    const mes = base.getMonth();
    MODELO_MES.forEach((modelo, indice) => {
      const dia = deslocamento === 0 && hoje.dia < 28 ? Math.max(1, Math.ceil((modelo.dia * hoje.dia) / 28)) : modelo.dia;
      const valor = modelo.variavel ? arredondar(modelo.valor * VARIACAO_MES[deslocamento]) : modelo.valor;
      lista.push({
        id: `demo-l-${deslocamento}-${indice}`,
        descricao: modelo.descricao,
        categoria: modelo.categoria,
        data: `${chave(ano, mes, dia)}T${String(8 + (indice % 12)).padStart(2, '0')}:30:00-03:00`,
        valor,
        tipo: modelo.tipo,
        carteira: modelo.carteira,
        carteiraDestino: modelo.carteiraDestino ?? null,
        formaPagamento: modelo.formaPagamento,
        status: 'CONFIRMED',
      });
    });
  }
  return lista.sort((a, b) => b.data.localeCompare(a.data));
}

export type PeriodoDemo = 'this_month' | 'last_month' | 'last_30_days' | 'last_90_days' | 'this_year';

/** Filtra os lançamentos de exemplo pelo mesmo período que o app pede para a API. */
export function filtrarPorPeriodo(lancamentos: LancamentoTela[], periodo: PeriodoDemo, agora = new Date()) {
  const hoje = hojeEmBrasilia(agora);
  const hojeChave = chave(hoje.ano, hoje.mes, hoje.dia);
  let inicio: string;
  let fim = hojeChave;
  if (periodo === 'this_month') inicio = chave(hoje.ano, hoje.mes, 1);
  else if (periodo === 'last_month') {
    inicio = chave(hoje.ano, hoje.mes - 1, 1);
    fim = chave(hoje.ano, hoje.mes - 1, 31);
  } else if (periodo === 'this_year') inicio = `${hoje.ano}-01-01`;
  else {
    const dias = periodo === 'last_30_days' ? 29 : 89;
    const data = new Date(hoje.ano, hoje.mes, hoje.dia - dias);
    inicio = chave(data.getFullYear(), data.getMonth(), data.getDate());
  }
  return lancamentos.filter((item) => {
    const dia = item.data.slice(0, 10);
    return dia >= inicio && dia <= fim;
  });
}

/* ------------------------------------------------------------------------------------------ calendário */

type ModeloEvento = {
  dia: number;
  titulo: string;
  tipo: FinancialEventType;
  valor: number | null;
  categoria: string | null;
  descricao?: string;
  manual?: boolean;
};

const MODELO_EVENTOS: ModeloEvento[] = [
  { dia: 1, titulo: 'Aluguel', tipo: 'FIXED_BILL', valor: 1450, categoria: 'Moradia' },
  { dia: 5, titulo: 'Salário', tipo: 'EXPECTED_INCOME', valor: 5200, categoria: 'Salário' },
  { dia: 8, titulo: 'Conta de luz', tipo: 'FIXED_BILL', valor: 187.52, categoria: 'Moradia' },
  { dia: 10, titulo: 'Internet', tipo: 'SUBSCRIPTION', valor: 99.9, categoria: 'Moradia' },
  { dia: 12, titulo: 'Fatura do cartão', tipo: 'CARD_BILL', valor: 1284.6, categoria: 'Outros' },
  { dia: 15, titulo: 'Curso de inglês', tipo: 'INSTALLMENT', valor: 189, categoria: 'Educação', descricao: 'Parcela do curso anual' },
  { dia: 18, titulo: 'Streaming de filmes', tipo: 'SUBSCRIPTION', valor: 55.9, categoria: 'Lazer', manual: true },
  { dia: 20, titulo: 'IPVA (parcela)', tipo: 'INSTALLMENT', valor: 312.4, categoria: 'Transporte' },
  { dia: 24, titulo: 'Academia', tipo: 'SUBSCRIPTION', valor: 119.9, categoria: 'Saúde', manual: true },
  { dia: 25, titulo: 'Água e esgoto', tipo: 'FIXED_BILL', valor: 84.12, categoria: 'Moradia' },
  { dia: 27, titulo: 'Reembolso do plano de saúde', tipo: 'EXPECTED_INCOME', valor: 140, categoria: 'Reembolso' },
  { dia: 28, titulo: 'Revisar o orçamento do mês', tipo: 'FINANCIAL_REMINDER', valor: null, categoria: null, manual: true },
];

const ORIGEM_POR_TIPO: Record<FinancialEventType, FinancialCalendarOccurrence['sourceType']> = {
  FIXED_BILL: 'EXPENSE',
  EXPECTED_INCOME: 'INCOME',
  CARD_BILL: 'CARD_BILL',
  INSTALLMENT: 'INSTALLMENT',
  SUBSCRIPTION: 'SUBSCRIPTION',
  GOAL_DEADLINE: 'GOAL',
  FINANCIAL_REMINDER: 'MANUAL',
  MANUAL_ALERT: 'MANUAL',
};

function fluxoDoTipo(tipo: string, valor: number | null): FinancialCalendarOccurrence['flow'] {
  if (valor === null) return 'neutral';
  if (tipo === 'EXPECTED_INCOME') return 'in';
  if (tipo === 'FINANCIAL_REMINDER' || tipo === 'MANUAL_ALERT' || tipo === 'GOAL_DEADLINE') return 'neutral';
  return 'out';
}

/** Monta uma ocorrência do calendário com os campos que as telas leem. */
export function criarOcorrenciaDemo(dados: {
  id: string;
  titulo: string;
  tipo: string;
  valor: number | null;
  categoria: string | null;
  data: string;
  status: FinancialEventStatus;
  descricao?: string | null;
  manual?: boolean;
  recorrencia?: string;
}): FinancialCalendarOccurrence {
  const tipo = (dados.tipo || 'FIXED_BILL') as FinancialEventType;
  const recorrencia = (dados.recorrencia || 'MONTHLY') as FinancialCalendarOccurrence['recurrence'];
  return {
    id: dados.id,
    eventId: dados.id,
    occurrenceKey: dados.id,
    seriesDate: dados.data,
    sourceType: dados.manual ? 'MANUAL' : ORIGEM_POR_TIPO[tipo] ?? 'MANUAL',
    sourceId: null,
    title: dados.titulo,
    description: dados.descricao ?? null,
    type: tipo,
    amount: dados.valor,
    category: dados.categoria,
    date: dados.data,
    endDate: null,
    recurrence: recorrencia,
    recurrenceInterval: 1,
    isRecurring: recorrencia !== 'NONE',
    status: dados.status,
    flow: fluxoDoTipo(tipo, dados.valor),
    reminderEnabled: true,
    reminderDaysBefore: 2,
    colorToken: null,
    isManual: Boolean(dados.manual),
    isOverdue: dados.status === 'OVERDUE',
    isDerived: false,
    createdAt: `${dados.data}T09:00:00-03:00`,
    updatedAt: `${dados.data}T09:00:00-03:00`,
  };
}

/** Contas e recebimentos de exemplo de um mês. Meses passados aparecem quitados; no mês atual a conta de luz fica
    vencida (se o dia já passou), para mostrar o aviso. */
export function criarEventosDoMes(mes: Date, agora = new Date()): FinancialCalendarOccurrence[] {
  const hoje = hojeEmBrasilia(agora);
  const hojeChave = chave(hoje.ano, hoje.mes, hoje.dia);
  const ano = mes.getFullYear();
  const mesIndice = mes.getMonth();
  return MODELO_EVENTOS.map((modelo, indice) => {
    const data = chave(ano, mesIndice, modelo.dia);
    const fluxo = fluxoDoTipo(modelo.tipo, modelo.valor);
    let status: FinancialEventStatus = 'PENDING';
    if (data < hojeChave) {
      if (fluxo === 'neutral') status = 'PENDING';
      else if (modelo.titulo === 'Conta de luz' && ano === hoje.ano && mesIndice === hoje.mes) status = 'OVERDUE';
      else status = fluxo === 'in' ? 'RECEIVED' : 'PAID';
    }
    return criarOcorrenciaDemo({
      id: `demo-e-${data.slice(0, 7)}-${indice}`,
      titulo: modelo.titulo,
      tipo: modelo.tipo,
      valor: modelo.valor,
      categoria: modelo.categoria,
      data,
      status,
      descricao: modelo.descricao,
      manual: modelo.manual,
    });
  });
}

function formatarDiaMes(chaveDia: string) {
  const [, mes, dia] = chaveDia.split('-');
  return `${dia}/${mes}`;
}

/** Monta o mesmo formato que GET /api/financial-calendar/month devolve, a partir das ocorrências do mês. */
export function montarSnapshotDemo(
  mes: Date,
  eventos: FinancialCalendarOccurrence[],
  agora = new Date()
): FinancialCalendarSnapshot {
  const hojeChave = chaveHoje(agora);
  const ano = mes.getFullYear();
  const mesIndice = mes.getMonth();
  const inicio = chave(ano, mesIndice, 1);
  const fim = chave(ano, mesIndice, 31);
  const doMes = eventos
    .filter((evento) => evento.date >= inicio && evento.date <= fim)
    .map((evento) => {
      const vencido = evento.status === 'OVERDUE' || (evento.status === 'PENDING' && evento.flow !== 'neutral' && evento.date < hojeChave);
      return vencido ? { ...evento, status: 'OVERDUE' as const, isOverdue: true } : { ...evento, isOverdue: false };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  const ativos = doMes.filter((evento) => evento.status !== 'CANCELED');

  const saldoAbertura = 2_150;
  let acumulado = saldoAbertura;
  const porDia = new Map<string, FinancialCalendarOccurrence[]>();
  ativos.forEach((evento) => {
    const lista = porDia.get(evento.date) || [];
    lista.push(evento);
    porDia.set(evento.date, lista);
  });
  const grupos: FinancialCalendarDayGroup[] = Array.from(porDia.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([data, lista]) => {
      const entrada = lista.filter((evento) => evento.flow === 'in').reduce((total, evento) => total + (evento.amount || 0), 0);
      const saida = lista.filter((evento) => evento.flow === 'out').reduce((total, evento) => total + (evento.amount || 0), 0);
      acumulado += entrada - saida;
      return {
        date: data,
        events: lista,
        inflow: arredondar(entrada),
        outflow: arredondar(saida),
        net: arredondar(entrada - saida),
        pendingCount: lista.filter((evento) => evento.status === 'PENDING').length,
        overdueCount: lista.filter((evento) => evento.status === 'OVERDUE').length,
        pressureScore: Math.min(100, Math.round(saida / 20)),
        pressureLevel: saida >= 1000 ? 'high' : saida >= 300 ? 'medium' : 'low',
        projectedBalance: arredondar(acumulado),
        reasons: [],
      };
    });

  const totalEntradas = ativos.filter((evento) => evento.flow === 'in').reduce((total, evento) => total + (evento.amount || 0), 0);
  const totalSaidas = ativos.filter((evento) => evento.flow === 'out').reduce((total, evento) => total + (evento.amount || 0), 0);
  const vencidos = ativos.filter((evento) => evento.status === 'OVERDUE');
  const pendentes = ativos.filter((evento) => evento.status === 'PENDING' && evento.date >= hojeChave);

  const alertas: FinancialCalendarAlert[] = [];
  vencidos.slice(0, 1).forEach((evento) => {
    alertas.push({
      id: `alerta-vencido-${evento.id}`,
      kind: 'overdue',
      severity: 'critical',
      title: `${evento.title} está vencida`,
      message: `Venceu em ${formatarDiaMes(evento.date)}. Marque como paga quando quitar, para o saldo previsto ficar certo.`,
      dayKey: evento.date,
      startDate: evento.date,
      endDate: evento.date,
      eventIds: [evento.id],
    });
  });
  const proximaGrande = pendentes.find((evento) => evento.flow === 'out' && (evento.amount || 0) >= 1000);
  if (proximaGrande) {
    alertas.push({
      id: `alerta-proxima-${proximaGrande.id}`,
      kind: 'upcoming_due',
      severity: 'warning',
      title: `${proximaGrande.title} vence em ${formatarDiaMes(proximaGrande.date)}`,
      message: 'É a maior saída prevista do mês. Deixe o valor separado na conta.',
      dayKey: proximaGrande.date,
      startDate: proximaGrande.date,
      endDate: proximaGrande.date,
      eventIds: [proximaGrande.id],
    });
  }

  return {
    period: { view: 'month', focusDate: inicio, startDate: inicio, endDate: fim },
    summary: {
      totalExpectedInflow: arredondar(totalEntradas),
      totalExpectedOutflow: arredondar(totalSaidas),
      projectedBalance: arredondar(saldoAbertura + totalEntradas - totalSaidas),
      overdueCount: vencidos.length,
      nextDue: pendentes.slice(0, 5),
    },
    events: doMes,
    groupedByDay: grupos,
    criticalDays: grupos.filter((grupo) => grupo.pressureLevel === 'high'),
    overdueEvents: vencidos,
    alerts: alertas,
    openingBalance: saldoAbertura,
  };
}

/* ------------------------------------------------------------------------------------------ metas e início */

export function criarMetasDemo(agora = new Date()): MetaTela[] {
  const hoje = hojeEmBrasilia(agora);
  return [
    { id: 'demo-m-1', nome: 'Reserva de emergência', atual: 8_400, alvo: 15_000, prazo: chave(hoje.ano + 1, 5, 30) },
    { id: 'demo-m-2', nome: 'Viagem de férias', atual: 2_150, alvo: 6_000, prazo: chave(hoje.ano + 1, 0, 15) },
    { id: 'demo-m-3', nome: 'Notebook novo', atual: 3_600, alvo: 4_500, prazo: chave(hoje.ano, hoje.mes + 3, 10) },
  ];
}

function somaPorTipo(lista: LancamentoTela[], tipo: TipoLancamento) {
  return arredondar(lista.filter((item) => item.tipo === tipo).reduce((total, item) => total + item.valor, 0));
}

/** Dados do Início calculados a partir dos lançamentos e das contas de exemplo (o que o visitante muda aparece aqui). */
export function montarInicioDemo(
  lancamentos: LancamentoTela[],
  eventos: FinancialCalendarOccurrence[],
  metas: MetaTela[],
  agora = new Date(),
  saldoInicial = SALDO_INICIAL
): DadosInicio {
  const hojeChave = chaveHoje(agora);
  const doMes = filtrarPorPeriodo(lancamentos, 'this_month', agora);
  const mesPassado = filtrarPorPeriodo(lancamentos, 'last_month', agora);
  const entradas = somaPorTipo(doMes, 'income');
  const saidas = somaPorTipo(doMes, 'expense');
  const saidasAntes = somaPorTipo(mesPassado, 'expense');
  const saldo = saldoInicial + somaPorTipo(lancamentos, 'income') - somaPorTipo(lancamentos, 'expense');

  const porCategoria = new Map<string, number>();
  doMes
    .filter((item) => item.tipo === 'expense')
    .forEach((item) => porCategoria.set(item.categoria, (porCategoria.get(item.categoria) || 0) + item.valor));

  const pendentes = eventos
    .filter((evento) => (evento.status === 'PENDING' || evento.status === 'OVERDUE') && evento.flow !== 'neutral')
    .filter((evento) => evento.status === 'OVERDUE' || evento.date >= hojeChave)
    .sort((a, b) => a.date.localeCompare(b.date));

  const vencida = pendentes.find((evento) => evento.status === 'OVERDUE' || evento.date < hojeChave);

  return {
    nome: USUARIO_DEMO.nome.split(' ')[0],
    periodoRotulo: agora.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: FUSO }),
    saldoAtual: arredondar(saldo),
    entradasMes: entradas,
    saidasMes: saidas,
    resultadoMes: arredondar(entradas - saidas),
    variacaoSaidas: saidasAntes > 0 ? Math.round(((saidas - saidasAntes) / saidasAntes) * 1000) / 10 : null,
    rotuloComparacao: 'o mês passado',
    categorias: Array.from(porCategoria.entries())
      .map(([nome, valor]) => ({ nome, valor: arredondar(valor) }))
      .sort((a, b) => b.valor - a.valor),
    proximasContas: pendentes.slice(0, 4).map((evento) => ({
      id: evento.id,
      titulo: evento.title,
      data: evento.date,
      valor: evento.amount,
      fluxo: evento.flow,
      status: evento.status,
      categoria: evento.category,
    })),
    metas,
    ultimosLancamentos: lancamentos.filter((item) => item.data.slice(0, 10) <= hojeChave).slice(0, 5),
    alertas: vencida
      ? [
          {
            id: 'demo-alerta-vencida',
            tom: 'danger',
            titulo: `${vencida.title} está vencida`,
            mensagem: 'Pague hoje para evitar juros e marque como paga em Contas e calendário.',
          },
        ]
      : [],
  };
}

/* ------------------------------------------------------------------------------------------- assinatura */

export function criarAssinaturaDemo(agora = new Date()): ResumoAssinatura {
  const hoje = hojeEmBrasilia(agora);
  const pagamentos = [2, 1, 0].map((deslocamento, indice) => {
    const vencimento = chave(hoje.ano, hoje.mes - deslocamento, 5);
    const futuro = vencimento > chave(hoje.ano, hoje.mes, hoje.dia);
    return {
      id: `demo-p-${indice}`,
      status: futuro ? 'PENDING' : 'RECEIVED',
      value: 29,
      dueDate: vencimento,
      billingType: 'PIX',
      invoiceUrl: null,
      bankSlipUrl: null,
      paymentDate: futuro ? null : vencimento,
    };
  });
  return {
    workspaceId: WORKSPACE_DEMO.id,
    workspaceName: WORKSPACE_DEMO.name,
    role: 'OWNER',
    canManage: true,
    plan: 'PRO',
    subscribedPlan: 'PRO',
    planName: 'Pro',
    status: 'ACTIVE',
    statusLabel: 'Ativa',
    statusMessage: 'Sua assinatura está em dia. A próxima cobrança chega por Pix alguns dias antes do vencimento.',
    paid: true,
    inTrial: false,
    inGracePeriod: false,
    validUntil: chave(hoje.ano, hoje.mes + 1, 5),
    cancelAtPeriodEnd: false,
    provider: 'ASAAS',
    billingTypeLabel: 'Pix',
    interval: 'MONTHLY',
    priceLabel: 'R$ 29,00 por mês',
    lastInvoiceUrl: null,
    features: [
      'Lançamentos ilimitados',
      'Relatórios completos e gráficos avançados',
      'Até 500 interações com IA por mês',
      'Metas financeiras ilimitadas',
      'Resumos e alertas no WhatsApp',
    ],
    payments: pagamentos.reverse(),
    pendingCheckout: null,
    canCancel: true,
    canSubscribe: false,
    legacyProvider: false,
  };
}

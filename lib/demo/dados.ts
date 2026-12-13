/* Dados de exemplo do modo demonstração (/demo). Nada aqui chama API nem banco: são listas fixas de valores e
   descrições. Só as datas são calculadas a partir de "hoje" (fuso de Brasília), para o mês mostrado ser sempre o atual. */

import type { LancamentoTela, MetaTela, TipoLancamento } from '@/components/telas/tipos';
import type { DividaTela } from '@/components/telas/dividas/regras';
import type { InicioPayload, PassoComecar } from '@/lib/inicio-tipos';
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

export type CarteiraDemo = { id: string; nome: string; saldoInicial: number };

/** As carteiras de exemplo e o saldo de cada uma antes dos lançamentos (três meses atrás). Com os lançamentos, o cartão
    fica com a fatura aberta (negativo), a conta corrente positiva e a reserva perto da meta de emergência. */
export function criarCarteirasDemo(): CarteiraDemo[] {
  return [
    { id: 'demo-c-1', nome: 'Conta corrente', saldoInicial: -2_986 },
    { id: 'demo-c-2', nome: 'Cartão de crédito', saldoInicial: -892 },
    { id: 'demo-c-3', nome: 'Carteira', saldoInicial: 465 },
    { id: 'demo-c-4', nome: 'Reserva', saldoInicial: 7_400.35 },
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
  { dia: 11, descricao: 'Freela de design', categoria: 'Freelance', valor: 850, tipo: 'income', carteira: 'Conta corrente', formaPagamento: 'PIX', variavel: true },
  { dia: 12, descricao: 'Pagamento da fatura do cartão', categoria: 'Outros', valor: 1284.6, tipo: 'transfer', carteira: 'Conta corrente', carteiraDestino: 'Cartão de crédito', formaPagamento: 'Transferência bancária' },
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

/** Lançamentos dos três últimos meses, só até ontem: as contas de hoje em diante ainda estão pendentes no calendário
    (criarEventosDoMes), como na conta real. A conta de luz do mês atual não foi paga (está vencida no calendário). */
export function criarLancamentosDemo(agora = new Date()): LancamentoTela[] {
  const hoje = hojeEmBrasilia(agora);
  const lista: LancamentoTela[] = [];
  for (let deslocamento = 2; deslocamento >= 0; deslocamento -= 1) {
    const base = new Date(hoje.ano, hoje.mes - deslocamento, 1);
    const ano = base.getFullYear();
    const mes = base.getMonth();
    MODELO_MES.forEach((modelo, indice) => {
      if (deslocamento === 0 && (modelo.dia >= hoje.dia || modelo.descricao === 'Conta de luz')) return;
      const dia = modelo.dia;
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

/** Tipo da carteira de exemplo pelo nome (a demonstração não guarda o tipo). */
export function tipoCarteiraDemo(nome: string) {
  const n = nome.toLowerCase();
  if (/cart[aã]o/.test(n)) return 'CREDIT_CARD';
  if (/reserva|invest|poupan/.test(n)) return 'INVESTMENT';
  if (/carteira|dinheiro/.test(n)) return 'CASH';
  return 'BANK';
}

/** Dados do Início da demonstração, com as mesmas regras de lib/server/inicio.ts (o que o visitante muda aparece aqui). */
export function montarInicioDemo(params: {
  nome?: string;
  lancamentos: LancamentoTela[];
  eventos: FinancialCalendarOccurrence[];
  metas: MetaTela[];
  carteiras: CarteiraDemo[];
  dividas: DividaTela[];
  agora?: Date;
}): InicioPayload {
  const agora = params.agora ?? new Date();
  const hoje = hojeEmBrasilia(agora);
  const hojeChave = chave(hoje.ano, hoje.mes, hoje.dia);
  const inicioMes = chave(hoje.ano, hoje.mes, 1);
  const total = diasNoMes(hoje.ano, hoje.mes);
  const fimMes = chave(hoje.ano, hoje.mes, total);
  const limite = new Date(hoje.ano, hoje.mes, hoje.dia + 30);
  const fimJanela = chave(limite.getFullYear(), limite.getMonth(), limite.getDate());
  const diasRestantes = Math.max(1, total - hoje.dia + 1);

  // saldo
  const carteiras = saldosDasCarteiras(params.carteiras, params.lancamentos).map((c) => ({ ...c, tipo: tipoCarteiraDemo(c.nome) }));
  const somaTipo = (filtro: (tipo: string) => boolean) => arredondar(carteiras.filter((c) => filtro(c.tipo)).reduce((s, c) => s + c.saldo, 0));
  const disponivel = somaTipo((t) => t !== 'CREDIT_CARD' && t !== 'INVESTMENT');

  // mês: confirmados pela data
  const doMes = params.lancamentos.filter((l) => l.data.slice(0, 10) >= inicioMes && l.data.slice(0, 10) <= hojeChave);
  const entradas = somaPorTipo(doMes, 'income');
  const saidas = somaPorTipo(doMes, 'expense');
  const inicioAnt = chave(hoje.ano, hoje.mes - 1, 1);
  const mesmoDiaAnt = chave(hoje.ano, hoje.mes - 1, hoje.dia);
  const saidasAnt = somaPorTipo(
    params.lancamentos.filter((l) => l.data.slice(0, 10) >= inicioAnt && l.data.slice(0, 10) <= mesmoDiaAnt),
    'expense'
  );

  const porCategoria = new Map<string, number>();
  doMes.filter((l) => l.tipo === 'expense').forEach((l) => porCategoria.set(l.categoria, (porCategoria.get(l.categoria) || 0) + l.valor));

  // contas pendentes (do calendário), vencidas e próximos 30 dias
  const contas = params.eventos
    .filter((e) => (e.status === 'PENDING' || e.status === 'OVERDUE') && e.flow !== 'neutral' && typeof e.amount === 'number')
    .filter((e) => e.date <= fimJanela)
    .map((e) => ({
      id: e.id,
      titulo: e.title,
      data: e.date.slice(0, 10),
      valor: Math.abs(Number(e.amount)),
      fluxo: (e.flow === 'in' ? 'entrada' : 'saida') as 'entrada' | 'saida',
      vencida: e.date.slice(0, 10) < hojeChave,
      categoria: e.category ?? null,
    }))
    .sort((a, b) => a.data.localeCompare(b.data));
  let aPagar = 0;
  let aReceber = 0;
  let vencQtd = 0;
  let vencTotal = 0;
  for (const c of contas) {
    if (c.fluxo === 'saida' && c.vencida) {
      vencQtd += 1;
      vencTotal += c.valor;
    }
    if (c.data <= fimMes) {
      if (c.fluxo === 'saida') aPagar += c.valor;
      else if (!c.vencida) aReceber += c.valor;
    }
  }
  const previsao = arredondar(disponivel + aReceber - aPagar);

  // dívidas e metas
  const abertas = params.dividas.filter((d) => d.status !== 'Quitada' && d.valorRestante > 0);
  const listaMetas = params.metas.map((m) => {
    let aporteMensal: number | null = null;
    const prazo = m.prazo ? m.prazo.slice(0, 10) : null;
    if (prazo && m.alvo > m.atual) {
      const meses = Math.max(1, Math.ceil((new Date(`${prazo}T12:00:00-03:00`).getTime() - agora.getTime()) / (30.4375 * 86400000)));
      aporteMensal = arredondar((m.alvo - m.atual) / meses);
    }
    return { id: m.id, nome: m.nome, alvo: m.alvo, atual: m.atual, prazo, aporteMensal };
  });

  const temReceita = params.lancamentos.some((l) => l.tipo === 'income') || contas.some((c) => c.fluxo === 'entrada');
  const temGasto = params.lancamentos.some((l) => l.tipo === 'expense');
  const passos: PassoComecar[] = [
    { id: 'saldo', titulo: 'Informe quanto tem hoje', texto: 'O saldo de cada conta é o ponto de partida de todas as contas do app.', feito: carteiras.some((c) => c.saldo !== 0), href: '/app/carteiras', acao: 'Informar saldo' },
    { id: 'renda', titulo: 'Diga quanto entra por mês', texto: 'Com o salário cadastrado, o app prevê o fim do mês e quanto você pode gastar por dia.', feito: temReceita, href: '/app/lancamentos?novo=receita', acao: 'Cadastrar renda' },
    { id: 'contas', titulo: 'Cadastre as contas fixas', texto: 'Aluguel, luz, internet, cartão: o app avisa antes de cada vencimento.', feito: params.eventos.length > 0, href: '/app/dividas?novo=conta-fixa', acao: 'Cadastrar contas' },
    { id: 'gasto', titulo: 'Registre o primeiro gasto', texto: 'Pelo botão Novo lançamento, por áudio no WhatsApp ou importando o extrato do banco.', feito: temGasto, href: '/app/lancamentos?novo=1', acao: 'Registrar gasto' },
    { id: 'extrato', titulo: 'Traga o extrato do banco', texto: 'Importe o arquivo OFX ou CSV do seu banco e o mês se monta com os valores reais.', feito: false, href: '/app/carteiras?importar=1', acao: 'Importar extrato' },
    { id: 'whatsapp', titulo: 'Conecte o WhatsApp', texto: 'Mande "gastei 42 no mercado" e o lançamento entra sozinho.', feito: false, href: '/app/whatsapp', acao: 'Conectar' },
    { id: 'meta', titulo: 'Crie uma meta', texto: 'Diga quanto quer juntar e até quando: o app calcula quanto guardar por mês.', feito: params.metas.length > 0, href: '/app/metas?nova=1', acao: 'Criar meta' },
  ];

  return {
    hoje: hojeChave,
    mes: { inicio: inicioMes, fim: fimMes, diaDoMes: hoje.dia, diasNoMes: total, diasRestantes },
    saldo: {
      disponivel,
      investido: somaTipo((t) => t === 'INVESTMENT'),
      cartao: somaTipo((t) => t === 'CREDIT_CARD'),
      carteiras: carteiras.map((c) => ({ id: c.id, nome: c.nome, tipo: c.tipo, saldo: c.saldo })),
    },
    mesAtual: { entradas, saidas, resultado: arredondar(entradas - saidas) },
    ritmo: { saidasAteHojeMesPassado: saidasAnt, variacaoPct: saidasAnt > 0 ? Math.round(((saidas - saidasAnt) / saidasAnt) * 1000) / 10 : null },
    aReceberAteFimDoMes: arredondar(aReceber),
    aPagarAteFimDoMes: arredondar(aPagar),
    vencidas: { quantidade: vencQtd, total: arredondar(vencTotal) },
    previsaoFimDoMes: previsao,
    livrePorDia: arredondar(Math.max(0, previsao) / diasRestantes),
    categorias: Array.from(porCategoria.entries())
      .map(([nome, valor]) => ({ nome, cor: null, total: arredondar(valor) }))
      .filter((c) => c.total > 0)
      .sort((a, b) => b.total - a.total),
    proximas: contas.slice(0, 8),
    ultimos: params.lancamentos
      .filter((l) => l.data.slice(0, 10) <= hojeChave)
      .sort((a, b) => b.data.localeCompare(a.data))
      .slice(0, 6)
      .map((l) => ({
        id: l.id,
        descricao: l.descricao,
        categoria: l.categoria,
        data: l.data.slice(0, 10),
        valor: l.valor,
        tipo: l.tipo === 'income' ? 'INCOME' : l.tipo === 'expense' ? 'EXPENSE' : 'TRANSFER',
        carteira: l.carteira,
        status: 'CONFIRMED',
      })),
    dividas: {
      quantidade: abertas.length,
      emAberto: arredondar(abertas.reduce((s, d) => s + d.valorRestante, 0)),
      jurosMes: arredondar(abertas.reduce((s, d) => s + d.valorRestante * (d.jurosMensal / 100), 0)),
    },
    metas: listaMetas,
    comecar: { passos, concluidos: passos.filter((p) => p.feito).length, total: passos.length },
    semDados: false,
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

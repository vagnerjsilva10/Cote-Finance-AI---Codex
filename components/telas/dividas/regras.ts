/* Formatos e regras da tela de Dívidas. As regras são as mesmas do app antigo: status derivado do saldo e do
   vencimento, próximo vencimento pelo dia do mês, impacto mensal das contas fixas e os grupos por prazo. */

import { computeConventionalDebtNextDueDate } from '@/lib/debts';

export type StatusDivida = 'Em aberto' | 'Quitada' | 'Atrasada' | 'Parcelada';
export type FrequenciaContaFixa = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
export type StatusContaFixa = 'Ativa' | 'Pausada' | 'Encerrada';

/** Dívida com valor total definido (empréstimo, cartão, acordo...). */
export type DividaTela = {
  id: string;
  credor: string;
  valorOriginal: number;
  valorRestante: number;
  jurosMensal: number;
  diaVencimento: number;
  /** AAAA-MM-DD ou ISO; pode faltar em dívidas antigas, que só têm o dia do mês. */
  vencimento: string | null;
  categoria: string;
  status: StatusDivida;
};

/** Conta que se repete (água, luz, aluguel...). */
export type ContaFixaTela = {
  id: string;
  credor: string;
  valor: number;
  categoria: string;
  frequencia: FrequenciaContaFixa;
  intervalo: number;
  inicio: string;
  fim: string | null;
  diaVencimento: number | null;
  proximoVencimento: string;
  status: StatusContaFixa;
  observacoes: string | null;
  /** Contas fixas antigas foram gravadas como dívida; o app guarda a origem para editar no lugar certo. */
  origem: 'recurring_debt' | 'legacy_debt';
  dividaLegadaId: string | null;
};

/** Pagamento registrado (lançamento de saída ligado à dívida). */
export type PagamentoDivida = {
  id: string;
  dividaId: string;
  valor: number;
  data: string;
  descricao: string;
};

export type DadosFormDivida = {
  credor: string;
  valorOriginal: number;
  valorPago: number;
  temJuros: boolean;
  jurosMensal: number;
  /** AAAA-MM-DD */
  vencimento: string;
  categoria: string;
};

export type DadosFormContaFixa = {
  credor: string;
  valor: number;
  categoria: string;
  frequencia: FrequenciaContaFixa;
  intervalo: number;
  /** Primeira cobrança, AAAA-MM-DD. */
  inicio: string;
  fim: string;
  observacoes: string;
};

export const CATEGORIAS_DIVIDA = [
  'Cartão de crédito',
  'Empréstimo',
  'Financiamento',
  'Cheque especial',
  'Acordo',
  'Pessoa física',
  'Outros',
];

/** Atalhos de contas fixas (mesmas categorias e dias do app antigo). */
export const ATALHOS_CONTA_FIXA = [
  { categoria: 'Água', dia: 10 },
  { categoria: 'Luz', dia: 10 },
  { categoria: 'Internet', dia: 15 },
  { categoria: 'Aluguel', dia: 5 },
];

export const CATEGORIAS_CONTA_FIXA = ['Água', 'Luz', 'Internet', 'Aluguel', 'Outros'];

export const ROTULO_FREQUENCIA: Record<FrequenciaContaFixa, string> = {
  WEEKLY: 'Semanal',
  MONTHLY: 'Mensal',
  QUARTERLY: 'Trimestral',
  YEARLY: 'Anual',
};

const DESCRICAO_PADRAO: Record<string, string> = {
  agua: 'Conta de água',
  luz: 'Conta de luz',
  internet: 'Conta de internet',
  aluguel: 'Aluguel',
  telefone: 'Conta de telefone',
  condominio: 'Condomínio',
  assinatura: 'Assinatura',
};

function normalizar(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();
}

/** Descrição sugerida quando a pessoa escolhe a categoria de uma conta fixa. */
export function descricaoPadraoContaFixa(categoria: string) {
  return DESCRICAO_PADRAO[normalizar(categoria)] || (categoria && categoria !== 'Outros' ? `Conta de ${categoria.toLowerCase()}` : '');
}

/* ------------------------------------------------------------------------------------------------- datas */

export function inicioDoDia(data: Date) {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate());
}

export function paraChaveLocal(data: Date) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
}

/** "2026-12-12" (ou ISO completo) para Date local à meia-noite. */
export function lerDataLocal(valor: string | null | undefined) {
  const trecho = String(valor || '').slice(0, 10);
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trecho);
  if (!partes) return null;
  const data = new Date(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]));
  return Number.isNaN(data.getTime()) ? null : data;
}

export function diasEntre(alvo: Date, referencia = new Date()) {
  return Math.round((inicioDoDia(alvo).getTime() - inicioDoDia(referencia).getTime()) / 86400000);
}

/** Vencimento da dívida: a data gravada ou, nas antigas, o próximo dia do mês. */
export function vencimentoDaDivida(divida: Pick<DividaTela, 'vencimento' | 'diaVencimento'>, hoje = new Date()) {
  return lerDataLocal(divida.vencimento) ?? computeConventionalDebtNextDueDate({ dueDay: divida.diaVencimento, now: hoje });
}

/** Próximo dia do mês a partir de hoje (padrão do campo de vencimento: dia 10). */
export function proximoDiaDoMes(dia: number, hoje = new Date()) {
  return computeConventionalDebtNextDueDate({ dueDay: dia, now: hoje });
}

/** Leva a data até o dia da semana pedido (mesma regra do app antigo para contas semanais). */
export function alinharAoDiaDaSemana(inicio: string, diaSemana: number) {
  const data = lerDataLocal(inicio);
  if (!data || diaSemana < 0 || diaSemana > 6) return inicio;
  const deslocamento = (diaSemana - data.getDay() + 7) % 7;
  return paraChaveLocal(new Date(data.getFullYear(), data.getMonth(), data.getDate() + deslocamento));
}

/* ---------------------------------------------------------------------------------------------- regras */

/** Status gravado no banco: quitada sem saldo, atrasada se o vencimento passou, senão em aberto. */
export function statusDerivado(restante: number, vencimento: string | null | undefined, hoje = new Date()): StatusDivida {
  if (restante <= 0) return 'Quitada';
  const data = lerDataLocal(vencimento);
  if (data && inicioDoDia(data).getTime() < inicioDoDia(hoje).getTime()) return 'Atrasada';
  return 'Em aberto';
}

export type GrupoDivida = 'atrasadas' | 'hoje' | 'semana' | 'mes' | 'futuras' | 'quitadas';

export const ORDEM_GRUPOS: GrupoDivida[] = ['atrasadas', 'hoje', 'semana', 'mes', 'futuras', 'quitadas'];

export const ROTULO_GRUPO: Record<GrupoDivida, string> = {
  atrasadas: 'Atrasadas',
  hoje: 'Vencem hoje',
  semana: 'Próximos 7 dias',
  mes: 'Ainda neste mês',
  futuras: 'Mais para frente',
  quitadas: 'Quitadas',
};

export function grupoDaDivida(divida: DividaTela, hoje = new Date()): GrupoDivida {
  if (divida.valorRestante <= 0) return 'quitadas';
  const vencimento = vencimentoDaDivida(divida, hoje);
  const dias = diasEntre(vencimento, hoje);
  if (dias < 0) return 'atrasadas';
  if (dias === 0) return 'hoje';
  if (dias <= 7) return 'semana';
  if (vencimento.getMonth() === hoje.getMonth() && vencimento.getFullYear() === hoje.getFullYear()) return 'mes';
  return 'futuras';
}

/** Quanto a conta fixa pesa por mês (semanal x 52 / 12, anual / 12...). */
export function impactoMensal(conta: Pick<ContaFixaTela, 'valor' | 'frequencia' | 'intervalo'>) {
  const intervalo = Math.max(1, conta.intervalo || 1);
  if (conta.frequencia === 'WEEKLY') return (conta.valor * 52) / 12 / intervalo;
  if (conta.frequencia === 'YEARLY') return conta.valor / (12 * intervalo);
  if (conta.frequencia === 'QUARTERLY') return conta.valor / (3 * intervalo);
  return conta.valor / intervalo;
}

/** Cobranças previstas nos próximos 30 dias. */
export function impactoEm30Dias(contas: ContaFixaTela[], hoje = new Date()) {
  const limite = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 30);
  return contas
    .filter((conta) => conta.status === 'Ativa')
    .reduce((total, conta) => {
      const proximo = lerDataLocal(conta.proximoVencimento);
      if (!proximo) return total;
      const dias = diasEntre(proximo, hoje);
      if (conta.frequencia === 'WEEKLY') {
        if (dias > 30) return total;
        const aCada = Math.max(1, conta.intervalo || 1) * 7;
        const ocorrencias = 1 + Math.floor(Math.max(0, 30 - Math.max(0, dias)) / aCada);
        return total + conta.valor * Math.max(1, ocorrencias);
      }
      return proximo <= limite ? total + conta.valor : total;
    }, 0);
}

/** Texto da frequência: "Mensal", "A cada 2 semanas", "Anual"... */
export function textoFrequencia(conta: Pick<ContaFixaTela, 'frequencia' | 'intervalo'>) {
  const intervalo = Math.max(1, conta.intervalo || 1);
  if (intervalo === 1 || conta.frequencia === 'MONTHLY') return ROTULO_FREQUENCIA[conta.frequencia];
  if (conta.frequencia === 'WEEKLY') return `A cada ${intervalo} semanas`;
  if (conta.frequencia === 'QUARTERLY') return `A cada ${intervalo} trimestres`;
  return `A cada ${intervalo} anos`;
}

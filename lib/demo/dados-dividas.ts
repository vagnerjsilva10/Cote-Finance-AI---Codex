/* Dívidas e contas fixas de exemplo do /demo. Valores e nomes fixos; só as datas acompanham o dia de hoje. */

import { computeNextRecurringDebtDueDate } from '@/lib/debts';
import {
  paraChaveLocal,
  proximoDiaDoMes,
  statusDerivado,
  type ContaFixaTela,
  type DividaTela,
  type PagamentoDivida,
} from '@/components/telas/dividas/regras';

export type EstadoDividasDemo = {
  dividas: DividaTela[];
  contasFixas: ContaFixaTela[];
  pagamentos: PagamentoDivida[];
};

function diasAtras(agora: Date, dias: number) {
  return paraChaveLocal(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - dias));
}

function mesesAtras(agora: Date, meses: number, dia: number) {
  const base = new Date(agora.getFullYear(), agora.getMonth() - meses, 1);
  const ultimo = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  return paraChaveLocal(new Date(base.getFullYear(), base.getMonth(), Math.min(dia, ultimo)));
}

function divida(dados: Omit<DividaTela, 'status' | 'diaVencimento'>): DividaTela {
  const dia = Number(String(dados.vencimento).slice(8, 10)) || 10;
  return { ...dados, diaVencimento: dia, status: statusDerivado(dados.valorRestante, dados.vencimento) };
}

/** Próxima cobrança calculada pela mesma regra do servidor. */
export function proximaCobranca(conta: Pick<ContaFixaTela, 'frequencia' | 'intervalo' | 'inicio' | 'diaVencimento'>, agora = new Date()) {
  const [ano, mes, dia] = conta.inicio.slice(0, 10).split('-').map(Number);
  return paraChaveLocal(
    computeNextRecurringDebtDueDate({
      frequency: conta.frequencia,
      interval: conta.intervalo,
      startDate: new Date(ano, (mes || 1) - 1, dia || 1),
      dueDay: conta.diaVencimento,
      now: agora,
    })
  );
}

function contaFixa(dados: Omit<ContaFixaTela, 'proximoVencimento' | 'origem' | 'dividaLegadaId' | 'fim'> & { fim?: string | null }, agora: Date): ContaFixaTela {
  const base = { ...dados, fim: dados.fim ?? null, origem: 'recurring_debt' as const, dividaLegadaId: null };
  return { ...base, proximoVencimento: proximaCobranca(base, agora) };
}

export function criarDividasDemo(agora = new Date()): EstadoDividasDemo {
  const dividas: DividaTela[] = [
    divida({
      id: 'demo-d-1',
      credor: 'Empréstimo pessoal',
      valorOriginal: 8_000,
      valorRestante: 5_200,
      jurosMensal: 2.1,
      vencimento: paraChaveLocal(proximoDiaDoMes(15, agora)),
      categoria: 'Empréstimo',
    }),
    divida({
      id: 'demo-d-2',
      credor: 'Fatura parcelada do cartão',
      valorOriginal: 3_600,
      valorRestante: 2_400,
      jurosMensal: 4.5,
      vencimento: diasAtras(agora, 3),
      categoria: 'Cartão de crédito',
    }),
    divida({
      id: 'demo-d-3',
      credor: 'Acordo da loja de móveis',
      valorOriginal: 1_800,
      valorRestante: 300,
      jurosMensal: 0,
      vencimento: paraChaveLocal(proximoDiaDoMes(28, agora)),
      categoria: 'Acordo',
    }),
    divida({
      id: 'demo-d-4',
      credor: 'Dinheiro emprestado do irmão',
      valorOriginal: 1_200,
      valorRestante: 0,
      jurosMensal: 0,
      vencimento: mesesAtras(agora, 1, 20),
      categoria: 'Pessoa física',
    }),
  ];

  const pagamentos: PagamentoDivida[] = [
    { id: 'demo-pd-1', dividaId: 'demo-d-1', valor: 400, data: mesesAtras(agora, 2, 15), descricao: 'Pagamento de dívida: Empréstimo pessoal' },
    { id: 'demo-pd-2', dividaId: 'demo-d-1', valor: 400, data: mesesAtras(agora, 1, 15), descricao: 'Pagamento de dívida: Empréstimo pessoal' },
    { id: 'demo-pd-3', dividaId: 'demo-d-2', valor: 600, data: mesesAtras(agora, 1, 10), descricao: 'Pagamento de dívida: Fatura parcelada do cartão' },
    { id: 'demo-pd-4', dividaId: 'demo-d-3', valor: 500, data: mesesAtras(agora, 2, 28), descricao: 'Pagamento de dívida: Acordo da loja de móveis' },
    { id: 'demo-pd-5', dividaId: 'demo-d-3', valor: 500, data: mesesAtras(agora, 1, 28), descricao: 'Pagamento de dívida: Acordo da loja de móveis' },
    { id: 'demo-pd-7', dividaId: 'demo-d-3', valor: 500, data: mesesAtras(agora, 0, Math.min(agora.getDate(), 5)), descricao: 'Pagamento de dívida: Acordo da loja de móveis' },
    { id: 'demo-pd-6', dividaId: 'demo-d-4', valor: 1_200, data: mesesAtras(agora, 1, 20), descricao: 'Pagamento de dívida: Dinheiro emprestado do irmão' },
  ];

  const contasFixas: ContaFixaTela[] = [
    contaFixa(
      { id: 'demo-cf-1', credor: 'Aluguel', valor: 1_450, categoria: 'Aluguel', frequencia: 'MONTHLY', intervalo: 1, inicio: mesesAtras(agora, 14, 1), diaVencimento: 1, status: 'Ativa', observacoes: null },
      agora
    ),
    contaFixa(
      { id: 'demo-cf-2', credor: 'Conta de luz', valor: 187.52, categoria: 'Luz', frequencia: 'MONTHLY', intervalo: 1, inicio: mesesAtras(agora, 14, 8), diaVencimento: 8, status: 'Ativa', observacoes: 'O valor muda um pouco todo mês.' },
      agora
    ),
    contaFixa(
      { id: 'demo-cf-3', credor: 'Internet', valor: 99.9, categoria: 'Internet', frequencia: 'MONTHLY', intervalo: 1, inicio: mesesAtras(agora, 10, 10), diaVencimento: 10, status: 'Ativa', observacoes: null },
      agora
    ),
    contaFixa(
      { id: 'demo-cf-4', credor: 'Água e esgoto', valor: 84.12, categoria: 'Água', frequencia: 'MONTHLY', intervalo: 1, inicio: mesesAtras(agora, 14, 25), diaVencimento: 25, status: 'Ativa', observacoes: null },
      agora
    ),
    contaFixa(
      { id: 'demo-cf-5', credor: 'Seguro do carro', valor: 1_980, categoria: 'Outros', frequencia: 'YEARLY', intervalo: 1, inicio: mesesAtras(agora, 9, 12), diaVencimento: 12, status: 'Ativa', observacoes: null },
      agora
    ),
    contaFixa(
      { id: 'demo-cf-6', credor: 'Streaming de filmes', valor: 55.9, categoria: 'Outros', frequencia: 'MONTHLY', intervalo: 1, inicio: mesesAtras(agora, 6, 18), diaVencimento: 18, status: 'Pausada', observacoes: 'Pausada até as férias.' },
      agora
    ),
  ];

  return { dividas, contasFixas, pagamentos };
}

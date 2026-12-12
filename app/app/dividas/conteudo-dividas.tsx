'use client';

import * as React from 'react';
import { TelaDividas } from '@/components/telas/dividas/tela-dividas';
import {
  lerDataLocal,
  paraChaveLocal,
  statusDerivado,
  type ContaFixaTela,
  type DadosFormContaFixa,
  type DadosFormDivida,
  type DividaTela,
  type PagamentoDivida,
} from '@/components/telas/dividas/regras';
import { useSessao } from '@/components/app/sessao/provedor-sessao';
import { mapLegacyDebtStatusToLabel } from '@/lib/debts';
import { fetchDebtsContext, fetchRecurringDebtsContext } from '@/app/app/modules/debts/data-client';
import { fetchResourceJson } from '@/app/app/modules/shared/resource-client';

/* Dívidas do app: as mesmas rotas e os mesmos corpos de requisição do app antigo. GET/POST/PATCH/DELETE /api/debts e
   /api/recurring-debts; o pagamento atualiza o saldo da dívida e cria um lançamento de saída (POST /api/transactions,
   origem DEBT), igual ao antigo. Os pagamentos já feitos vêm de /api/transactions pela categoria "Pagamento de dívida". */

const CATEGORIA_PAGAMENTO = 'Pagamento de dívida';
const CARTEIRA_PADRAO = 'Carteira principal';

async function lerErro(resposta: Response, padrao: string) {
  const dados = await resposta.json().catch(() => ({}));
  if (typeof dados?.error === 'string' && dados.error) return dados.error;
  if (typeof dados?.message === 'string' && dados.message) return dados.message;
  return padrao;
}

function mapearDivida(item: any): DividaTela {
  return {
    id: String(item?.id ?? ''),
    credor: String(item?.creditor || ''),
    valorOriginal: Number(item?.original_amount || 0),
    valorRestante: Number(item?.remaining_amount || 0),
    jurosMensal: Number(item?.interest_rate_monthly || 0),
    diaVencimento: Number(item?.due_day || 1),
    vencimento: typeof item?.due_date === 'string' ? item.due_date : null,
    categoria: String(item?.category || 'Outros'),
    status: mapLegacyDebtStatusToLabel(item?.status) as DividaTela['status'],
  };
}

function mapearContaFixa(item: any): ContaFixaTela {
  const status = String(item?.status || '').toUpperCase();
  return {
    id: String(item?.id ?? ''),
    credor: String(item?.creditor || ''),
    valor: Number(item?.amount || 0),
    categoria: String(item?.category || 'Outros'),
    frequencia: String(item?.frequency || 'MONTHLY').toUpperCase() as ContaFixaTela['frequencia'],
    intervalo: Number(item?.interval || 1),
    inicio: typeof item?.start_date === 'string' ? item.start_date : new Date().toISOString(),
    fim: typeof item?.end_date === 'string' ? item.end_date : null,
    diaVencimento: item?.due_day === null || item?.due_day === undefined ? null : Number(item.due_day),
    proximoVencimento: typeof item?.next_due_date === 'string' ? item.next_due_date : new Date().toISOString(),
    status: status === 'PAUSED' ? 'Pausada' : status === 'ENDED' ? 'Encerrada' : 'Ativa',
    observacoes: item?.notes ? String(item.notes) : null,
    origem: item?.source === 'legacy_debt' ? 'legacy_debt' : 'recurring_debt',
    dividaLegadaId: item?.legacy_debt_id ? String(item.legacy_debt_id) : null,
  };
}

/** Lançamentos de pagamento criados pela tela (origem DEBT e origin_id "debt-payment:<id>:<momento>"). */
function mapearPagamentos(lista: any[]): PagamentoDivida[] {
  return lista
    .filter((tx) => String(tx?.origin_type || '').toUpperCase() === 'DEBT')
    .filter((tx) => String(tx?.status || 'CONFIRMED').toUpperCase() === 'CONFIRMED')
    .map((tx) => {
      const correspondencia = /^debt-payment:([^:]+):/.exec(String(tx?.origin_id || ''));
      if (!correspondencia) return null;
      // A data do pagamento é gravada como "AAAA-MM-DD" (meia-noite UTC): o dia certo é o começo do texto ISO.
      const data = typeof tx?.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(tx.date) ? tx.date.slice(0, 10) : '';
      return {
        id: String(tx?.id ?? ''),
        dividaId: correspondencia[1],
        valor: Math.abs(Number(tx?.amount || 0)),
        data,
        descricao: String(tx?.description || ''),
      };
    })
    .filter((item): item is PagamentoDivida => Boolean(item && item.data));
}

export function ConteudoDividas() {
  const { obterCabecalhos, workspaceAtivoId, shell, recarregarShell } = useSessao();
  const [dividas, setDividas] = React.useState<DividaTela[]>([]);
  const [contasFixas, setContasFixas] = React.useState<ContaFixaTela[]>([]);
  const [pagamentos, setPagamentos] = React.useState<PagamentoDivida[]>([]);
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState<string | null>(null);
  const [versao, setVersao] = React.useState(0);

  const carteiraPagamento = shell?.wallets?.[0]?.name || null;

  const carregarDividas = React.useCallback(async () => {
    const lista = await fetchDebtsContext({ getAuthHeaders: obterCabecalhos, workspaceIdOverride: workspaceAtivoId });
    setDividas(Array.isArray(lista) ? lista.map(mapearDivida) : []);
  }, [obterCabecalhos, workspaceAtivoId]);

  const carregarContasFixas = React.useCallback(async () => {
    const lista = await fetchRecurringDebtsContext({ getAuthHeaders: obterCabecalhos, workspaceIdOverride: workspaceAtivoId });
    setContasFixas(Array.isArray(lista) ? lista.map(mapearContaFixa) : []);
  }, [obterCabecalhos, workspaceAtivoId]);

  const carregarPagamentos = React.useCallback(async () => {
    try {
      const lista = await fetchResourceJson<any[]>({
        path: `/api/transactions?category=${encodeURIComponent(CATEGORIA_PAGAMENTO)}`,
        getAuthHeaders: obterCabecalhos,
        workspaceIdOverride: workspaceAtivoId,
      });
      setPagamentos(Array.isArray(lista) ? mapearPagamentos(lista) : []);
    } catch {
      // O histórico de pagamentos é complementar: sem ele a tela continua funcionando.
    }
  }, [obterCabecalhos, workspaceAtivoId]);

  React.useEffect(() => {
    if (!workspaceAtivoId) return;
    let ativo = true;
    setCarregando(true);
    setErro(null);
    Promise.all([carregarDividas(), carregarContasFixas(), carregarPagamentos()])
      .catch((falha) => {
        if (ativo) setErro(falha instanceof Error ? falha.message : 'Não foi possível carregar as dívidas.');
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [carregarContasFixas, carregarDividas, carregarPagamentos, versao, workspaceAtivoId]);

  const enviar = React.useCallback(
    async (rota: string, metodo: 'POST' | 'PATCH' | 'DELETE', corpo: Record<string, unknown>, padrao: string) => {
      const resposta = await fetch(rota, { method: metodo, headers: await obterCabecalhos(true), body: JSON.stringify(corpo) });
      if (!resposta.ok) throw new Error(await lerErro(resposta, padrao));
    },
    [obterCabecalhos]
  );

  const aoSalvarDivida = async (dados: DadosFormDivida, editando: DividaTela | null) => {
    const vencimento = lerDataLocal(dados.vencimento);
    const restante = Math.max(0, dados.valorOriginal - dados.valorPago);
    await enviar(
      '/api/debts',
      editando ? 'PATCH' : 'POST',
      {
        ...(editando ? { id: editando.id } : {}),
        creditor: dados.credor,
        originalAmount: dados.valorOriginal,
        remainingAmount: restante,
        interestRateMonthly: dados.temJuros ? dados.jurosMensal : 0,
        dueDate: vencimento ? paraChaveLocal(vencimento) : null,
        dueDay: vencimento ? vencimento.getDate() : undefined,
        category: dados.categoria,
        status: statusDerivado(restante, vencimento ? paraChaveLocal(vencimento) : null),
      },
      'Falha ao salvar a dívida.'
    );
    await carregarDividas();
  };

  const aoExcluirDivida = async (divida: DividaTela) => {
    await enviar('/api/debts', 'DELETE', { id: divida.id }, 'Falha ao excluir a dívida.');
    await carregarDividas();
  };

  const aoRegistrarPagamento = async (divida: DividaTela, valor: number, data: string) => {
    const restante = Math.max(0, divida.valorRestante - valor);
    await enviar(
      '/api/debts',
      'PATCH',
      { id: divida.id, remainingAmount: restante, status: statusDerivado(restante, divida.vencimento ?? data) },
      'Falha ao registrar o pagamento.'
    );
    const resposta = await fetch('/api/transactions', {
      method: 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({
        description: `Pagamento de dívida: ${divida.credor}`,
        amount: valor,
        date: data,
        dueDate: data,
        wallet: carteiraPagamento || CARTEIRA_PADRAO,
        category: CATEGORIA_PAGAMENTO,
        type: 'EXPENSE',
        flowType: 'Saida',
        paymentMethod: 'Outro',
        status: 'CONFIRMED',
        originType: 'DEBT',
        originId: `debt-payment:${divida.id}:${Date.now()}`,
      }),
    });
    if (!resposta.ok) {
      await carregarDividas();
      throw new Error(await lerErro(resposta, 'O saldo da dívida foi atualizado, mas o lançamento do pagamento falhou.'));
    }
    await Promise.all([carregarDividas(), carregarPagamentos()]);
    void recarregarShell();
  };

  const aoQuitar = async (divida: DividaTela) => {
    await enviar('/api/debts', 'PATCH', { id: divida.id, remainingAmount: 0, status: 'Quitada' }, 'Falha ao quitar a dívida.');
    await carregarDividas();
  };

  const aoReabrir = async (divida: DividaTela) => {
    const restante = Math.max(0, divida.valorOriginal);
    await enviar(
      '/api/debts',
      'PATCH',
      { id: divida.id, remainingAmount: restante, status: statusDerivado(restante, divida.vencimento) },
      'Falha ao reabrir a dívida.'
    );
    await carregarDividas();
  };

  const aoSalvarContaFixa = async (dados: DadosFormContaFixa, editando: ContaFixaTela | null) => {
    const diaDoInicio = lerDataLocal(dados.inicio)?.getDate() ?? null;
    const diaMensal = editando?.origem === 'legacy_debt' ? editando.diaVencimento ?? diaDoInicio : diaDoInicio;
    await enviar(
      '/api/recurring-debts',
      editando ? 'PATCH' : 'POST',
      {
        ...(editando ? { id: editando.id, source: editando.origem, legacyDebtId: editando.dividaLegadaId } : {}),
        creditor: dados.credor,
        amount: dados.valor,
        category: dados.categoria,
        frequency: dados.frequencia,
        interval: dados.frequencia === 'MONTHLY' ? 1 : dados.intervalo,
        startDate: dados.inicio,
        endDate: dados.fim ? dados.fim : null,
        dueDay: dados.frequencia === 'MONTHLY' ? diaMensal : null,
        notes: dados.observacoes || null,
      },
      'Falha ao salvar a conta fixa.'
    );
    await carregarContasFixas();
  };

  const aoExcluirContaFixa = async (conta: ContaFixaTela) => {
    await enviar(
      '/api/recurring-debts',
      'DELETE',
      { id: conta.id, source: conta.origem, legacyDebtId: conta.dividaLegadaId },
      'Falha ao excluir a conta fixa.'
    );
    await carregarContasFixas();
  };

  const aoAlternarContaFixa = async (conta: ContaFixaTela) => {
    await enviar(
      '/api/recurring-debts',
      'PATCH',
      {
        id: conta.id,
        source: conta.origem,
        legacyDebtId: conta.dividaLegadaId,
        status: conta.status === 'Ativa' ? 'Pausada' : 'Ativa',
      },
      'Falha ao atualizar a conta fixa.'
    );
    await carregarContasFixas();
  };

  return (
    <TelaDividas
      dividas={dividas}
      contasFixas={contasFixas}
      pagamentos={pagamentos}
      carregando={carregando || !workspaceAtivoId}
      erro={erro}
      aoTentarDeNovo={() => setVersao((atual) => atual + 1)}
      carteiraPagamento={carteiraPagamento}
      aoSalvarDivida={aoSalvarDivida}
      aoExcluirDivida={aoExcluirDivida}
      aoRegistrarPagamento={aoRegistrarPagamento}
      aoQuitar={aoQuitar}
      aoReabrir={aoReabrir}
      aoSalvarContaFixa={aoSalvarContaFixa}
      aoExcluirContaFixa={aoExcluirContaFixa}
      aoAlternarContaFixa={aoAlternarContaFixa}
    />
  );
}

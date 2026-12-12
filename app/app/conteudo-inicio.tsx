'use client';

import * as React from 'react';
import { PainelInicio } from '@/components/telas/inicio/painel-inicio';
import type { DadosInicio } from '@/components/telas/tipos';
import { nomeDoMes } from '@/components/telas/formatos';
import { useSessao } from '@/components/app/sessao/provedor-sessao';
import { mapearMetaApi, somarSaidasPorCategoria } from '@/components/app/mapeadores';
import { fetchDashboardOverviewResource } from '@/app/app/modules/dashboard/data-client';
import { fetchResourceJson } from '@/app/app/modules/shared/resource-client';
import { applyPeriodSelectionToSearchParams } from '@/lib/date/period-resolver';

const FUSO = 'America/Sao_Paulo';

/* Dados do Início: /api/dashboard/overview (saldo, entradas, saídas, próximas contas, últimos lançamentos),
   /api/transactions do mês (gastos por categoria) e /api/goals (metas). */
export function ConteudoInicio() {
  const { obterCabecalhos, workspaceAtivoId, nomeUsuario } = useSessao();
  const [dados, setDados] = React.useState<DadosInicio | null>(null);
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState<string | null>(null);
  const [tentativa, setTentativa] = React.useState(0);

  React.useEffect(() => {
    if (!workspaceAtivoId) return;
    let ativo = true;
    setCarregando(true);
    setErro(null);

    const consulta = new URLSearchParams();
    applyPeriodSelectionToSearchParams(consulta, { period: 'this_month', startDate: null, endDate: null, timeZone: FUSO });

    const carregar = async () => {
      const [resumo, transacoes, metas] = await Promise.allSettled([
        fetchDashboardOverviewResource({
          getAuthHeaders: obterCabecalhos,
          workspaceIdOverride: workspaceAtivoId,
          periodSelection: { period: 'this_month', startDate: null, endDate: null, timeZone: FUSO },
        }),
        fetchResourceJson<any[]>({
          path: `/api/transactions?${consulta.toString()}`,
          getAuthHeaders: obterCabecalhos,
          workspaceIdOverride: workspaceAtivoId,
        }),
        fetchResourceJson<any[]>({ path: '/api/goals', getAuthHeaders: obterCabecalhos, workspaceIdOverride: workspaceAtivoId }),
      ]);
      if (!ativo) return;

      if (resumo.status === 'rejected') {
        setErro(resumo.reason instanceof Error ? resumo.reason.message : 'Não foi possível carregar o resumo do mês.');
        return;
      }

      const visao = resumo.value;
      const listaTransacoes = transacoes.status === 'fulfilled' && Array.isArray(transacoes.value) ? transacoes.value : [];
      const listaMetas = metas.status === 'fulfilled' && Array.isArray(metas.value) ? metas.value : [];

      setDados({
        nome: nomeUsuario,
        periodoRotulo: nomeDoMes(),
        saldoAtual: Number(visao.summary?.currentBalance || 0),
        entradasMes: Number(visao.summary?.inflow || 0),
        saidasMes: Number(visao.summary?.outflow || 0),
        resultadoMes: Number(visao.summary?.periodNet || 0),
        variacaoSaidas: visao.summary?.comparison?.outflowDeltaPercent ?? null,
        rotuloComparacao: visao.summary?.comparison?.label ?? null,
        categorias: somarSaidasPorCategoria(listaTransacoes),
        proximasContas: (visao.upcomingEvents || [])
          .map((evento) => ({
            id: evento.id,
            titulo: evento.title,
            data: evento.date,
            valor: evento.amount,
            fluxo: evento.flow,
            status: evento.status,
            categoria: evento.category,
          }))
          .sort((a, b) => a.data.localeCompare(b.data)),
        metas: listaMetas.map(mapearMetaApi),
        ultimosLancamentos: (visao.recentTransactions || []).map((tx) => ({
          id: tx.id,
          descricao: tx.description,
          categoria: tx.category || 'Geral',
          data: tx.date,
          valor: Math.abs(Number(tx.amount || 0)),
          tipo: tx.type,
          carteira: '',
          formaPagamento: '',
          status: 'CONFIRMED',
        })),
        alertas: (visao.alerts || []).map((alerta) => ({
          id: alerta.id,
          tom: alerta.tone,
          titulo: alerta.title,
          mensagem: alerta.message,
        })),
      });
    };

    carregar()
      .catch((falha) => {
        if (ativo) setErro(falha instanceof Error ? falha.message : 'Não foi possível carregar o resumo do mês.');
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });

    return () => {
      ativo = false;
    };
  }, [nomeUsuario, obterCabecalhos, tentativa, workspaceAtivoId]);

  return (
    <PainelInicio
      base="/app"
      dados={dados}
      carregando={carregando}
      erro={erro}
      aoTentarDeNovo={() => setTentativa((atual) => atual + 1)}
    />
  );
}

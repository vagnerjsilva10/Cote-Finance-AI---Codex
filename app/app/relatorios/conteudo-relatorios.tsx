'use client';

import * as React from 'react';
import { TelaRelatorios, rotuloDoPeriodo } from '@/components/telas/relatorios/tela-relatorios';
import { exportarCsv, exportarPdf } from '@/components/telas/relatorios/exportar';
import type { PeriodoLancamentos } from '@/components/telas/lancamentos/tela-lancamentos';
import { formatarMoeda } from '@/components/telas/formatos';
import { useSessao } from '@/components/app/sessao/provedor-sessao';
import { mapearLancamentoApi } from '@/components/app/mapeadores';
import type { ReportsOverviewPayload } from '@/domain/reports/report-overview';
import { fetchReportsOverviewResource } from '@/app/app/modules/reports/data-client';
import { fetchResourceJson } from '@/app/app/modules/shared/resource-client';
import { applyPeriodSelectionToSearchParams } from '@/lib/date/period-resolver';

/* Relatórios do app: GET /api/reports/overview com o período escolhido (como o app antigo). O download busca os
   lançamentos do mesmo período em /api/transactions; a análise usa POST /api/ai/chat com o mesmo pedido do antigo.
   O nível (básico ou completo) vem dos limites do plano no resumo da conta. */

const FUSO = 'America/Sao_Paulo';

function selecao(periodo: PeriodoLancamentos) {
  return { period: periodo, startDate: null, endDate: null, timeZone: FUSO };
}

export function ConteudoRelatorios() {
  const { obterCabecalhos, workspaceAtivoId, shell, plano } = useSessao();
  const [periodo, setPeriodo] = React.useState<PeriodoLancamentos>('this_month');
  const [resumo, setResumo] = React.useState<ReportsOverviewPayload | null>(null);
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState<string | null>(null);
  const [versao, setVersao] = React.useState(0);

  React.useEffect(() => {
    if (!workspaceAtivoId) return;
    let ativo = true;
    setCarregando(true);
    setErro(null);
    fetchReportsOverviewResource({
      getAuthHeaders: obterCabecalhos,
      workspaceIdOverride: workspaceAtivoId,
      periodSelection: selecao(periodo),
    })
      .then((dados) => {
        if (ativo) setResumo(dados);
      })
      .catch((falha) => {
        if (ativo) setErro(falha instanceof Error ? falha.message : 'Não foi possível carregar o relatório.');
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [obterCabecalhos, periodo, versao, workspaceAtivoId]);

  const nivel = plano !== 'FREE' && shell?.limits?.reports !== 'basic' ? 'completo' : 'basico';

  const buscarLancamentos = async () => {
    const consulta = new URLSearchParams();
    applyPeriodSelectionToSearchParams(consulta, selecao(periodo));
    const lista = await fetchResourceJson<any[]>({
      path: `/api/transactions?${consulta.toString()}`,
      getAuthHeaders: obterCabecalhos,
      workspaceIdOverride: workspaceAtivoId,
    });
    return Array.isArray(lista) ? lista.map(mapearLancamentoApi) : [];
  };

  const aoGerarAnalise = async () => {
    const entradas = resumo?.summary.totalIncome ?? 0;
    const saidas = resumo?.summary.totalExpenses ?? 0;
    const maiores = (resumo?.categoryData ?? [])
      .slice(0, 3)
      .map((item) => `${item.name}: ${formatarMoeda(item.value)}`)
      .join(', ');
    const pedido = `Analise estes dados financeiros e gere 3 insights curtos e acionáveis:
Entradas: ${formatarMoeda(entradas)}
Saídas: ${formatarMoeda(saidas)}
Saldo: ${formatarMoeda(resumo?.summary.balance ?? entradas - saidas)}
Maiores gastos: ${maiores}
`;
    const resposta = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({ message: pedido, history: [], context: { activeTab: 'reports' } }),
    });
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      throw new Error(dados?.code === 'PLAN_LIMIT_REACHED' ? 'Você usou todas as análises de IA do mês no seu plano.' : typeof dados?.error === 'string' ? dados.error : 'Falha ao gerar a análise.');
    }
    return typeof dados?.text === 'string' ? dados.text : '';
  };

  return (
    <TelaRelatorios
      resumo={resumo}
      carregando={carregando || !workspaceAtivoId}
      erro={erro}
      aoTentarDeNovo={() => setVersao((atual) => atual + 1)}
      periodo={periodo}
      aoMudarPeriodo={setPeriodo}
      nivel={nivel}
      premium={plano === 'PREMIUM'}
      hrefAssinatura="/app/assinatura"
      hrefMetas="/app/metas"
      aoBaixarCsv={async () => exportarCsv(await buscarLancamentos())}
      aoBaixarPdf={async () =>
        exportarPdf(await buscarLancamentos(), {
          entradas: resumo?.summary.totalIncome ?? 0,
          saidas: resumo?.summary.totalExpenses ?? 0,
          resultado: resumo?.summary.balance ?? 0,
          periodo: rotuloDoPeriodo(periodo),
        })
      }
      aoGerarAnalise={aoGerarAnalise}
    />
  );
}

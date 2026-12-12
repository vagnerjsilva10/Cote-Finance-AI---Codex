'use client';

import * as React from 'react';
import {
  ErroAssistente,
  TelaAssistente,
  type PerguntaAssistente,
  type RespostaAssistente,
  type TurnoAssistente,
} from '@/components/telas/assistente/tela-assistente';
import { montarResumoFinanceiro, type DadosContextoAssistente } from '@/components/telas/assistente/contexto';
import { base64ParaBlob, blobParaBase64 } from '@/components/telas/assistente/audio';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { useSessao } from '@/components/app/sessao/provedor-sessao';
import {
  mapearContaFixaApi,
  mapearDividaApi,
  mapearInvestimentoApi,
  mapearLancamentoApi,
  mapearMetaApi,
} from '@/components/app/mapeadores';
import { fetchResourceJson } from '@/app/app/modules/shared/resource-client';
import { fetchGoalsContext } from '@/app/app/modules/goals/data-client';
import { fetchInvestmentsContext } from '@/app/app/modules/investments/data-client';
import { fetchDebtsContext, fetchRecurringDebtsContext } from '@/app/app/modules/debts/data-client';
import { applyPeriodSelectionToSearchParams } from '@/lib/date/period-resolver';

/* Assistente do app: cada pergunta vai para POST /api/ai/chat com o mesmo corpo do app antigo (message, audioInput,
   replyMode 'both', history e context com o resumo financeiro). O resumo sai das rotas de lançamentos do mês, metas,
   investimentos, dívidas e contas fixas, e o saldo vem das carteiras que a casca já carrega. */

const FUSO = 'America/Sao_Paulo';
/** Últimas mensagens da conversa enviadas junto com a pergunta. */
const LIMITE_HISTORICO = 20;

type DadosCarregados = Omit<DadosContextoAssistente, 'saldoAtual'>;

const VAZIO: DadosCarregados = { lancamentos: [], metas: [], investimentos: [], dividas: [], contasFixas: [] };

function historicoParaApi(historico: TurnoAssistente[]) {
  const recentes = historico.slice(-LIMITE_HISTORICO);
  // A conversa mandada para a IA começa sempre por uma pergunta.
  while (recentes.length && recentes[0].papel !== 'usuario') recentes.shift();
  return recentes.map((turno) => ({
    role: turno.papel === 'usuario' ? 'user' : 'model',
    parts: [{ text: turno.texto }],
  }));
}

export function ConteudoAssistente() {
  const { obterCabecalhos, workspaceAtivoId, shell, carregandoShell, plano, recarregarShell, nomeUsuario } = useSessao();
  const [dados, setDados] = React.useState<DadosCarregados>(VAZIO);
  const [carregando, setCarregando] = React.useState(true);
  const [falhou, setFalhou] = React.useState(false);
  const [versao, setVersao] = React.useState(0);
  const [usadasNaSessao, setUsadasNaSessao] = React.useState(0);

  React.useEffect(() => {
    if (!workspaceAtivoId) return;
    let ativo = true;
    const opcoes = { getAuthHeaders: obterCabecalhos, workspaceIdOverride: workspaceAtivoId };
    const consulta = new URLSearchParams();
    applyPeriodSelectionToSearchParams(consulta, { period: 'this_month', startDate: null, endDate: null, timeZone: FUSO });
    // Só a primeira carga trava a conversa; as seguintes trocam os dados quando chegam.
    setFalhou(false);
    Promise.allSettled([
      fetchResourceJson<any[]>({ path: `/api/transactions?${consulta.toString()}`, ...opcoes }),
      fetchGoalsContext(opcoes),
      fetchInvestmentsContext(opcoes),
      fetchDebtsContext(opcoes),
      fetchRecurringDebtsContext(opcoes),
    ]).then((resultados) => {
      if (!ativo) return;
      const lista = (indice: number) => {
        const resultado = resultados[indice];
        return resultado.status === 'fulfilled' && Array.isArray(resultado.value) ? (resultado.value as any[]) : [];
      };
      setDados({
        lancamentos: lista(0).map(mapearLancamentoApi),
        metas: lista(1).map(mapearMetaApi),
        investimentos: lista(2).map(mapearInvestimentoApi),
        dividas: lista(3).map(mapearDividaApi),
        contasFixas: lista(4).map(mapearContaFixaApi),
      });
      setFalhou(resultados.some((resultado) => resultado.status === 'rejected'));
      setCarregando(false);
    });
    return () => {
      ativo = false;
    };
  }, [obterCabecalhos, versao, workspaceAtivoId]);

  const saldoAtual = React.useMemo(
    () => (shell?.wallets || []).reduce((total, carteira) => total + Number(carteira.balance || 0), 0),
    [shell?.wallets]
  );
  const resumo = React.useMemo(() => montarResumoFinanceiro({ ...dados, saldoAtual }), [dados, saldoAtual]);

  // Quando a casca recarrega, o uso do mês já inclui as perguntas desta visita.
  const usoDoServidor = shell?.currentMonthAiUsage ?? 0;
  React.useEffect(() => {
    setUsadasNaSessao(0);
  }, [usoDoServidor]);

  const limiteIa = shell?.limits?.aiInteractionsPerMonth;
  const uso = plano === 'FREE' && typeof limiteIa === 'number' ? { usadas: usoDoServidor + usadasNaSessao, limite: limiteIa } : null;

  const aoPerguntar = async (pergunta: PerguntaAssistente, historico: TurnoAssistente[]): Promise<RespostaAssistente> => {
    const audioInput =
      pergunta.tipo === 'audio' ? { base64: await blobParaBase64(pergunta.audio), mimeType: pergunta.formato || 'audio/webm' } : undefined;

    const resposta = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({
        message: pergunta.tipo === 'texto' ? pergunta.texto : '',
        audioInput,
        replyMode: 'both',
        history: historicoParaApi(historico),
        context: {
          userName: nomeUsuario,
          activeTab: 'assistant',
          isWhatsAppConnected: String(shell?.workspace?.whatsapp_status || '').toUpperCase() === 'CONNECTED',
          financialSummary: resumo,
          replyMode: 'both',
        },
      }),
    });
    const corpo = await resposta.json().catch(() => ({}));

    if (!resposta.ok) {
      if (corpo?.code === 'PLAN_LIMIT_REACHED') {
        if (plano === 'FREE') {
          throw new ErroAssistente('Você já usou todos os usos da IA do plano Free neste mês. No Pro, o limite é bem maior.', true);
        }
        throw new ErroAssistente('Você chegou ao limite de usos da IA do seu plano neste mês. O contador recomeça no próximo mês.');
      }
      if (corpo?.code === 'FEATURE_DISABLED') {
        throw new ErroAssistente('A IA está desligada para esta conta no momento.');
      }
      throw new Error(typeof corpo?.error === 'string' && corpo.error ? corpo.error : `Falha ao responder (HTTP ${resposta.status}).`);
    }

    let audioUrl: string | null = null;
    if (corpo?.audio && typeof corpo.audio.base64 === 'string' && typeof corpo.audio.mimeType === 'string') {
      const blob = base64ParaBlob(corpo.audio.base64, corpo.audio.mimeType);
      if (blob && blob.size > 0) audioUrl = URL.createObjectURL(blob);
    }

    if (corpo?.source === 'financial_agent') {
      // O agente pode ter lançado um gasto ou criado uma meta: atualiza saldos e o resumo das próximas perguntas.
      if (!corpo?.blockedByPlan) {
        void recarregarShell();
        setVersao((atual) => atual + 1);
      }
    } else {
      setUsadasNaSessao((atual) => atual + 1);
    }

    return {
      texto: typeof corpo?.text === 'string' ? corpo.text : '',
      audioUrl,
      transcricao: pergunta.tipo === 'audio' && typeof corpo?.inputTranscript === 'string' ? corpo.inputTranscript : null,
    };
  };

  return (
    <TelaAssistente
      pronto={!carregando && (Boolean(shell) || !carregandoShell)}
      aoPerguntar={aoPerguntar}
      permiteAudio
      uso={uso}
      hrefAssinatura="/app/assinatura"
      aviso={
        falhou ? (
          <Aviso
            tom="atencao"
            titulo="Parte dos seus dados não carregou"
            acao={
              <Botao variante="branco" tamanho="sm" onClick={() => setVersao((atual) => atual + 1)}>
                Tentar de novo
              </Botao>
            }
          >
            O assistente responde com o que carregou, mas as respostas podem sair incompletas.
          </Aviso>
        ) : null
      }
    />
  );
}

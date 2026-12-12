'use client';

import * as React from 'react';
import { TelaAssistente } from '@/components/telas/assistente/tela-assistente';
import type { DadosContextoAssistente } from '@/components/telas/assistente/contexto';
import type { InvestimentoTela } from '@/components/telas/investimentos/regras';
import { filtrarPorPeriodo, saldosDasCarteiras } from '@/lib/demo/dados';
import { criarDividasDemo, type EstadoDividasDemo } from '@/lib/demo/dados-dividas';
import { criarInvestimentosDemo } from '@/lib/demo/dados-investimentos';
import { RESPOSTA_FORA_DA_DEMO, responderDemo } from '@/lib/demo/respostas-assistente';
import { useDemo, useFatiaDemo } from './provedor-demo';
import { AvisoDemo } from './aviso-demo';

/* Assistente do /demo: a mesma conversa do app, sem IA e sem rede. As perguntas sugeridas recebem respostas montadas
   com regras a partir dos dados de exemplo (lançamentos do mês, carteiras, metas, investimentos e dívidas). */

export function AssistenteDemo() {
  const { pronto, lancamentos, carteiras, metas } = useDemo();
  const [estadoDividas] = useFatiaDemo<EstadoDividasDemo>('dividas', criarDividasDemo);
  const [investimentos] = useFatiaDemo<InvestimentoTela[]>('investimentos', criarInvestimentosDemo);

  const dados = React.useMemo<DadosContextoAssistente>(
    () => ({
      saldoAtual: saldosDasCarteiras(carteiras, lancamentos).reduce((total, carteira) => total + carteira.saldo, 0),
      lancamentos: filtrarPorPeriodo(lancamentos, 'this_month'),
      metas,
      investimentos: investimentos ?? [],
      dividas: estadoDividas?.dividas ?? [],
      contasFixas: estadoDividas?.contasFixas ?? [],
    }),
    [carteiras, estadoDividas, investimentos, lancamentos, metas]
  );

  return (
    <TelaAssistente
      pronto={pronto && Boolean(estadoDividas) && Boolean(investimentos)}
      aoPerguntar={async (pergunta) => {
        // Pequena pausa para a resposta não aparecer junto com a pergunta.
        await new Promise((resolver) => setTimeout(resolver, 450));
        return { texto: pergunta.tipo === 'texto' ? responderDemo(pergunta.texto, dados) : RESPOSTA_FORA_DA_DEMO };
      }}
      permiteAudio={false}
      hrefAssinatura="/demo/assinatura"
      avisoTopo={<AvisoDemo />}
      nota="Na demonstração, as respostas são montadas com regras simples, sem IA, e só para as perguntas sugeridas. Na sua conta, quem responde é a IA, por texto ou áudio."
    />
  );
}

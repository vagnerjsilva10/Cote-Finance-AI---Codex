'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  TelaLancamentos,
  type PeriodoLancamentos,
} from '@/components/telas/lancamentos/tela-lancamentos';
import type { DadosFormLancamento, LeituraComprovante } from '@/components/telas/lancamentos/form-lancamento';
import type { LancamentoTela } from '@/components/telas/tipos';
import { chaveDia, paraData } from '@/components/telas/formatos';
import { useSessao } from '@/components/app/sessao/provedor-sessao';
import {
  fluxoParaBackend,
  formaParaBackend,
  mapearLancamentoApi,
  tipoParaBackend,
} from '@/components/app/mapeadores';
import { fetchResourceJson } from '@/app/app/modules/shared/resource-client';
import { applyPeriodSelectionToSearchParams } from '@/lib/date/period-resolver';

const FUSO = 'America/Sao_Paulo';

async function lerErro(resposta: Response, padrao: string) {
  const dados = await resposta.json().catch(() => ({}));
  if (typeof dados?.message === 'string' && dados.message) return dados.message;
  if (typeof dados?.error === 'string' && dados.error) return dados.error;
  return padrao;
}

/* Lançamentos do app: mesmas rotas e formatos do app antigo (GET/POST/PATCH/DELETE /api/transactions,
   POST /api/recurrence-rules para entrada recorrente, sugestão de categoria e leitura de comprovante). */
export function ConteudoLancamentos() {
  const { obterCabecalhos, workspaceAtivoId, shell, plano, recarregarShell } = useSessao();
  const router = useRouter();
  const parametros = useSearchParams();
  const [periodo, setPeriodo] = React.useState<PeriodoLancamentos>('this_month');
  const [lancamentos, setLancamentos] = React.useState<LancamentoTela[]>([]);
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState<string | null>(null);
  const [versao, setVersao] = React.useState(0);

  React.useEffect(() => {
    if (!workspaceAtivoId) return;
    let ativo = true;
    setCarregando(true);
    setErro(null);
    const consulta = new URLSearchParams();
    applyPeriodSelectionToSearchParams(consulta, { period: periodo, startDate: null, endDate: null, timeZone: FUSO });
    fetchResourceJson<any[]>({
      path: `/api/transactions?${consulta.toString()}`,
      getAuthHeaders: obterCabecalhos,
      workspaceIdOverride: workspaceAtivoId,
    })
      .then((lista) => {
        if (ativo) setLancamentos(Array.isArray(lista) ? lista.map(mapearLancamentoApi) : []);
      })
      .catch((falha) => {
        if (ativo) setErro(falha instanceof Error ? falha.message : 'Não foi possível carregar os lançamentos.');
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [obterCabecalhos, periodo, versao, workspaceAtivoId]);

  const carteiras = React.useMemo(() => (shell?.wallets || []).map((carteira) => carteira.name), [shell?.wallets]);
  const limiteMensal = shell?.limits?.transactionsPerMonth;
  const usadosNoMes = shell?.currentMonthTransactionCount ?? 0;
  const limiteAtingido = plano === 'FREE' && typeof limiteMensal === 'number' && usadosNoMes >= limiteMensal;

  const aoSalvar = React.useCallback(
    async (dados: DadosFormLancamento, id?: string) => {
      if (dados.recorrente && !id) {
        const resposta = await fetch('/api/recurrence-rules', {
          method: 'POST',
          headers: await obterCabecalhos(true),
          body: JSON.stringify({
            kind: 'INCOME',
            title: dados.descricao,
            description: null,
            amount: dados.valor,
            wallet: dados.carteira,
            category: dados.categoria,
            paymentMethod: formaParaBackend(dados.formaPagamento),
            frequency: dados.frequencia,
            interval: 1,
            startDate: dados.data,
            endDate: dados.fimRecorrencia.trim() ? dados.fimRecorrencia : null,
            status: 'ACTIVE',
          }),
        });
        if (!resposta.ok) throw new Error(await lerErro(resposta, 'Falha ao salvar entrada recorrente.'));
      } else {
        const resposta = await fetch('/api/transactions', {
          method: id ? 'PATCH' : 'POST',
          headers: await obterCabecalhos(true),
          body: JSON.stringify({
            ...(id ? { id } : {}),
            description: dados.descricao,
            amount: dados.valor,
            flowType: fluxoParaBackend(dados.tipo),
            type: tipoParaBackend(dados.tipo),
            category: dados.categoria,
            paymentMethod: formaParaBackend(dados.formaPagamento),
            wallet: dados.carteira,
            destinationWallet: dados.tipo === 'transfer' ? dados.carteiraDestino : null,
            receiptUrl: dados.comprovanteUrl || null,
            date: dados.data,
          }),
        });
        if (!resposta.ok) throw new Error(await lerErro(resposta, 'Falha ao salvar o lançamento.'));
      }
      setVersao((atual) => atual + 1);
      void recarregarShell();
    },
    [obterCabecalhos, recarregarShell]
  );

  const aoExcluir = React.useCallback(
    async (id: string) => {
      const resposta = await fetch('/api/transactions', {
        method: 'DELETE',
        headers: await obterCabecalhos(true),
        body: JSON.stringify({ id }),
      });
      if (!resposta.ok) throw new Error(await lerErro(resposta, 'Falha ao excluir o lançamento.'));
      setLancamentos((atual) => atual.filter((item) => item.id !== id));
      setVersao((atual) => atual + 1);
      void recarregarShell();
    },
    [obterCabecalhos, recarregarShell]
  );

  const aoSugerirCategoria = React.useCallback(
    async (descricao: string) => {
      const resposta = await fetch(`/api/transactions/suggest-category?description=${encodeURIComponent(descricao.trim())}`, {
        headers: await obterCabecalhos(),
      });
      const dados = await resposta.json().catch(() => ({}));
      return resposta.ok && typeof dados?.suggestion?.category === 'string' ? (dados.suggestion.category as string) : null;
    },
    [obterCabecalhos]
  );

  const aoLerComprovante = React.useCallback(
    async (arquivo: File): Promise<LeituraComprovante> => {
      const formulario = new FormData();
      formulario.append('file', arquivo);
      const resposta = await fetch('/api/transactions/ocr', {
        method: 'POST',
        headers: await obterCabecalhos(),
        body: formulario,
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) throw new Error(typeof dados?.error === 'string' ? dados.error : 'Não foi possível ler o comprovante.');
      const dataLida = typeof dados?.detected?.date === 'string' ? paraData(dados.detected.date) : null;
      return {
        amount: typeof dados?.detected?.amount === 'number' ? dados.detected.amount : null,
        date: dataLida ? chaveDia(dataLida) : null,
        description: typeof dados?.detected?.description === 'string' ? dados.detected.description : null,
        receiptUrl: typeof dados?.receiptUrl === 'string' ? dados.receiptUrl : null,
      };
    },
    [obterCabecalhos]
  );

  const aoConsumirAbrirNovo = React.useCallback(() => router.replace('/app/lancamentos', { scroll: false }), [router]);

  return (
    <TelaLancamentos
      lancamentos={lancamentos}
      carregando={carregando || !workspaceAtivoId}
      erro={erro}
      aoTentarDeNovo={() => setVersao((atual) => atual + 1)}
      periodo={periodo}
      aoMudarPeriodo={setPeriodo}
      carteiras={carteiras}
      abrirNovo={parametros.get('novo') === '1'}
      aoConsumirAbrirNovo={aoConsumirAbrirNovo}
      limiteAtingido={limiteAtingido}
      textoLimite={
        typeof limiteMensal === 'number'
          ? `O plano Free tem ${limiteMensal} lançamentos por mês. No Pro eles são ilimitados.`
          : undefined
      }
      hrefAssinatura="/app/assinatura"
      aoSalvar={aoSalvar}
      aoExcluir={aoExcluir}
      aoSugerirCategoria={aoSugerirCategoria}
      aoLerComprovante={aoLerComprovante}
    />
  );
}

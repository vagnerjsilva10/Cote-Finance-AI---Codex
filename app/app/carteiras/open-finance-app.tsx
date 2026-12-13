'use client';

import * as React from 'react';
import {
  CartaoOpenFinance,
  type AvisoOpenFinance,
  type ConexaoBancoTela,
  type EstadoOpenFinance,
} from '@/components/telas/carteiras/conectar-banco';
import { useSessao } from '@/components/app/sessao/provedor-sessao';

/* Open Finance do app. GET /api/open-finance diz se está disponível (credenciais da Pluggy no servidor), se o plano
   libera e quais bancos estão conectados. Conectar: o servidor gera um connect token, o widget da Pluggy abre por cima
   da tela (carregado só no clique) e, no sucesso, o itemId vai para POST /api/open-finance/conexoes. Enquanto algum
   banco estiver atualizando, a tela pergunta de novo a cada 5 s e recarrega as carteiras quando os lançamentos chegam. */

type RespostaEstado = EstadoOpenFinance & { sandbox?: boolean };

async function lerErro(resposta: Response, padrao: string) {
  const dados = await resposta.json().catch(() => ({}));
  return typeof dados?.error === 'string' && dados.error ? dados.error : padrao;
}

const INTERVALO_MS = 5000;
const MAXIMO_VOLTAS = 36; // 3 minutos

function precisaAcompanhar(conexoes: ConexaoBancoTela[]) {
  return conexoes.some((c) => c.sincronizando || c.status === 'UPDATING' || (c.status === 'UPDATED' && !c.ultimaSincronizacao));
}

export function OpenFinanceApp({ aoMudarCarteiras }: { aoMudarCarteiras: () => Promise<void> | void }) {
  const { obterCabecalhos, workspaceAtivoId } = useSessao();
  const [estado, setEstado] = React.useState<RespostaEstado | null>(null);
  const [aviso, setAviso] = React.useState<AvisoOpenFinance | null>(null);
  const [voltas, setVoltas] = React.useState(0);
  const aoMudarRef = React.useRef(aoMudarCarteiras);
  aoMudarRef.current = aoMudarCarteiras;
  const ultimaLeituraRef = React.useRef<string>('');

  const carregar = React.useCallback(async () => {
    const resposta = await fetch('/api/open-finance', { headers: await obterCabecalhos(false), cache: 'no-store' });
    if (!resposta.ok) return null;
    const dados = (await resposta.json()) as RespostaEstado;
    setEstado(dados);
    // Recarrega as carteiras quando alguma conexão terminou uma leitura nova.
    const assinatura = dados.conexoes.map((c) => `${c.id}:${c.ultimaSincronizacao ?? ''}`).join('|');
    if (ultimaLeituraRef.current && assinatura !== ultimaLeituraRef.current) void aoMudarRef.current();
    ultimaLeituraRef.current = assinatura;
    return dados;
  }, [obterCabecalhos]);

  React.useEffect(() => {
    if (!workspaceAtivoId) return;
    ultimaLeituraRef.current = '';
    void carregar().catch(() => null);
  }, [carregar, workspaceAtivoId]);

  // Acompanha enquanto algum banco está atualizando (no máximo 3 minutos por rodada).
  const acompanhar = Boolean(estado && precisaAcompanhar(estado.conexoes)) && voltas < MAXIMO_VOLTAS;
  React.useEffect(() => {
    if (!acompanhar) return;
    const temporizador = window.setTimeout(() => {
      setVoltas((atual) => atual + 1);
      void carregar().catch(() => null);
    }, INTERVALO_MS);
    return () => window.clearTimeout(temporizador);
  }, [acompanhar, carregar, voltas]);

  React.useEffect(() => {
    if (!aviso || aviso.tom === 'erro') return;
    const temporizador = window.setTimeout(() => setAviso(null), 8000);
    return () => window.clearTimeout(temporizador);
  }, [aviso]);

  const aoConectar = async (conexaoId?: string) => {
    setAviso(null);
    const resposta = await fetch('/api/open-finance/connect-token', {
      method: 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify(conexaoId ? { conexaoId } : {}),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, 'Não foi possível abrir a conexão com o banco agora.'));
    const { accessToken, itemId, sandbox } = (await resposta.json()) as { accessToken: string; itemId?: string | null; sandbox?: boolean };

    const { PluggyConnect } = await import('pluggy-connect-sdk');
    const widget = new PluggyConnect({
      connectToken: accessToken,
      includeSandbox: Boolean(sandbox),
      updateItem: itemId || undefined,
      language: 'pt',
      theme: 'light',
      countries: ['BR'],
      onSuccess: async ({ item }) => {
        try {
          const salvar = await fetch('/api/open-finance/conexoes', {
            method: 'POST',
            headers: await obterCabecalhos(true),
            body: JSON.stringify({ itemId: item.id }),
          });
          if (!salvar.ok) throw new Error(await lerErro(salvar, 'O banco conectou, mas não foi possível salvar a conexão.'));
          setVoltas(0);
          setAviso({
            tom: 'sucesso',
            texto: conexaoId
              ? 'Banco reconectado. Os lançamentos novos chegam em instantes.'
              : 'Banco conectado. Estamos trazendo os últimos 90 dias: as carteiras aparecem aqui em alguns minutos.',
          });
          await carregar();
        } catch (falha) {
          setAviso({ tom: 'erro', texto: falha instanceof Error ? falha.message : 'Não foi possível salvar a conexão.' });
        }
      },
      onError: ({ message }) => {
        setAviso({ tom: 'erro', texto: message ? `O banco não conectou: ${message}` : 'O banco não conectou. Tente de novo.' });
      },
    });
    await widget.init();
  };

  const aoSincronizar = async (conexaoId: string) => {
    const resposta = await fetch(`/api/open-finance/conexoes/${encodeURIComponent(conexaoId)}/sincronizar`, {
      method: 'POST',
      headers: await obterCabecalhos(true),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, 'Não foi possível sincronizar agora.'));
    const dados = (await resposta.json()) as { resultado?: { importados?: number; erro?: string }; conexoes: ConexaoBancoTela[] };
    setEstado((atual) => (atual ? { ...atual, conexoes: dados.conexoes } : atual));
    setVoltas(0);
    const importados = Number(dados.resultado?.importados || 0);
    if (dados.resultado?.erro) setAviso({ tom: 'erro', texto: 'O banco não respondeu agora. Tente de novo em alguns minutos.' });
    else setAviso({ tom: 'info', texto: importados > 0 ? `${importados} lançamentos novos importados.` : 'Tudo em dia. Pedimos ao banco os dados mais recentes.' });
    await aoMudarRef.current();
  };

  const aoDesconectar = async (conexaoId: string) => {
    const resposta = await fetch(`/api/open-finance/conexoes/${encodeURIComponent(conexaoId)}`, {
      method: 'DELETE',
      headers: await obterCabecalhos(false),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, 'Não foi possível desconectar agora.'));
    const dados = (await resposta.json()) as { conexoes: ConexaoBancoTela[] };
    setEstado((atual) => (atual ? { ...atual, conexoes: dados.conexoes } : atual));
    setAviso({ tom: 'info', texto: 'Banco desconectado. Os lançamentos que já vieram continuam no app.' });
  };

  return (
    <CartaoOpenFinance
      estado={estado}
      hrefAssinatura="/app/assinatura"
      aoConectar={aoConectar}
      aoSincronizar={aoSincronizar}
      aoDesconectar={aoDesconectar}
      aviso={aviso}
    />
  );
}

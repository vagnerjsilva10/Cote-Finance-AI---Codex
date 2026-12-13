'use client';

import * as React from 'react';
import { TelaMetas } from '@/components/telas/metas/tela-metas';
import { useParametroInicial } from '@/lib/use-parametro-inicial';
import type { DadosFormMeta } from '@/components/telas/metas/form-meta';
import type { MetaTela } from '@/components/telas/tipos';
import { useSessao } from '@/components/app/sessao/provedor-sessao';
import { mapearMetaApi } from '@/components/app/mapeadores';
import { fetchGoalsContext } from '@/app/app/modules/goals/data-client';

/* Metas do app: GET/POST/PATCH/DELETE /api/goals com os mesmos campos do app antigo (title, target, accumulated,
   deadline). */

async function lerErro(resposta: Response, padrao: string) {
  const dados = await resposta.json().catch(() => ({}));
  if (typeof dados?.error === 'string' && dados.error) return dados.error;
  if (typeof dados?.message === 'string' && dados.message) return dados.message;
  return padrao;
}

export function ConteudoMetas() {
  const { obterCabecalhos, workspaceAtivoId } = useSessao();
  const [metas, setMetas] = React.useState<MetaTela[]>([]);
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState<string | null>(null);
  const [versao, setVersao] = React.useState(0);

  const carregar = React.useCallback(async () => {
    const lista = await fetchGoalsContext({ getAuthHeaders: obterCabecalhos, workspaceIdOverride: workspaceAtivoId });
    setMetas(Array.isArray(lista) ? lista.map(mapearMetaApi) : []);
  }, [obterCabecalhos, workspaceAtivoId]);

  React.useEffect(() => {
    if (!workspaceAtivoId) return;
    let ativo = true;
    setCarregando(true);
    setErro(null);
    carregar()
      .catch((falha) => {
        if (ativo) setErro(falha instanceof Error ? falha.message : 'Não foi possível carregar as metas.');
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [carregar, versao, workspaceAtivoId]);

  const aoSalvar = async (dados: DadosFormMeta, editando: MetaTela | null) => {
    const resposta = await fetch('/api/goals', {
      method: editando ? 'PATCH' : 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({
        ...(editando ? { id: editando.id } : {}),
        title: dados.nome,
        target: dados.alvo,
        accumulated: dados.atual,
        deadline: dados.prazo || null,
      }),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, 'Falha ao salvar a meta.'));
    await carregar();
  };

  const aoExcluir = async (meta: MetaTela) => {
    const resposta = await fetch('/api/goals', {
      method: 'DELETE',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({ id: meta.id }),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, 'Falha ao excluir a meta.'));
    await carregar();
  };

  const parametroNova = useParametroInicial('nova');

  return (
    <TelaMetas
      metas={metas}
      carregando={carregando || !workspaceAtivoId}
      erro={erro}
      aoTentarDeNovo={() => setVersao((atual) => atual + 1)}
      aoSalvar={aoSalvar}
      aoExcluir={aoExcluir}
      abrirNova={parametroNova === '1'}
    />
  );
}

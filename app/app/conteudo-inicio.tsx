'use client';

import * as React from 'react';
import { PainelInicio } from '@/components/telas/inicio/painel-inicio';
import type { InicioPayload } from '@/lib/inicio-tipos';
import { useSessao } from '@/components/app/sessao/provedor-sessao';
import { fetchResourceJson, lerRecursoGuardado } from '@/app/app/modules/shared/resource-client';

/* Dados do Início: uma chamada só a /api/inicio, que calcula tudo no servidor com os dados reais do workspace.
   Ao voltar para a tela, os últimos números aparecem na hora e são trocados pelos novos quando a busca termina. */
const CAMINHO = '/api/inicio';

export function ConteudoInicio() {
  const { obterCabecalhos, workspaceAtivoId, nomeUsuario } = useSessao();
  const [dados, setDados] = React.useState<InicioPayload | null>(() => lerRecursoGuardado<InicioPayload>(CAMINHO, workspaceAtivoId));
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState<string | null>(null);
  const [tentativa, setTentativa] = React.useState(0);
  const workspaceDosDadosRef = React.useRef<string | null>(workspaceAtivoId ?? null);

  React.useEffect(() => {
    if (!workspaceAtivoId) return;
    let ativo = true;
    // Trocou de conta: mostra os números guardados dela, ou o esqueleto; nunca os da conta anterior.
    if (workspaceDosDadosRef.current !== workspaceAtivoId) {
      setDados(lerRecursoGuardado<InicioPayload>(CAMINHO, workspaceAtivoId));
      workspaceDosDadosRef.current = workspaceAtivoId;
    }
    setCarregando(true);
    setErro(null);
    fetchResourceJson<InicioPayload>({ path: CAMINHO, getAuthHeaders: obterCabecalhos, workspaceIdOverride: workspaceAtivoId })
      .then((resposta) => {
        if (ativo) setDados(resposta);
      })
      .catch((falha) => {
        if (ativo) setErro(falha instanceof Error ? falha.message : 'Não foi possível carregar o resumo do mês.');
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [obterCabecalhos, tentativa, workspaceAtivoId]);

  return (
    <PainelInicio
      base="/app"
      nome={nomeUsuario}
      dados={dados}
      carregando={carregando}
      erro={erro}
      aoTentarDeNovo={() => setTentativa((atual) => atual + 1)}
    />
  );
}

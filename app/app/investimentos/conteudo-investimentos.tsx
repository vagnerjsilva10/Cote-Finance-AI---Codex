'use client';

import * as React from 'react';
import { TelaInvestimentos } from '@/components/telas/investimentos/tela-investimentos';
import type { DadosFormInvestimento, InvestimentoTela } from '@/components/telas/investimentos/regras';
import { useSessao } from '@/components/app/sessao/provedor-sessao';
import { mapearInvestimentoApi } from '@/components/app/mapeadores';
import { fetchInvestmentsContext } from '@/app/app/modules/investments/data-client';

/* Investimentos do app: GET/POST/PATCH/DELETE /api/investments com os mesmos campos do app antigo (name, type,
   walletId, invested, current, expectedReturnAnnual). A carteira vem da lista que a casca já carrega. */

async function lerErro(resposta: Response, padrao: string) {
  const dados = await resposta.json().catch(() => ({}));
  if (typeof dados?.error === 'string' && dados.error) return dados.error;
  if (typeof dados?.message === 'string' && dados.message) return dados.message;
  return padrao;
}

export function ConteudoInvestimentos() {
  const { obterCabecalhos, workspaceAtivoId, shell, carregandoShell } = useSessao();
  const [investimentos, setInvestimentos] = React.useState<InvestimentoTela[]>([]);
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState<string | null>(null);
  const [versao, setVersao] = React.useState(0);

  const carregar = React.useCallback(async () => {
    const lista = await fetchInvestmentsContext({ getAuthHeaders: obterCabecalhos, workspaceIdOverride: workspaceAtivoId });
    setInvestimentos(Array.isArray(lista) ? lista.map(mapearInvestimentoApi) : []);
  }, [obterCabecalhos, workspaceAtivoId]);

  React.useEffect(() => {
    if (!workspaceAtivoId) return;
    let ativo = true;
    setCarregando(true);
    setErro(null);
    carregar()
      .catch((falha) => {
        if (ativo) setErro(falha instanceof Error ? falha.message : 'Não foi possível carregar os investimentos.');
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [carregar, versao, workspaceAtivoId]);

  const carteiras = React.useMemo(
    () => (shell?.wallets || []).map((carteira) => ({ id: carteira.id, nome: carteira.name })),
    [shell?.wallets]
  );

  const aoSalvar = async (dados: DadosFormInvestimento, editando: InvestimentoTela | null) => {
    const resposta = await fetch('/api/investments', {
      method: editando ? 'PATCH' : 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({
        ...(editando ? { id: editando.id } : {}),
        name: dados.nome,
        type: dados.tipo,
        ...(dados.carteiraId ? { walletId: dados.carteiraId } : {}),
        invested: dados.investido,
        current: dados.atual,
        expectedReturnAnnual: dados.rendimentoAnual,
      }),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, 'Falha ao salvar investimento.'));
    await carregar();
  };

  const aoExcluir = async (investimento: InvestimentoTela) => {
    const resposta = await fetch('/api/investments', {
      method: 'DELETE',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({ id: investimento.id }),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, 'Falha ao excluir investimento.'));
    await carregar();
  };

  return (
    <TelaInvestimentos
      investimentos={investimentos}
      carteiras={carteiras}
      carregando={carregando || !workspaceAtivoId || (!shell && carregandoShell)}
      erro={erro}
      aoTentarDeNovo={() => setVersao((atual) => atual + 1)}
      hrefCarteiras="/app/carteiras"
      aoSalvar={aoSalvar}
      aoExcluir={aoExcluir}
    />
  );
}

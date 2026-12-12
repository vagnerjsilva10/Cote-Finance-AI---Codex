'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { TelaConfiguracoes } from '@/components/telas/configuracoes/tela-configuracoes';
import type {
  ContaFinanceiraConfig,
  EventoConfig,
  PerfilConfig,
  PreferenciasConfig,
} from '@/components/telas/configuracoes/regras';
import { useSessao } from '@/components/app/sessao/provedor-sessao';
import { supabase } from '@/lib/supabase';

/* Configurações do app, com as mesmas chamadas do app antigo:
   - perfil: supabase.auth.updateUser (nome e foto em user_metadata; e-mail novo pede confirmação);
   - criar conta financeira: POST /api/workspaces { name };
   - excluir a conta aberta: DELETE /api/workspaces { workspaceId, confirmationName };
   - preferências: POST /api/onboarding, a mesma rota do onboarding (nome da conta, objetivo, faixa de lançamentos e
     sugestões da IA), mandando o plano atual para não abrir o checkout. */

async function lerErro(resposta: Response, padrao: string) {
  const dados = await resposta.json().catch(() => ({}));
  if (typeof dados?.error === 'string' && dados.error) return dados.error;
  if (typeof dados?.message === 'string' && dados.message) return dados.message;
  return padrao;
}

export function ConteudoConfiguracoes() {
  const {
    usuario,
    emailUsuario,
    avatarUsuario,
    definirUsuario,
    workspaces,
    workspaceAtivoId,
    trocarWorkspace,
    plano,
    shell,
    obterCabecalhos,
    recarregarShell,
    sair,
  } = useSessao();
  const router = useRouter();
  const pathname = usePathname();
  const parametros = useSearchParams();

  // Nome gravado no perfil (sem cair no começo do e-mail, que é só o que a casca mostra quando não há nome).
  const nomeGravado = String(usuario?.user_metadata?.full_name || usuario?.user_metadata?.name || '').trim();
  const perfil = React.useMemo<PerfilConfig>(
    () => ({ nome: nomeGravado, email: emailUsuario || '', avatarUrl: avatarUsuario }),
    [avatarUsuario, emailUsuario, nomeGravado]
  );

  const contas = React.useMemo<ContaFinanceiraConfig[]>(
    () => workspaces.map((conta) => ({ id: conta.id, nome: conta.name, papel: String(conta.role || '') })),
    [workspaces]
  );

  const nomeContaAtiva = contas.find((conta) => conta.id === workspaceAtivoId)?.nome || shell?.workspace?.name || '';
  const onboarding = shell?.onboarding;
  const preferencias = React.useMemo<PreferenciasConfig | null>(
    () =>
      shell
        ? {
            nomeConta: nomeContaAtiva,
            objetivo: onboarding?.objective || '',
            volume: onboarding?.financialProfile || '',
            sugestoesIa: onboarding?.aiSuggestionsEnabled ?? true,
          }
        : null,
    [nomeContaAtiva, onboarding?.aiSuggestionsEnabled, onboarding?.financialProfile, onboarding?.objective, shell]
  );

  const eventos = React.useMemo<EventoConfig[]>(
    () =>
      (shell?.recentEvents || []).map((evento) => ({
        id: evento.id,
        tipo: evento.type,
        criadoEm: evento.created_at,
        autor: !evento.user_id ? 'sistema' : evento.user_id === usuario?.id ? 'voce' : 'outro',
      })),
    [shell?.recentEvents, usuario?.id]
  );

  const limiteLancamentos = shell?.limits?.transactionsPerMonth;
  const limiteIa = shell?.limits?.aiInteractionsPerMonth;
  const uso =
    plano === 'FREE' && shell
      ? {
          lancamentos:
            typeof limiteLancamentos === 'number' ? { usados: shell.currentMonthTransactionCount ?? 0, limite: limiteLancamentos } : null,
          ia: typeof limiteIa === 'number' ? { usados: shell.currentMonthAiUsage ?? 0, limite: limiteIa } : null,
        }
      : null;

  const aoConsumirNovaConta = React.useCallback(() => {
    router.replace(pathname || '/app/configuracoes', { scroll: false });
  }, [pathname, router]);

  const aoSalvarPerfil = async (dados: PerfilConfig) => {
    const atualizacao: { email?: string; data: { full_name: string | null; avatar_url: string | null } } = {
      data: { full_name: dados.nome.trim() || null, avatar_url: dados.avatarUrl || null },
    };
    const email = dados.email.trim();
    if (email && email !== emailUsuario) atualizacao.email = email;
    const { data, error } = await supabase.auth.updateUser(atualizacao);
    if (error) throw new Error(error.message || 'Não foi possível salvar o perfil.');
    if (data?.user) definirUsuario(data.user);
    return atualizacao.email
      ? `Enviamos um link de confirmação para ${email}. O e-mail de acesso muda depois que você abrir o link.`
      : null;
  };

  const aoSalvarPreferencias = async (dados: PreferenciasConfig) => {
    const resposta = await fetch('/api/onboarding', {
      method: 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({
        workspaceName: dados.nomeConta,
        objective: dados.objetivo || null,
        financialProfile: dados.volume || null,
        desiredPlan: plano,
        aiSuggestionsEnabled: dados.sugestoesIa,
      }),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, `Falha ao salvar as preferências (HTTP ${resposta.status}).`));
    await recarregarShell();
  };

  const aoCriarConta = async (nome: string) => {
    const resposta = await fetch('/api/workspaces', {
      method: 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({ name: nome }),
    });
    const corpo = await resposta.clone().json().catch(() => ({}));
    if (!resposta.ok || !corpo?.workspace?.id) {
      throw new Error(await lerErro(resposta, `Falha ao criar a conta (HTTP ${resposta.status}).`));
    }
    // Abre a conta nova; a casca recarrega a lista e mostra as boas-vindas dela.
    trocarWorkspace(corpo.workspace.id);
  };

  const aoExcluirConta = async (conta: ContaFinanceiraConfig, confirmacao: string) => {
    const resposta = await fetch('/api/workspaces', {
      method: 'DELETE',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({ workspaceId: conta.id, confirmationName: confirmacao }),
    });
    const corpo = await resposta.clone().json().catch(() => ({}));
    if (!resposta.ok) throw new Error(await lerErro(resposta, `Falha ao excluir a conta (HTTP ${resposta.status}).`));
    const proxima =
      typeof corpo?.nextWorkspaceId === 'string' && corpo.nextWorkspaceId
        ? corpo.nextWorkspaceId
        : contas.find((item) => item.id !== conta.id)?.id || null;
    if (proxima) trocarWorkspace(proxima);
    router.push('/app');
  };

  return (
    <TelaConfiguracoes
      carregando={!shell}
      perfil={perfil}
      plano={plano}
      uso={uso}
      hrefAssinatura="/app/assinatura"
      hrefLancamentos="/app/lancamentos"
      contas={contas}
      contaAtivaId={workspaceAtivoId}
      preferencias={preferencias}
      eventos={eventos}
      abrirNovaConta={parametros.get('novaConta') === '1'}
      aoConsumirNovaConta={aoConsumirNovaConta}
      aoSalvarPerfil={aoSalvarPerfil}
      aoSalvarPreferencias={aoSalvarPreferencias}
      aoCriarConta={aoCriarConta}
      aoTrocarConta={trocarWorkspace}
      aoExcluirConta={aoExcluirConta}
      aoSair={() => void sair()}
    />
  );
}

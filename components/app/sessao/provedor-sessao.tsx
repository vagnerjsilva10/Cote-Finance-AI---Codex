'use client';

/* Sessão e conta financeira (workspace) compartilhadas por todas as telas de /app. A lógica é a mesma que ficava no
   topo do App antigo: sessão do Supabase guardada no navegador, POST /api/setup-user, GET /api/workspace-shell e o
   workspace ativo lembrado no localStorage com a mesma chave (cote-active-workspace:v1:<usuário>). */

import * as React from 'react';
import { supabase } from '@/lib/supabase';
import { fetchWorkspaceShellResource } from '@/app/app/modules/workspace-shell/data-client';
import { ResourceClientError, type AuthHeadersResolver } from '@/app/app/modules/shared/resource-client';
import type { WorkspaceShellPayload } from '@/lib/workspace/shell';
import { getCheckoutPath, parseCheckoutPlanLabel } from '@/lib/billing/plans';

export type PlanoApp = 'FREE' | 'PRO' | 'PREMIUM';

export type WorkspaceResumo = { id: string; name: string; role?: string };

export type OnboardingEstado = {
  completed?: boolean;
  dismissed?: boolean;
  shouldShow?: boolean;
  objective?: string | null;
  financialProfile?: string | null;
  aiSuggestionsEnabled?: boolean;
};

export type SessaoApp = {
  carregandoAuth: boolean;
  usuario: any | null;
  nomeUsuario: string;
  emailUsuario: string | null;
  avatarUsuario: string | null;
  definirUsuario: (usuario: any) => void;
  workspaces: WorkspaceResumo[];
  workspaceAtivoId: string | null;
  trocarWorkspace: (id: string) => void;
  plano: PlanoApp;
  shell: WorkspaceShellPayload | null;
  carregandoShell: boolean;
  erroShell: string | null;
  onboardingPendente: boolean;
  fecharOnboarding: () => void;
  obterCabecalhos: AuthHeadersResolver;
  recarregarShell: () => Promise<void>;
  sair: () => Promise<void>;
  /** Vai para o checkout (mesma rota do app antigo). Aceita os rótulos "Pro Mensal", "Premium Anual" etc. */
  irParaCheckout: (rotulo?: string) => void;
};

const SessaoContexto = React.createContext<SessaoApp | null>(null);

export function useSessao() {
  const sessao = React.useContext(SessaoContexto);
  if (!sessao) throw new Error('useSessao precisa estar dentro de <ProvedorSessao>.');
  return sessao;
}

function chavePreferencia(usuarioId: string) {
  return `cote-active-workspace:v1:${usuarioId}`;
}

function lerPreferencia(usuarioId: string) {
  try {
    return window.localStorage.getItem(chavePreferencia(usuarioId));
  } catch {
    return null;
  }
}

function gravarPreferencia(usuarioId: string, workspaceId: string) {
  try {
    window.localStorage.setItem(chavePreferencia(usuarioId), workspaceId);
  } catch {
    // Sem localStorage: segue sem lembrar.
  }
}

function normalizarPlano(valor: unknown): PlanoApp {
  const plano = String(valor || '').toUpperCase();
  return plano === 'PRO' || plano === 'PREMIUM' ? plano : 'FREE';
}

function deveMostrarOnboarding(valor: unknown) {
  if (!valor || typeof valor !== 'object') return false;
  const onboarding = valor as OnboardingEstado;
  if (typeof onboarding.shouldShow === 'boolean') return onboarding.shouldShow;
  return !onboarding.completed && !onboarding.dismissed;
}

export function nomeDoUsuario(usuario: any) {
  const meta = usuario?.user_metadata || {};
  const nome =
    String(meta.full_name || meta.name || '').trim() ||
    `${String(meta.first_name || '').trim()} ${String(meta.last_name || '').trim()}`.trim();
  if (nome) return nome;
  const email = String(usuario?.email || '');
  return email ? email.split('@')[0] : 'Você';
}

function avatarDoUsuario(usuario: any) {
  const meta = usuario?.user_metadata || {};
  const url = String(meta.avatar_url || meta.picture || '').trim();
  if (!url) return null;
  if (/^data:image\//.test(url) || /^https?:\/\//.test(url)) return url;
  return null;
}

function mapearWorkspaces(lista: unknown): WorkspaceResumo[] {
  if (!Array.isArray(lista)) return [];
  return lista
    .filter((item) => item && typeof item === 'object' && typeof (item as any).id === 'string')
    .map((item: any) => ({ id: item.id, name: String(item.name || 'Conta'), role: item.role }));
}

export function ProvedorSessao({ children }: { children: React.ReactNode }) {
  const [usuario, setUsuario] = React.useState<any | null>(null);
  const [carregandoAuth, setCarregandoAuth] = React.useState(true);
  const [workspaces, setWorkspaces] = React.useState<WorkspaceResumo[]>([]);
  const [workspaceAtivoId, setWorkspaceAtivoId] = React.useState<string | null>(null);
  const [configuracaoConcluida, setConfiguracaoConcluida] = React.useState(false);
  const [shell, setShell] = React.useState<WorkspaceShellPayload | null>(null);
  const [carregandoShell, setCarregandoShell] = React.useState(false);
  const [erroShell, setErroShell] = React.useState<string | null>(null);
  const [onboardingPendente, setOnboardingPendente] = React.useState(false);

  const usuarioId: string | null = usuario?.id ?? null;
  const workspaceAtivoRef = React.useRef<string | null>(null);
  workspaceAtivoRef.current = workspaceAtivoId;

  const tokenConfiguradoRef = React.useRef<string | null>(null);
  const configuracaoEmAndamentoRef = React.useRef<{ token: string | null; promessa: Promise<void> | null }>({
    token: null,
    promessa: null,
  });

  const configurarUsuarioNoServidor = React.useCallback(async (token?: string | null, idUsuario?: string | null) => {
    if (!token) return;
    if (tokenConfiguradoRef.current === token) return;
    if (configuracaoEmAndamentoRef.current.token === token && configuracaoEmAndamentoRef.current.promessa) {
      return configuracaoEmAndamentoRef.current.promessa;
    }

    const promessa = (async () => {
      try {
        const resposta = await fetch('/api/setup-user', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        const dados = await resposta.json().catch(() => ({}));
        if (!resposta.ok) {
          tokenConfiguradoRef.current = null;
          return;
        }
        tokenConfiguradoRef.current = token;
        const lista = mapearWorkspaces(dados?.workspaces);
        if (lista.length > 0) setWorkspaces(lista);
        const preferido = idUsuario ? lerPreferencia(idUsuario) : null;
        if (preferido && lista.some((item) => item.id === preferido)) {
          setWorkspaceAtivoId(preferido);
        } else if (typeof dados?.activeWorkspaceId === 'string') {
          setWorkspaceAtivoId((atual) => atual || dados.activeWorkspaceId);
        }
        if (dados?.onboarding) {
          setOnboardingPendente(deveMostrarOnboarding(dados.onboarding));
        }
      } catch (erro) {
        console.error('Setup user error:', erro);
        tokenConfiguradoRef.current = null;
      } finally {
        if (configuracaoEmAndamentoRef.current.token === token) {
          configuracaoEmAndamentoRef.current = { token: null, promessa: null };
        }
        setConfiguracaoConcluida(true);
      }
    })();

    configuracaoEmAndamentoRef.current = { token, promessa };
    return promessa;
  }, []);

  const aplicarSessao = React.useCallback(
    (sessao: { access_token?: string; user?: any } | null) => {
      const proximo = sessao?.user ?? null;
      setUsuario((atual: any) => {
        if (!proximo) return null;
        if (atual && atual.id === proximo.id && atual.updated_at === proximo.updated_at) return atual;
        return proximo;
      });
      if (proximo?.id) {
        const preferido = lerPreferencia(proximo.id);
        if (preferido) setWorkspaceAtivoId((atual) => atual || preferido);
      }
      if (sessao?.access_token) {
        void configurarUsuarioNoServidor(sessao.access_token, proximo?.id);
      }
    },
    [configurarUsuarioNoServidor]
  );

  React.useEffect(() => {
    let ativo = true;
    supabase.auth
      .getSession()
      .then(({ data }: { data: { session: any } }) => {
        if (ativo) aplicarSessao(data.session);
      })
      .catch((erro: unknown) => console.error('Auth bootstrap error:', erro))
      .finally(() => {
        if (ativo) setCarregandoAuth(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_evento: string, sessao: any) => {
      aplicarSessao(sessao);
      setCarregandoAuth(false);
    });

    const limite = window.setTimeout(() => setCarregandoAuth(false), 8000);
    return () => {
      ativo = false;
      subscription.unsubscribe();
      window.clearTimeout(limite);
    };
  }, [aplicarSessao]);

  React.useEffect(() => {
    if (usuarioId && workspaceAtivoId) gravarPreferencia(usuarioId, workspaceAtivoId);
  }, [usuarioId, workspaceAtivoId]);

  const obterCabecalhos = React.useCallback<AuthHeadersResolver>(async (comJson = false, workspaceForcado = null) => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('Sessão expirada. Faça login novamente.');
    }
    const cabecalhos: Record<string, string> = { Authorization: `Bearer ${session.access_token}` };
    if (comJson) cabecalhos['Content-Type'] = 'application/json';
    const workspace = workspaceForcado || workspaceAtivoRef.current;
    if (workspace) cabecalhos['x-workspace-id'] = workspace;
    return cabecalhos;
  }, []);

  const ultimaCargaRef = React.useRef<string | null>(null);

  const carregarShell = React.useCallback(
    async (forcar = false) => {
      if (!usuarioId) return;
      const workspace = workspaceAtivoRef.current;
      const chave = `${usuarioId}:${workspace ?? '-'}`;
      if (!forcar && ultimaCargaRef.current === chave) return;
      ultimaCargaRef.current = chave;
      setCarregandoShell(true);
      setErroShell(null);
      const periodo = { period: 'this_month' as const, startDate: null, endDate: null, timeZone: 'America/Sao_Paulo' };
      try {
        let dados: WorkspaceShellPayload;
        try {
          dados = await fetchWorkspaceShellResource({
            getAuthHeaders: obterCabecalhos,
            scope: 'transactions',
            workspaceIdOverride: workspace,
            periodSelection: periodo,
          });
        } catch (erro) {
          if (!(erro instanceof ResourceClientError) || erro.status !== 404) throw erro;
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (!session?.access_token) throw erro;
          tokenConfiguradoRef.current = null;
          await configurarUsuarioNoServidor(session.access_token, session.user?.id);
          dados = await fetchWorkspaceShellResource({
            getAuthHeaders: obterCabecalhos,
            scope: 'transactions',
            workspaceIdOverride: workspaceAtivoRef.current,
            periodSelection: periodo,
          });
        }
        setShell(dados);
        const lista = mapearWorkspaces(dados.workspaces);
        setWorkspaces(lista);
        if (typeof dados.activeWorkspaceId === 'string') {
          ultimaCargaRef.current = `${usuarioId}:${dados.activeWorkspaceId}`;
          setWorkspaceAtivoId((atual) => (atual && lista.some((item) => item.id === atual) ? atual : dados.activeWorkspaceId));
        }
        if (dados.onboarding) setOnboardingPendente(deveMostrarOnboarding(dados.onboarding));
      } catch (erro) {
        ultimaCargaRef.current = null;
        setErroShell(erro instanceof Error ? erro.message : 'Não foi possível carregar sua conta.');
      } finally {
        setCarregandoShell(false);
      }
    },
    [configurarUsuarioNoServidor, obterCabecalhos, usuarioId]
  );

  React.useEffect(() => {
    if (!usuarioId) return;
    if (!workspaceAtivoId && !configuracaoConcluida) return;
    void carregarShell();
  }, [carregarShell, configuracaoConcluida, usuarioId, workspaceAtivoId]);

  const trocarWorkspace = React.useCallback((id: string) => {
    if (!id || id === workspaceAtivoRef.current) return;
    setShell(null);
    setWorkspaceAtivoId(id);
  }, []);

  // O componente antigo (telas ainda não redesenhadas) avisa quando cria ou exclui uma conta financeira.
  React.useEffect(() => {
    const aoAlterar = (evento: Event) => {
      const id = (evento as CustomEvent<{ workspaceId?: string }>).detail?.workspaceId;
      if (typeof id === 'string' && id) {
        trocarWorkspace(id);
        ultimaCargaRef.current = null;
      }
    };
    window.addEventListener('cote:workspace-alterado', aoAlterar);
    return () => window.removeEventListener('cote:workspace-alterado', aoAlterar);
  }, [trocarWorkspace]);

  const definirUsuario = React.useCallback(
    (novo: any) => {
      setUsuario(novo);
      if (novo?.id) {
        const preferido = lerPreferencia(novo.id);
        if (preferido) setWorkspaceAtivoId((atual) => atual || preferido);
      }
      void supabase.auth.getSession().then(({ data }: { data: { session: any } }) => {
        if (data.session?.access_token) void configurarUsuarioNoServidor(data.session.access_token, novo?.id);
      });
    },
    [configurarUsuarioNoServidor]
  );

  const sair = React.useCallback(async () => {
    // scope local: sai só deste navegador, sem derrubar a sessão nos outros aparelhos.
    await supabase.auth.signOut({ scope: 'local' });
    tokenConfiguradoRef.current = null;
    configuracaoEmAndamentoRef.current = { token: null, promessa: null };
    ultimaCargaRef.current = null;
    setUsuario(null);
    setShell(null);
    setWorkspaces([]);
    setWorkspaceAtivoId(null);
    setConfiguracaoConcluida(false);
    setOnboardingPendente(false);
  }, []);

  const irParaCheckout = React.useCallback((rotulo = 'Pro Mensal') => {
    const escolhido = parseCheckoutPlanLabel(rotulo) ?? { plan: 'PRO' as const, interval: 'MONTHLY' as const };
    window.location.href = getCheckoutPath({
      plan: escolhido.plan,
      interval: escolhido.interval,
      workspaceId: workspaceAtivoRef.current,
    });
  }, []);

  const valor = React.useMemo<SessaoApp>(
    () => ({
      carregandoAuth,
      usuario,
      nomeUsuario: nomeDoUsuario(usuario),
      emailUsuario: usuario?.email ?? null,
      avatarUsuario: avatarDoUsuario(usuario),
      definirUsuario,
      workspaces,
      workspaceAtivoId,
      trocarWorkspace,
      plano: normalizarPlano(shell?.plan),
      shell,
      carregandoShell,
      erroShell,
      onboardingPendente,
      fecharOnboarding: () => setOnboardingPendente(false),
      obterCabecalhos,
      recarregarShell: () => carregarShell(true),
      sair,
      irParaCheckout,
    }),
    [
      carregandoAuth,
      usuario,
      definirUsuario,
      workspaces,
      workspaceAtivoId,
      trocarWorkspace,
      shell,
      carregandoShell,
      erroShell,
      onboardingPendente,
      obterCabecalhos,
      carregarShell,
      sair,
      irParaCheckout,
    ]
  );

  return <SessaoContexto.Provider value={valor}>{children}</SessaoContexto.Provider>;
}

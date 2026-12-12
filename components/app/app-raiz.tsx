'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CascaApp } from '@/components/app/casca/casca-app';
import { ProvedorSessao, useSessao } from '@/components/app/sessao/provedor-sessao';
import { OnboardingModal } from '@/components/app/onboarding/onboarding-modal';
import { TelaEntrar } from '@/components/auth/tela-entrar';
import { rotaDaAba } from '@/components/app/rotas';
import { parseCheckoutPlanLabel } from '@/lib/billing/plans';

/* Raiz client de /app: sessão compartilhada, tela de entrar quando não há sessão e a casca nova em volta das telas.
   O checkout (/app/checkout) tem página própria e fica de fora. */

function TelaCarregando() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)]" role="status">
      <span className="size-11 animate-spin rounded-full border-4 border-[var(--primary)] border-t-transparent" aria-hidden="true" />
      <span className="sr-only">Carregando sua conta...</span>
    </div>
  );
}

/** /signup?plan=pro chega como /app?auth=signup&plan=pro. Aceita os rótulos do checkout ("Pro Mensal") e pro/premium. */
function rotuloDoPlano(valor: string | null) {
  if (!valor) return null;
  if (parseCheckoutPlanLabel(valor)) return valor;
  const simples = valor.trim().toLowerCase();
  if (simples === 'pro') return 'Pro Mensal';
  if (simples === 'premium') return 'Premium Mensal';
  return null;
}

function PortaoSessao({ children }: { children: React.ReactNode }) {
  const sessao = useSessao();
  const router = useRouter();
  const pathname = usePathname();
  const [modoEntrada, setModoEntrada] = React.useState<'login' | 'signup'>('login');
  const planoPendenteRef = React.useRef<string | null | undefined>(undefined);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('auth') === 'signup') setModoEntrada('signup');
    if (planoPendenteRef.current === undefined) planoPendenteRef.current = rotuloDoPlano(params.get('plan'));

    // Links antigos (/app?tab=transactions etc.) vão para a rota nova, mantendo os outros parâmetros.
    const aba = params.get('tab');
    const destino = rotaDaAba(aba);
    if (pathname === '/app' && destino) {
      params.delete('tab');
      const resto = params.toString();
      router.replace(`${destino}${resto ? `?${resto}` : ''}`);
    }
  }, [pathname, router]);

  const { usuario, workspaceAtivoId, irParaCheckout } = sessao;
  React.useEffect(() => {
    const rotulo = planoPendenteRef.current;
    if (!usuario || !workspaceAtivoId || !rotulo) return;
    planoPendenteRef.current = null;
    irParaCheckout(rotulo);
  }, [irParaCheckout, usuario, workspaceAtivoId]);

  if (sessao.carregandoAuth) return <TelaCarregando />;

  if (!sessao.usuario) {
    return <TelaEntrar onLoginSuccess={sessao.definirUsuario} initialMode={modoEntrada} />;
  }

  return (
    <CascaApp
      base="/app"
      usuario={{ nome: sessao.nomeUsuario, email: sessao.emailUsuario, avatarUrl: sessao.avatarUsuario }}
      plano={sessao.plano}
      workspaces={sessao.workspaces}
      workspaceAtivoId={sessao.workspaceAtivoId}
      aoTrocarWorkspace={sessao.trocarWorkspace}
      aoSair={() => void sessao.sair()}
      hrefNovaConta="/app/configuracoes?novaConta=1"
    >
      {children}
      <OnboardingModal />
    </CascaApp>
  );
}

export function AppRaiz({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname?.startsWith('/app/checkout')) return <>{children}</>;
  return (
    <ProvedorSessao>
      <PortaoSessao>{children}</PortaoSessao>
    </ProvedorSessao>
  );
}

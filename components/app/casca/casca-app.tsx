'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, LogOut, Menu, Plus } from 'lucide-react';
import { LogoCoteFinance, Marca } from '@/components/brand/marca';
import { Modal } from '@/components/ui/modal';
import { Selo } from '@/components/ui/selo';
import { cn } from '@/lib/utils';
import { ITENS_MENU, SLUGS_MENU_INFERIOR, hrefItem, itemAtivo, type ItemMenu } from './itens-menu';

export type PlanoCasca = 'FREE' | 'PRO' | 'PREMIUM';

export type UsuarioCasca = {
  nome: string;
  email?: string | null;
  avatarUrl?: string | null;
};

export type CascaAppProps = {
  /** Raiz das rotas: /app no app real, /demo na demonstração. */
  base: string;
  usuario: UsuarioCasca;
  plano: PlanoCasca;
  workspaces?: Array<{ id: string; name: string }>;
  workspaceAtivoId?: string | null;
  aoTrocarWorkspace?: (id: string) => void;
  aoSair?: () => void;
  /** Link para criar outra conta financeira (no menu da conta). */
  hrefNovaConta?: string;
  /** Faixa fixa acima do topo (usada no /demo). */
  faixa?: React.ReactNode;
  children: React.ReactNode;
};

const NOME_PLANO: Record<PlanoCasca, string> = { FREE: 'Free', PRO: 'Pro', PREMIUM: 'Premium' };

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return 'C';
  return (partes[0][0] + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
}

function Avatar({ usuario, tamanho = 36 }: { usuario: UsuarioCasca; tamanho?: number }) {
  if (usuario.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={usuario.avatarUrl}
        alt=""
        width={tamanho}
        height={tamanho}
        className="rounded-full border border-[var(--border-default)] object-cover"
        style={{ width: tamanho, height: tamanho }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex items-center justify-center rounded-full bg-[color:var(--primary-soft)] text-[0.82rem] font-bold text-[var(--primary-strong)]"
      style={{ width: tamanho, height: tamanho }}
    >
      {iniciais(usuario.nome)}
    </span>
  );
}

function SeletorWorkspace({
  workspaces,
  workspaceAtivoId,
  aoTrocarWorkspace,
  className,
}: Pick<CascaAppProps, 'workspaces' | 'workspaceAtivoId' | 'aoTrocarWorkspace'> & { className?: string }) {
  const id = React.useId();
  if (!workspaces || workspaces.length === 0) return null;
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="sr-only">
        Conta financeira ativa
      </label>
      <select
        id={id}
        value={workspaceAtivoId || ''}
        onChange={(evento) => {
          const proximo = evento.target.value;
          if (proximo && proximo !== workspaceAtivoId) aoTrocarWorkspace?.(proximo);
        }}
        disabled={workspaces.length < 2 || !aoTrocarWorkspace}
        className="cj-entrada h-11 max-w-[15rem] truncate rounded-full text-[0.92rem] font-semibold disabled:cursor-default disabled:opacity-100"
      >
        {workspaces.map((workspace) => (
          <option key={workspace.id} value={workspace.id}>
            {workspace.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function MenuConta({
  base,
  usuario,
  plano,
  aoSair,
  hrefNovaConta,
}: Pick<CascaAppProps, 'base' | 'usuario' | 'plano' | 'aoSair' | 'hrefNovaConta'>) {
  const [aberto, setAberto] = React.useState(false);
  const raizRef = React.useRef<HTMLDivElement | null>(null);
  const idMenu = React.useId();

  React.useEffect(() => {
    if (!aberto) return;
    const aoClicarFora = (evento: MouseEvent) => {
      if (raizRef.current && evento.target instanceof Node && !raizRef.current.contains(evento.target)) setAberto(false);
    };
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') setAberto(false);
    };
    document.addEventListener('mousedown', aoClicarFora);
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('mousedown', aoClicarFora);
      document.removeEventListener('keydown', aoTeclar);
    };
  }, [aberto]);

  return (
    <div ref={raizRef} className="relative">
      <button
        type="button"
        aria-expanded={aberto}
        aria-controls={idMenu}
        aria-label={`Menu da conta de ${usuario.nome}`}
        onClick={() => setAberto((atual) => !atual)}
        className="flex h-11 items-center gap-1.5 rounded-full pl-1 pr-2 transition hover:bg-[var(--bg-hover)]"
      >
        <Avatar usuario={usuario} />
        <ChevronDown size={16} className={cn('text-[var(--text-secondary)] transition-transform', aberto && 'rotate-180')} aria-hidden="true" />
      </button>
      {aberto ? (
        <div
          id={idMenu}
          className="cj-cartao absolute right-0 top-[calc(100%+8px)] z-50 w-72 overflow-hidden p-2"
        >
          <div className="flex items-center gap-3 px-3 py-3">
            <Avatar usuario={usuario} tamanho={40} />
            <div className="min-w-0">
              <p className="truncate font-bold leading-tight">{usuario.nome}</p>
              {usuario.email ? <p className="truncate text-[0.85rem] text-[var(--text-secondary)]">{usuario.email}</p> : null}
            </div>
          </div>
          <div className="px-3 pb-2">
            <Selo tom={plano === 'FREE' ? 'neutro' : 'azul'}>Plano {NOME_PLANO[plano]}</Selo>
          </div>
          <div className="border-t border-[var(--border-default)] pt-2">
            <Link href={hrefItem(base, 'assinatura')} className="cf-menu-item" onClick={() => setAberto(false)}>
              Minha assinatura
            </Link>
            <Link href={hrefItem(base, 'configuracoes')} className="cf-menu-item" onClick={() => setAberto(false)}>
              Configurações
            </Link>
            {hrefNovaConta ? (
              <Link href={hrefNovaConta} className="cf-menu-item" onClick={() => setAberto(false)}>
                <Plus size={18} aria-hidden="true" /> Criar outra conta financeira
              </Link>
            ) : null}
            {aoSair ? (
              <button
                type="button"
                className="cf-menu-item w-full text-left"
                onClick={() => {
                  setAberto(false);
                  aoSair();
                }}
              >
                <LogOut size={18} aria-hidden="true" /> Sair da conta
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function LinkMenu({
  item,
  base,
  pathname,
  plano,
  aoNavegar,
}: {
  item: ItemMenu;
  base: string;
  pathname: string;
  plano: PlanoCasca;
  aoNavegar?: () => void;
}) {
  const ativo = itemAtivo(pathname, base, item.slug);
  const Icone = item.icone;
  return (
    <Link
      href={hrefItem(base, item.slug)}
      aria-current={ativo ? 'page' : undefined}
      className="cf-menu-item"
      onClick={aoNavegar}
    >
      <Icone size={20} aria-hidden="true" />
      <span className="flex-1">{item.rotulo}</span>
      {item.pro && plano === 'FREE' ? <Selo tom="azul">Pro</Selo> : null}
    </Link>
  );
}

export function CascaApp({
  base,
  usuario,
  plano,
  workspaces,
  workspaceAtivoId,
  aoTrocarWorkspace,
  aoSair,
  hrefNovaConta,
  faixa,
  children,
}: CascaAppProps) {
  const pathname = usePathname() || base;
  const [maisAberto, setMaisAberto] = React.useState(false);

  React.useEffect(() => {
    setMaisAberto(false);
  }, [pathname]);

  const principais = ITENS_MENU.filter((item) => item.grupo === 'principal');
  const daConta = ITENS_MENU.filter((item) => item.grupo === 'conta');
  const inferiores = SLUGS_MENU_INFERIOR.map((slug) => ITENS_MENU.find((item) => item.slug === slug)).filter(
    (item): item is ItemMenu => Boolean(item)
  );
  const restantes = ITENS_MENU.filter((item) => !SLUGS_MENU_INFERIOR.includes(item.slug));
  const maisAtivo = restantes.some((item) => itemAtivo(pathname, base, item.slug));

  return (
    <div className="cf-casca" style={faixa ? ({ '--cf-faixa': '44px' } as React.CSSProperties) : undefined}>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-full focus:bg-[var(--bg-surface)] focus:px-5 focus:py-3 focus:font-bold focus:shadow-[var(--shadow-elevated)]"
      >
        Pular para o conteúdo
      </a>

      {faixa ? <div className="cf-faixa">{faixa}</div> : null}

      <header className="cf-topo">
        <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6 lg:pl-0">
          <div className="flex h-full items-center lg:w-[var(--cf-menu)] lg:px-6">
            <Link href={base} aria-label="Cote Finance AI, ir para o início" className="flex h-11 items-center">
              <span className="sm:hidden">
                <Marca tamanho={32} />
              </span>
              <span className="hidden sm:inline-flex">
                <LogoCoteFinance tamanho={28} />
              </span>
            </Link>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-3">
            <SeletorWorkspace
              workspaces={workspaces}
              workspaceAtivoId={workspaceAtivoId}
              aoTrocarWorkspace={aoTrocarWorkspace}
              className="hidden md:block"
            />
            <Link
              href={`${hrefItem(base, 'lancamentos')}?novo=1`}
              className="cj-btn cj-btn-app-sm hidden sm:inline-flex"
            >
              <Plus size={16} aria-hidden="true" />
              Novo lançamento
            </Link>
            <Link
              href={`${hrefItem(base, 'lancamentos')}?novo=1`}
              aria-label="Novo lançamento"
              className="cj-btn cj-btn-app-sm w-11 px-0 sm:hidden"
            >
              <Plus size={20} aria-hidden="true" />
            </Link>
            <MenuConta base={base} usuario={usuario} plano={plano} aoSair={aoSair} hrefNovaConta={hrefNovaConta} />
          </div>
        </div>
      </header>

      <aside className="cf-menu" aria-label="Menu lateral">
        <nav aria-label="Menu principal" className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-0.5">
            {principais.map((item) => (
              <li key={item.slug || 'inicio'}>
                <LinkMenu item={item} base={base} pathname={pathname} plano={plano} />
              </li>
            ))}
          </ul>
          <p className="mb-1 mt-5 px-3.5 text-[0.78rem] font-semibold text-[var(--text-muted)]">Sua conta</p>
          <ul className="space-y-0.5">
            {daConta.map((item) => (
              <li key={item.slug}>
                <LinkMenu item={item} base={base} pathname={pathname} plano={plano} />
              </li>
            ))}
          </ul>
        </nav>
        <div className="space-y-2 border-t border-[var(--border-default)] p-3">
          {plano === 'FREE' ? (
            <div className="rounded-[var(--radius-md)] bg-[color:var(--primary-soft)] p-4">
              <p className="text-[0.9rem] font-bold">Plano Free</p>
              <p className="mt-0.5 text-[0.84rem] leading-snug text-[var(--text-secondary)]">
                Lançamentos ilimitados, relatórios e WhatsApp no Pro.
              </p>
              <Link href={hrefItem(base, 'assinatura')} className="cj-btn cj-btn-app-sm mt-3 w-full">
                Conhecer o Pro
              </Link>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-[var(--radius-md)] bg-[var(--bg-tertiary)] px-4 py-3">
              <p className="text-[0.9rem] font-semibold">Plano {NOME_PLANO[plano]}</p>
              <Selo tom="verde">Ativo</Selo>
            </div>
          )}
          {aoSair ? (
            <button type="button" onClick={aoSair} className="cf-menu-item w-full">
              <LogOut size={20} aria-hidden="true" /> Sair
            </button>
          ) : null}
        </div>
      </aside>

      <main id="conteudo" tabIndex={-1} className="cf-conteudo outline-none">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>

      <nav className="cf-inferior" aria-label="Menu rápido">
        {inferiores.map((item) => {
          const ativo = itemAtivo(pathname, base, item.slug);
          const Icone = item.icone;
          return (
            <Link
              key={item.slug || 'inicio'}
              href={hrefItem(base, item.slug)}
              aria-current={ativo ? 'page' : undefined}
              className="cf-inferior-item"
            >
              <span className="cf-inferior-icone">
                <Icone size={20} aria-hidden="true" />
              </span>
              {item.curto || item.rotulo}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMaisAberto(true)}
          aria-haspopup="dialog"
          aria-current={maisAtivo ? 'page' : undefined}
          className="cf-inferior-item"
        >
          <span className="cf-inferior-icone">
            <Menu size={20} aria-hidden="true" />
          </span>
          Mais
        </button>
      </nav>

      <Modal aberto={maisAberto} aoFechar={() => setMaisAberto(false)} titulo="Mais opções" largura="sm">
        <div className="space-y-4">
          <SeletorWorkspace
            workspaces={workspaces}
            workspaceAtivoId={workspaceAtivoId}
            aoTrocarWorkspace={aoTrocarWorkspace}
            className="[&_select]:max-w-none"
          />
          <ul className="space-y-0.5">
            {restantes.map((item) => (
              <li key={item.slug}>
                <LinkMenu item={item} base={base} pathname={pathname} plano={plano} aoNavegar={() => setMaisAberto(false)} />
              </li>
            ))}
          </ul>
          {aoSair ? (
            <button
              type="button"
              onClick={() => {
                setMaisAberto(false);
                aoSair();
              }}
              className="cf-menu-item w-full border-t border-[var(--border-default)] pt-1"
            >
              <LogOut size={20} aria-hidden="true" /> Sair da conta
            </button>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}

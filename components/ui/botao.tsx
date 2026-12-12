import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Loader2 } from 'lucide-react';
import type { Icone as LucideIcon } from './tipos';
import { cn } from '@/lib/utils';

/* Botões em pílula do site cotejuros.com.br. Altura 52 px (md) e 44 px (sm): os dois respeitam o alvo de toque de 44 px. */

export type VarianteBotao = 'primario' | 'fantasma' | 'branco' | 'perigo' | 'texto';
export type TamanhoBotao = 'md' | 'sm';

type Aparencia = {
  variante?: VarianteBotao;
  tamanho?: TamanhoBotao;
  /** Ícone à esquerda do texto. */
  icone?: LucideIcon;
  /** Seta que desliza no hover, como nos botões de chamada do site. */
  seta?: boolean;
  larguraTotal?: boolean;
};

const CLASSE_VARIANTE: Record<VarianteBotao, string> = {
  primario: '',
  fantasma: 'cj-btn-ghost',
  branco: 'cj-btn-white',
  perigo: 'cj-btn-perigo',
  texto: 'cj-btn-texto',
};

export function classesBotao({ variante = 'primario', tamanho = 'md', larguraTotal }: Aparencia = {}) {
  return cn('cj-btn', CLASSE_VARIANTE[variante], tamanho === 'sm' && 'cj-btn-app-sm', larguraTotal && 'w-full');
}

function Conteudo({
  icone: Icone,
  seta,
  carregando,
  tamanho,
  children,
}: Aparencia & { carregando?: boolean; children: React.ReactNode }) {
  const tamanhoIcone = tamanho === 'sm' ? 16 : 18;
  return (
    <>
      {carregando ? (
        <Loader2 size={tamanhoIcone} className="animate-spin" aria-hidden="true" />
      ) : Icone ? (
        <Icone size={tamanhoIcone} aria-hidden="true" />
      ) : null}
      <span>{children}</span>
      {seta ? <ArrowRight size={tamanhoIcone} className="cj-seta" aria-hidden="true" /> : null}
    </>
  );
}

export type BotaoProps = Aparencia &
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    carregando?: boolean;
  };

export const Botao = React.forwardRef<HTMLButtonElement, BotaoProps>(function Botao(
  { variante, tamanho, icone, seta, larguraTotal, carregando, className, children, type = 'button', disabled, ...resto },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      className={cn(classesBotao({ variante, tamanho, larguraTotal }), className)}
      {...resto}
    >
      <Conteudo icone={icone} seta={seta} carregando={carregando} tamanho={tamanho}>
        {children}
      </Conteudo>
    </button>
  );
});

export type BotaoLinkProps = Aparencia &
  Omit<React.ComponentProps<typeof Link>, 'className' | 'children'> & {
    className?: string;
    children: React.ReactNode;
  };

export function BotaoLink({ variante, tamanho, icone, seta, larguraTotal, className, children, ...resto }: BotaoLinkProps) {
  return (
    <Link className={cn(classesBotao({ variante, tamanho, larguraTotal }), className)} {...resto}>
      <Conteudo icone={icone} seta={seta} tamanho={tamanho}>
        {children}
      </Conteudo>
    </Link>
  );
}

/** Botão só com ícone (44 x 44). O rótulo é obrigatório para leitores de tela. */
export const BotaoIcone = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { icone: LucideIcon; rotulo: string }
>(function BotaoIcone({ icone: Icone, rotulo, className, type = 'button', ...resto }, ref) {
  return (
    <button ref={ref} type={type} aria-label={rotulo} title={rotulo} className={cn('cj-btn-icone', className)} {...resto}>
      <Icone size={20} aria-hidden="true" />
    </button>
  );
});

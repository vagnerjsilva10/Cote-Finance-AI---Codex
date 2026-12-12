'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/* Janela de diálogo acessível: role="dialog", foco preso dentro, Esc fecha, devolve o foco ao fechar e trava a rolagem
   da página. No celular abre como folha que sobe de baixo. */

const SELETOR_FOCAVEL =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({
  aberto,
  aoFechar,
  titulo,
  descricao,
  children,
  rodape,
  largura = 'md',
  className,
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: React.ReactNode;
  descricao?: React.ReactNode;
  children: React.ReactNode;
  rodape?: React.ReactNode;
  largura?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const idTitulo = React.useId();
  const idDescricao = React.useId();
  const painelRef = React.useRef<HTMLDivElement | null>(null);
  const aoFecharRef = React.useRef(aoFechar);
  aoFecharRef.current = aoFechar;
  const [montado, setMontado] = React.useState(false);

  React.useEffect(() => setMontado(true), []);

  React.useEffect(() => {
    if (!aberto) return;
    const anterior = document.activeElement as HTMLElement | null;
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const painel = painelRef.current;
    const primeiro =
      painel?.querySelector<HTMLElement>('[data-autofoco]') || painel?.querySelector<HTMLElement>(SELETOR_FOCAVEL) || painel;
    window.setTimeout(() => primeiro?.focus(), 0);

    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        evento.stopPropagation();
        aoFecharRef.current();
        return;
      }
      if (evento.key !== 'Tab' || !painelRef.current) return;
      const focaveis = Array.from(painelRef.current.querySelectorAll<HTMLElement>(SELETOR_FOCAVEL)).filter(
        (elemento) => elemento.offsetParent !== null
      );
      if (focaveis.length === 0) return;
      const inicio = focaveis[0];
      const fim = focaveis[focaveis.length - 1];
      if (evento.shiftKey && document.activeElement === inicio) {
        evento.preventDefault();
        fim.focus();
      } else if (!evento.shiftKey && document.activeElement === fim) {
        evento.preventDefault();
        inicio.focus();
      }
    };

    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('keydown', aoTeclar);
      document.body.style.overflow = overflowAnterior;
      anterior?.focus?.();
    };
  }, [aberto]);

  if (!montado || !aberto) return null;

  return createPortal(
    <div className="fixed inset-0 z-[170] flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-[var(--overlay-strong)]" aria-hidden="true" onClick={aoFechar} />
      <div
        ref={painelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={descricao ? idDescricao : undefined}
        tabIndex={-1}
        className={cn(
          'relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[24px] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] sm:rounded-[var(--radius-lg)]',
          largura === 'sm' && 'sm:max-w-md',
          largura === 'md' && 'sm:max-w-xl',
          largura === 'lg' && 'sm:max-w-3xl',
          className
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-default)] px-5 py-4 sm:px-6">
          <div className="min-w-0 pt-1.5">
            <h2 id={idTitulo} className="text-lg font-bold leading-snug tracking-[-0.02em]">
              {titulo}
            </h2>
            {descricao ? (
              <p id={idDescricao} className="mt-1 text-[0.92rem] leading-relaxed text-[var(--text-secondary)]">
                {descricao}
              </p>
            ) : null}
          </div>
          <button type="button" onClick={aoFechar} className="cj-btn-icone -mr-2 shrink-0" aria-label="Fechar">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {rodape ? (
          <div className="flex flex-col-reverse gap-2 border-t border-[var(--border-default)] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            {rodape}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}

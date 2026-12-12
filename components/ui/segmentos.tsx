'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/* Grupo de botões em pílula para trocar de visão ou filtrar uma lista (abas simples, filtros rápidos). Cada botão diz
   se está ativo com aria-pressed. No celular a fileira rola na horizontal. */

export type OpcaoSegmento<T extends string> = {
  valor: T;
  rotulo: string;
  /** Número mostrado ao lado do rótulo (quantos itens há nesse filtro). */
  contagem?: number;
};

export function Segmentos<T extends string>({
  opcoes,
  valor,
  aoMudar,
  rotulo,
  className,
}: {
  opcoes: OpcaoSegmento<T>[];
  valor: T;
  aoMudar: (valor: T) => void;
  /** Nome do grupo para leitores de tela. */
  rotulo: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={rotulo} className={cn('-mx-1 flex gap-2 overflow-x-auto px-1 pb-1', className)}>
      {opcoes.map((opcao) => {
        const ativo = opcao.valor === valor;
        return (
          <button
            key={opcao.valor}
            type="button"
            aria-pressed={ativo}
            onClick={() => aoMudar(opcao.valor)}
            className={cn(
              'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-[0.92rem] font-semibold transition',
              ativo
                ? 'border-[var(--primary)] bg-[color:var(--primary-soft)] text-[var(--primary-strong)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--text-muted)] hover:text-[var(--text-primary)]'
            )}
          >
            {opcao.rotulo}
            {typeof opcao.contagem === 'number' ? (
              <span
                className={cn(
                  'min-w-6 rounded-full px-1.5 text-center text-[0.78rem] tabular-nums',
                  ativo ? 'bg-[var(--bg-surface)] text-[var(--primary-strong)]' : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                )}
              >
                {opcao.contagem}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

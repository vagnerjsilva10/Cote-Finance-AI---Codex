import * as React from 'react';
import type { Icone as LucideIcon } from './tipos';
import { cn } from '@/lib/utils';

export type TomKPI = 'neutro' | 'positivo' | 'negativo' | 'azul';

const COR_VALOR: Record<TomKPI, string> = {
  neutro: 'text-[var(--text-primary)]',
  positivo: 'text-[var(--success)]',
  negativo: 'text-[var(--danger)]',
  azul: 'text-[var(--primary-strong)]',
};

const COR_ICONE: Record<TomKPI, string> = {
  neutro: 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]',
  positivo: 'bg-[color:var(--success-bg)] text-[var(--success)]',
  negativo: 'bg-[color:var(--danger-bg)] text-[var(--danger)]',
  azul: 'bg-[color:var(--primary-soft)] text-[var(--primary-strong)]',
};

/** Indicador do site (.kpi): rótulo, valor grande e uma nota curta. */
export function KPI({
  rotulo,
  valor,
  nota,
  tom = 'neutro',
  icone: Icone,
  className,
  children,
}: {
  rotulo: string;
  valor: React.ReactNode;
  nota?: React.ReactNode;
  tom?: TomKPI;
  icone?: LucideIcon;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn('cj-cartao flex flex-col p-5 sm:p-6', className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.86rem] font-semibold text-[var(--text-muted)]">{rotulo}</p>
        {Icone ? (
          <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', COR_ICONE[tom])} aria-hidden="true">
            <Icone size={18} />
          </span>
        ) : null}
      </div>
      <p className={cn('cj-kpi-valor mt-2', COR_VALOR[tom])}>{valor}</p>
      {nota ? <p className="mt-1.5 text-[0.88rem] leading-snug text-[var(--text-secondary)]">{nota}</p> : null}
      {children}
    </div>
  );
}

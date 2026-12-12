import * as React from 'react';
import { cn } from '@/lib/utils';

/* Título de cada tela do app: eyebrow azul com ponto, título grande e ações à direita. */

export function CabecalhoPagina({
  eyebrow,
  titulo,
  descricao,
  acoes,
  className,
}: {
  eyebrow?: string;
  titulo: React.ReactNode;
  descricao?: React.ReactNode;
  acoes?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0 space-y-1.5">
        {eyebrow ? (
          <p className="cj-eyebrow">
            <span className="cj-pulso" aria-hidden="true" />
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-[clamp(1.6rem,2.6vw,2.1rem)] font-bold leading-[1.15] tracking-[-0.03em]">{titulo}</h1>
        {descricao ? <p className="max-w-2xl text-[1rem] leading-relaxed text-[var(--text-secondary)]">{descricao}</p> : null}
      </div>
      {acoes ? <div className="flex flex-wrap gap-2 sm:justify-end">{acoes}</div> : null}
    </header>
  );
}

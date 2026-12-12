import * as React from 'react';
import { cn } from '@/lib/utils';

/* Card branco do site: raio 20 px, borda clara e sombra suave. */

type Espaco = 'nenhum' | 'sm' | 'md' | 'lg';

const CLASSE_ESPACO: Record<Espaco, string> = {
  nenhum: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export type CartaoProps = React.HTMLAttributes<HTMLElement> & {
  como?: 'div' | 'section' | 'article' | 'li' | 'aside';
  espaco?: Espaco;
};

export function Cartao({ como: Tag = 'div', espaco = 'md', className, children, ...resto }: CartaoProps) {
  return (
    <Tag className={cn('cj-cartao', CLASSE_ESPACO[espaco], className)} {...resto}>
      {children}
    </Tag>
  );
}

export function CartaoCabecalho({
  titulo,
  descricao,
  acao,
  id,
  nivel = 2,
  className,
}: {
  titulo: React.ReactNode;
  descricao?: React.ReactNode;
  acao?: React.ReactNode;
  id?: string;
  nivel?: 2 | 3;
  className?: string;
}) {
  const Titulo = nivel === 2 ? 'h2' : 'h3';
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <Titulo id={id} className="text-[1.08rem] font-bold leading-snug tracking-[-0.02em]">
          {titulo}
        </Titulo>
        {descricao ? <p className="mt-1 text-[0.92rem] leading-relaxed text-[var(--text-secondary)]">{descricao}</p> : null}
      </div>
      {acao ? <div className="shrink-0">{acao}</div> : null}
    </div>
  );
}

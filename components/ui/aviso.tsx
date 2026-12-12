import * as React from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

/* Nota/alerta do site (.nota e .nota.alerta). */

export type TomAviso = 'info' | 'sucesso' | 'erro' | 'atencao';

const ICONE = {
  info: Info,
  sucesso: CheckCircle2,
  erro: AlertCircle,
  atencao: TriangleAlert,
} as const;

const COR_ICONE: Record<TomAviso, string> = {
  info: 'text-[var(--primary-strong)]',
  sucesso: 'text-[var(--success)]',
  erro: 'text-[var(--danger)]',
  atencao: 'text-[var(--warning)]',
};

export function Aviso({
  tom = 'info',
  titulo,
  children,
  acao,
  className,
}: {
  tom?: TomAviso;
  titulo?: React.ReactNode;
  children?: React.ReactNode;
  acao?: React.ReactNode;
  className?: string;
}) {
  const Icone = ICONE[tom];
  return (
    <div
      role={tom === 'erro' ? 'alert' : 'status'}
      className={cn(
        'cj-nota',
        tom === 'sucesso' && 'cj-nota-sucesso',
        tom === 'erro' && 'cj-nota-erro',
        tom === 'atencao' && 'cj-nota-atencao',
        className
      )}
    >
      <Icone size={20} className={cn('mt-0.5 shrink-0', COR_ICONE[tom])} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {titulo ? <p className="font-bold">{titulo}</p> : null}
        {children ? <div className={cn(titulo && 'mt-0.5', 'text-[var(--text-secondary)]')}>{children}</div> : null}
      </div>
      {acao ? <div className="shrink-0 self-center">{acao}</div> : null}
    </div>
  );
}

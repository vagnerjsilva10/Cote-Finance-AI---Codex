import * as React from 'react';
import { cn } from '@/lib/utils';

export type TomSelo = 'verde' | 'azul' | 'neutro' | 'vermelho' | 'amarelo';

const CLASSE_TOM: Record<TomSelo, string> = {
  verde: '',
  azul: 'cj-selo-azul',
  neutro: 'cj-selo-neutro',
  vermelho: 'cj-selo-vermelho',
  amarelo: 'cj-selo-amarelo',
};

export function Selo({
  tom = 'neutro',
  className,
  children,
}: {
  tom?: TomSelo;
  className?: string;
  children: React.ReactNode;
}) {
  return <span className={cn('cj-selo', CLASSE_TOM[tom], className)}>{children}</span>;
}

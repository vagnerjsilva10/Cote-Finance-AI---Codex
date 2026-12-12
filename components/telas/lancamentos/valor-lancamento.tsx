import * as React from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { LancamentoTela, TipoLancamento } from '@/components/telas/tipos';
import { formatarMoeda } from '@/components/telas/formatos';
import { iconeDaCategoria } from '@/components/telas/categorias';

export function ValorLancamento({ tipo, valor, className }: { tipo: TipoLancamento; valor: number; className?: string }) {
  const texto = formatarMoeda(Math.abs(valor));
  return (
    <span
      className={cn(
        'num whitespace-nowrap font-bold tabular-nums',
        tipo === 'income' && 'text-[var(--success)]',
        tipo === 'expense' && 'text-[var(--text-primary)]',
        tipo === 'transfer' && 'text-[var(--text-secondary)]',
        className
      )}
    >
      {tipo === 'income' ? '+ ' : tipo === 'expense' ? '− ' : ''}
      {texto}
      <span className="sr-only">{tipo === 'income' ? ' (entrada)' : tipo === 'expense' ? ' (saída)' : ' (transferência)'}</span>
    </span>
  );
}

export function IconeLancamento({ lancamento, tamanho = 40 }: { lancamento: Pick<LancamentoTela, 'categoria' | 'tipo'>; tamanho?: number }) {
  const Icone = lancamento.tipo === 'transfer' ? ArrowLeftRight : iconeDaCategoria(lancamento.categoria);
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full',
        lancamento.tipo === 'income'
          ? 'bg-[color:var(--success-bg)] text-[var(--success)]'
          : lancamento.tipo === 'expense'
            ? 'bg-[color:var(--primary-soft)] text-[var(--primary-strong)]'
            : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
      )}
      style={{ width: tamanho, height: tamanho }}
    >
      <Icone size={Math.round(tamanho * 0.45)} />
    </span>
  );
}

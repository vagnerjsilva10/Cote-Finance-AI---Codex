'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { Entrada } from '@/components/ui/campo';
import { lerValor, mascararValor } from '@/components/telas/lancamentos/form-lancamento';

/* Entrada de dinheiro com "R$" à esquerda e máscara de centavos (digita 12345 e aparece 123,45). Usada dentro de um
   <Campo>, que liga o rótulo e a mensagem de erro. */

export { lerValor, mascararValor };

/** Número para o texto que a entrada mostra (0 vira vazio). */
export function textoDoValor(valor: number) {
  return valor > 0 ? valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
}

export function EntradaValor({
  valor,
  aoMudar,
  className,
  destaque,
  ...resto
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  /** Texto já mascarado, como "1.234,56". */
  valor: string;
  aoMudar: (texto: string) => void;
  /** Valor em negrito e maior, para o campo principal do formulário. */
  destaque?: boolean;
}) {
  return (
    <div className="relative">
      <span
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-[var(--text-secondary)]"
        aria-hidden="true"
      >
        R$
      </span>
      <Entrada
        inputMode="numeric"
        autoComplete="off"
        placeholder="0,00"
        value={valor}
        onChange={(evento) => aoMudar(mascararValor(evento.target.value))}
        className={cn('pl-12', destaque && 'text-[1.1rem] font-bold', className)}
        {...resto}
      />
    </div>
  );
}

'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/* Campo (rótulo + ajuda + erro) e Entrada/Selecao/AreaTexto no estilo do site. O Campo liga sozinho o id, o
   aria-describedby e o aria-invalid da entrada que estiver dentro dele. */

type ContextoCampo = { id: string; descritoPor?: string; invalido: boolean };

const CampoContexto = React.createContext<ContextoCampo | null>(null);

export function Campo({
  rotulo,
  ajuda,
  erro,
  opcional,
  id: idExterno,
  className,
  children,
}: {
  rotulo: React.ReactNode;
  ajuda?: React.ReactNode;
  erro?: React.ReactNode;
  opcional?: boolean;
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const idGerado = React.useId();
  const id = idExterno || `campo-${idGerado}`;
  const idAjuda = ajuda ? `${id}-ajuda` : undefined;
  const idErro = erro ? `${id}-erro` : undefined;
  const descritoPor = [idAjuda, idErro].filter(Boolean).join(' ') || undefined;

  return (
    <CampoContexto.Provider value={{ id, descritoPor, invalido: Boolean(erro) }}>
      <div className={cn('cj-campo', className)}>
        <label htmlFor={id} className="cj-campo-rotulo">
          {rotulo}
          {opcional ? <span className="ml-1 font-medium text-[var(--text-muted)]">(opcional)</span> : null}
        </label>
        {children}
        {ajuda ? (
          <p id={idAjuda} className="cj-campo-ajuda">
            {ajuda}
          </p>
        ) : null}
        {erro ? (
          <p id={idErro} className="cj-campo-erro" role="alert">
            {erro}
          </p>
        ) : null}
      </div>
    </CampoContexto.Provider>
  );
}

function useLigacaoCampo<T extends { id?: string; 'aria-describedby'?: string; 'aria-invalid'?: React.AriaAttributes['aria-invalid'] }>(
  props: T
) {
  const contexto = React.useContext(CampoContexto);
  return {
    id: props.id ?? contexto?.id,
    'aria-describedby': props['aria-describedby'] ?? contexto?.descritoPor,
    'aria-invalid': props['aria-invalid'] ?? (contexto?.invalido ? true : undefined),
  };
}

export const Entrada = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Entrada(
  { className, ...props },
  ref
) {
  const ligacao = useLigacaoCampo(props);
  return <input ref={ref} className={cn('cj-entrada', className)} {...props} {...ligacao} />;
});

export const Selecao = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Selecao(
  { className, children, ...props },
  ref
) {
  const ligacao = useLigacaoCampo(props);
  return (
    <select ref={ref} className={cn('cj-entrada', className)} {...props} {...ligacao}>
      {children}
    </select>
  );
});

export const AreaTexto = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function AreaTexto({ className, ...props }, ref) {
    const ligacao = useLigacaoCampo(props);
    return <textarea ref={ref} className={cn('cj-entrada', className)} {...props} {...ligacao} />;
  }
);

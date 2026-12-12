import * as React from 'react';
import { cn } from '@/lib/utils';

/* Tabela do site (.tabela): cabeçalho cinza pequeno, linhas com divisória e hover. Rola na horizontal no celular. */

export type ColunaTabela<T> = {
  chave: string;
  titulo: React.ReactNode;
  alinhar?: 'esquerda' | 'direita';
  /** Esconde a coluna em telas pequenas (abaixo de 640 px). */
  ocultarNoCelular?: boolean;
  className?: string;
  render: (linha: T) => React.ReactNode;
};

export function Tabela<T>({
  colunas,
  linhas,
  chaveLinha,
  legenda,
  vazio,
  className,
}: {
  colunas: ColunaTabela<T>[];
  linhas: T[];
  chaveLinha: (linha: T) => string;
  /** Descrição da tabela para leitores de tela. */
  legenda: string;
  vazio?: React.ReactNode;
  className?: string;
}) {
  if (linhas.length === 0 && vazio) {
    return <>{vazio}</>;
  }

  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="cj-tabela">
        <caption className="sr-only">{legenda}</caption>
        <thead>
          <tr>
            {colunas.map((coluna) => (
              <th
                key={coluna.chave}
                scope="col"
                className={cn(coluna.alinhar === 'direita' && 'dir', coluna.ocultarNoCelular && 'hidden sm:table-cell', coluna.className)}
              >
                {coluna.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => (
            <tr key={chaveLinha(linha)}>
              {colunas.map((coluna) => (
                <td
                  key={coluna.chave}
                  className={cn(coluna.alinhar === 'direita' && 'dir', coluna.ocultarNoCelular && 'hidden sm:table-cell', coluna.className)}
                >
                  {coluna.render(linha)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

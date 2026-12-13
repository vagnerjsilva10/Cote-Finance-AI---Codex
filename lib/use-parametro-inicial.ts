'use client';

import * as React from 'react';

/** Lê um parâmetro da URL ao abrir a tela (ex.: ?nova=1 vindo do Início) e tira ele da barra de endereço, para o
    formulário não abrir de novo ao recarregar. Não usa useSearchParams, então a página não precisa de Suspense. */
export function useParametroInicial(nome: string) {
  const [valor, setValor] = React.useState<string | null>(null);
  React.useEffect(() => {
    const url = new URL(window.location.href);
    const lido = url.searchParams.get(nome);
    if (lido === null) return;
    setValor(lido);
    url.searchParams.delete(nome);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, [nome]);
  return valor;
}

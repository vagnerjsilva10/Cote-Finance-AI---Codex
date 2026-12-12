import * as React from 'react';
import type { Metadata } from 'next';
import { ConteudoLancamentos } from './conteudo-lancamentos';

export const metadata: Metadata = { title: 'Lançamentos' };

export default function PaginaLancamentos() {
  return (
    <React.Suspense fallback={null}>
      <ConteudoLancamentos />
    </React.Suspense>
  );
}

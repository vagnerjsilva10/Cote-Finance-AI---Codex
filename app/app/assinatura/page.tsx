import * as React from 'react';
import type { Metadata } from 'next';
import { ConteudoAssinatura } from './conteudo-assinatura';

export const metadata: Metadata = { title: 'Minha assinatura' };

export default function PaginaAssinatura() {
  return (
    <React.Suspense fallback={null}>
      <ConteudoAssinatura />
    </React.Suspense>
  );
}

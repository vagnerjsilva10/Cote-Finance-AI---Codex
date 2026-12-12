import * as React from 'react';
import type { Metadata } from 'next';
import { ConteudoConfiguracoes } from './conteudo-configuracoes';

export const metadata: Metadata = { title: 'Configurações' };

export default function PaginaConfiguracoes() {
  return (
    <React.Suspense fallback={null}>
      <ConteudoConfiguracoes />
    </React.Suspense>
  );
}

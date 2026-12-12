import * as React from 'react';
import type { Metadata } from 'next';
import { RaizDemo } from '@/components/demo/provedor-demo';

export const metadata: Metadata = {
  title: { default: 'Demonstração', template: '%s · Demonstração | Cote Finance AI' },
  description: 'Veja o Cote Finance AI por dentro com dados de exemplo, sem criar conta.',
  robots: { index: false, follow: false },
};

/* Modo demonstração: a mesma casca e as mesmas telas do app, com dados de exemplo fixos (lib/demo/dados.ts).
   Não chama API nem banco e não precisa de login. */
export default function LayoutDemo({ children }: { children: React.ReactNode }) {
  return <RaizDemo>{children}</RaizDemo>;
}

import * as React from 'react';
import type { Metadata } from 'next';
import { LancamentosDemo } from '@/components/demo/telas-demo';

export const metadata: Metadata = { title: 'Lançamentos' };

export default function PaginaLancamentosDemo() {
  return (
    <React.Suspense fallback={null}>
      <LancamentosDemo />
    </React.Suspense>
  );
}

import type { Metadata } from 'next';
import { InicioDemo } from '@/components/demo/telas-demo';

export const metadata: Metadata = { title: 'Início' };

export default function PaginaInicioDemo() {
  return <InicioDemo />;
}

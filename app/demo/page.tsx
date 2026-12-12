import type { Metadata } from 'next';
import { InicioDemo } from '@/components/demo/telas-demo';

export const metadata: Metadata = { title: { absolute: 'Início · Demonstração | Cote Finance AI' } };

export default function PaginaInicioDemo() {
  return <InicioDemo />;
}

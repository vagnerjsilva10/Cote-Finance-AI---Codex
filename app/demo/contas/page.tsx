import type { Metadata } from 'next';
import { ContasDemo } from '@/components/demo/telas-demo';

export const metadata: Metadata = { title: 'Contas e calendário' };

export default function PaginaContasDemo() {
  return <ContasDemo />;
}

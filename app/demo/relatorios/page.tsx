import type { Metadata } from 'next';
import { RelatoriosDemo } from '@/components/demo/relatorios-demo';

export const metadata: Metadata = { title: 'Relatórios' };

export default function PaginaRelatoriosDemo() {
  return <RelatoriosDemo />;
}

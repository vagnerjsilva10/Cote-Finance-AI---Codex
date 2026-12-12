import type { Metadata } from 'next';
import { MetasDemo } from '@/components/demo/metas-demo';

export const metadata: Metadata = { title: 'Metas' };

export default function PaginaMetasDemo() {
  return <MetasDemo />;
}

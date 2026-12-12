import type { Metadata } from 'next';
import { DividasDemo } from '@/components/demo/dividas-demo';

export const metadata: Metadata = { title: 'Dívidas' };

export default function PaginaDividasDemo() {
  return <DividasDemo />;
}

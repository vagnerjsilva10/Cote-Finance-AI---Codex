import type { Metadata } from 'next';
import { CarteirasDemo } from '@/components/demo/carteiras-demo';

export const metadata: Metadata = { title: 'Carteiras' };

export default function PaginaCarteirasDemo() {
  return <CarteirasDemo />;
}

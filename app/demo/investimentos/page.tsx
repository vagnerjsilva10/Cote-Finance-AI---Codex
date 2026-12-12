import type { Metadata } from 'next';
import { InvestimentosDemo } from '@/components/demo/investimentos-demo';

export const metadata: Metadata = { title: 'Investimentos' };

export default function PaginaInvestimentosDemo() {
  return <InvestimentosDemo />;
}

import type { Metadata } from 'next';
import { AssinaturaDemo } from '@/components/demo/telas-demo';

export const metadata: Metadata = { title: 'Minha assinatura' };

export default function PaginaAssinaturaDemo() {
  return <AssinaturaDemo />;
}

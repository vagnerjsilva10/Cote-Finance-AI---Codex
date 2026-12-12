import type { Metadata } from 'next';
import { ConfiguracoesDemo } from '@/components/demo/configuracoes-demo';

export const metadata: Metadata = { title: 'Configurações' };

export default function PaginaConfiguracoesDemo() {
  return <ConfiguracoesDemo />;
}

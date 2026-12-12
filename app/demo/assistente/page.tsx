import type { Metadata } from 'next';
import { AssistenteDemo } from '@/components/demo/assistente-demo';

export const metadata: Metadata = { title: 'Assistente' };

export default function PaginaAssistenteDemo() {
  return <AssistenteDemo />;
}

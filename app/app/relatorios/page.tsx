import type { Metadata } from 'next';
import { TelaLegado } from '@/components/app/tela-legado';

// Tela ainda não redesenhada: usa o componente antigo dentro da casca nova.
export const metadata: Metadata = { title: 'Relatórios' };

export default function Pagina() {
  return <TelaLegado aba="reports" />;
}

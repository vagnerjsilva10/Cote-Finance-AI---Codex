import type { Metadata } from 'next';
import { ConteudoDividas } from './conteudo-dividas';

export const metadata: Metadata = { title: 'Dívidas' };

export default function PaginaDividas() {
  return <ConteudoDividas />;
}

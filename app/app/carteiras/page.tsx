import type { Metadata } from 'next';
import { ConteudoCarteiras } from './conteudo-carteiras';

export const metadata: Metadata = { title: 'Carteiras' };

export default function PaginaCarteiras() {
  return <ConteudoCarteiras />;
}

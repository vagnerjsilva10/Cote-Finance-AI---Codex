import type { Metadata } from 'next';
import { ConteudoContas } from './conteudo-contas';

export const metadata: Metadata = { title: 'Contas e calendário' };

export default function PaginaContas() {
  return <ConteudoContas />;
}

import type { Metadata } from 'next';
import { ConteudoInvestimentos } from './conteudo-investimentos';

export const metadata: Metadata = { title: 'Investimentos' };

export default function PaginaInvestimentos() {
  return <ConteudoInvestimentos />;
}

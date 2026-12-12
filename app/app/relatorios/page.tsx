import type { Metadata } from 'next';
import { ConteudoRelatorios } from './conteudo-relatorios';

export const metadata: Metadata = { title: 'Relatórios' };

export default function PaginaRelatorios() {
  return <ConteudoRelatorios />;
}

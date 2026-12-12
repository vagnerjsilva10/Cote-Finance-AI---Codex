import type { Metadata } from 'next';
import { ConteudoInicio } from './conteudo-inicio';

export const metadata: Metadata = { title: 'Início' };

export default function PaginaInicio() {
  return <ConteudoInicio />;
}

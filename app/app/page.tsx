import type { Metadata } from 'next';
import { ConteudoInicio } from './conteudo-inicio';

export const metadata: Metadata = { title: { absolute: 'Início | Cote Finance AI' } };

export default function PaginaInicio() {
  return <ConteudoInicio />;
}

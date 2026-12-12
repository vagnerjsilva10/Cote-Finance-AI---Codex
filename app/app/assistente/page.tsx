import type { Metadata } from 'next';
import { ConteudoAssistente } from './conteudo-assistente';

export const metadata: Metadata = { title: 'Assistente' };

export default function PaginaAssistente() {
  return <ConteudoAssistente />;
}

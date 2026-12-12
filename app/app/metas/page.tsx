import type { Metadata } from 'next';
import { ConteudoMetas } from './conteudo-metas';

export const metadata: Metadata = { title: 'Metas' };

export default function PaginaMetas() {
  return <ConteudoMetas />;
}

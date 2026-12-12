import type { Metadata } from 'next';
import { ConteudoWhatsApp } from './conteudo-whatsapp';

export const metadata: Metadata = { title: 'WhatsApp' };

export default function PaginaWhatsApp() {
  return <ConteudoWhatsApp />;
}

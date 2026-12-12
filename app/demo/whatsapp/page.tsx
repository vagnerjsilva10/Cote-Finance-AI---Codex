import type { Metadata } from 'next';
import { WhatsAppDemo } from '@/components/demo/whatsapp-demo';

export const metadata: Metadata = { title: 'WhatsApp' };

export default function PaginaWhatsAppDemo() {
  return <WhatsAppDemo />;
}

import type { Metadata } from 'next';
import { LandingPage } from '@/components/landing/landing-page';

export const metadata: Metadata = {
  title: 'Cote Finance AI | Controle financeiro com IA e WhatsApp',
  description:
    'Anote gastos no app ou pelo WhatsApp, veja o mês organizado por categoria e tire dúvidas sobre o seu dinheiro com IA. Plano grátis sem cartão.',
};

export default function HomePage() {
  return <LandingPage />;
}

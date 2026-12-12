import type { Metadata } from 'next';
import { Bricolage_Grotesque, Instrument_Serif } from 'next/font/google';
import { LandingPage } from '@/components/landing/landing-page';

const display = Bricolage_Grotesque({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-display', display: 'swap' });
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: 'italic', variable: '--font-serif', display: 'swap' });

const TITULO = 'Cote Finance AI | Controle financeiro pelo WhatsApp, com IA';
const DESCRICAO =
  'Mande um áudio no WhatsApp e o gasto entra na categoria certa. Painel do mês, lembrete de contas e IA que responde com os seus números. Comece grátis.';

export const metadata: Metadata = {
  metadataBase: new URL('https://finance.cotejuros.com.br'),
  title: TITULO,
  description: DESCRICAO,
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Mande um áudio. Seu mês se organiza sozinho.',
    description: DESCRICAO,
    type: 'website',
    locale: 'pt_BR',
    siteName: 'Cote Finance AI',
    images: [{ url: '/img/landing/v2/depois.webp', width: 1536, height: 1024, alt: 'Mulher gravando um áudio no celular, relaxada no sofá' }],
  },
  twitter: { card: 'summary_large_image', title: 'Mande um áudio. Seu mês se organiza sozinho.', description: DESCRICAO },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Cote Finance AI',
  applicationCategory: 'FinanceApplication',
  operatingSystem: 'Web',
  inLanguage: 'pt-BR',
  description: DESCRICAO,
  publisher: { '@type': 'Organization', name: 'Cote Juros', url: 'https://www.cotejuros.com.br' },
  offers: [
    { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'BRL' },
    { '@type': 'Offer', name: 'Pro', price: '29', priceCurrency: 'BRL' },
    { '@type': 'Offer', name: 'Premium', price: '49', priceCurrency: 'BRL' },
  ],
};

export default function HomePage() {
  return (
    <div className={`${display.variable} ${serif.variable}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <LandingPage />
    </div>
  );
}

import type { Metadata } from 'next';
import { AppRaiz } from '@/components/app/app-raiz';

export const metadata: Metadata = {
  title: { default: 'Cote Finance AI', template: '%s | Cote Finance AI' },
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppRaiz>{children}</AppRaiz>;
}

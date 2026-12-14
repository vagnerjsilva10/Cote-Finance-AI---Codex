'use client';

import { LogoCoteFinance, Marca } from '@/components/brand/marca';
import Link from 'next/link';
import { Header } from '@/components/ui/premium-primitives';

type BlogHeaderProps = {
  activeItem?: 'blog' | 'help';
};

export function BlogHeader({ activeItem = 'blog' }: BlogHeaderProps) {
  const navItems = [
    { href: '/', label: 'Início', active: false },
    { href: '/blog', label: 'Blog', active: activeItem === 'blog' },
    { href: '/central-de-ajuda', label: 'Ajuda', active: activeItem === 'help' },
    { href: '/termos-de-uso', label: 'Termos', active: false },
    { href: '/politica-de-privacidade', label: 'Privacidade', active: false },
  ];

  return (
    <Header
      light
      logo={
        <Link href="/" className="flex items-center gap-4" aria-label="Cote Finance AI">
          <span className="hidden sm:inline-flex">
            <LogoCoteFinance tamanho={36} />
          </span>
          <span className="sm:hidden">
            <Marca tamanho={40} />
          </span>
        </Link>
      }
      navItems={navItems}
      actions={
        <>
          <Link href="/app" className="button-light-secondary px-4 py-2 text-sm font-semibold">
            Entrar
          </Link>
          <Link href="/signup" className="button-light-primary px-4 py-2 text-sm font-semibold">
            Começar grátis
          </Link>
        </>
      }
    />
  );
}

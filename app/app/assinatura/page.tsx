'use client';

import * as React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { SubscriptionPanel } from '@/components/billing/subscription-panel';

function AssinaturaContent() {
  const searchParams = useSearchParams();
  const workspaceId = searchParams.get('workspaceId');
  const checkoutPath = workspaceId ? `/app/checkout?workspaceId=${encodeURIComponent(workspaceId)}` : '/app/checkout';

  return <SubscriptionPanel workspaceId={workspaceId} checkoutPath={checkoutPath} />;
}

export default function AssinaturaPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <main className="mx-auto w-full max-w-6xl px-5 py-6 sm:px-8 lg:py-10">
        <div className="mb-8 flex items-center justify-between gap-4">
          <Link
            href="/app"
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="size-4" />
            Voltar ao painel
          </Link>
          <Link href="/" className="flex items-center">
            <Image
              src="/brand/cote-finance-ai-logo-black.svg"
              alt="Cote Finance AI"
              width={560}
              height={150}
              priority
              className="h-12 w-auto sm:h-14"
            />
          </Link>
        </div>
        <React.Suspense
          fallback={
            <div className="flex items-center gap-3 text-[var(--text-secondary)]">
              <Loader2 className="size-5 animate-spin" /> Carregando...
            </div>
          }
        >
          <AssinaturaContent />
        </React.Suspense>
      </main>
    </div>
  );
}

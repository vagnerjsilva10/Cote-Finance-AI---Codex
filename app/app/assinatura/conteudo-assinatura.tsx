'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { SubscriptionPanel } from '@/components/billing/subscription-panel';
import { useSessao } from '@/components/app/sessao/provedor-sessao';

/* A assinatura é da conta financeira ativa (ou da que vier em ?workspaceId=, como no retorno do checkout). */
export function ConteudoAssinatura() {
  const parametros = useSearchParams();
  const { workspaceAtivoId } = useSessao();
  const workspaceId = parametros.get('workspaceId') || workspaceAtivoId;
  const checkoutPath = workspaceId ? `/app/checkout?workspaceId=${encodeURIComponent(workspaceId)}` : '/app/checkout';

  if (!workspaceId) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center" role="status">
        <span className="size-10 animate-spin rounded-full border-4 border-[var(--primary)] border-t-transparent" aria-hidden="true" />
        <span className="sr-only">Carregando...</span>
      </div>
    );
  }

  return <SubscriptionPanel key={workspaceId} workspaceId={workspaceId} checkoutPath={checkoutPath} />;
}

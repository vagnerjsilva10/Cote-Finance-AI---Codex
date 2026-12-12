'use client';

import * as React from 'react';
import { getBillingAuthHeaders } from '@/lib/billing/client-auth';
import {
  TelaAssinatura,
  formatarDataAssinatura,
  type AvisoAssinatura,
  type ResumoAssinatura,
} from '@/components/telas/assinatura/tela-assinatura';

/* Busca e ações da assinatura (GET e POST /api/billing/subscription). O visual fica em TelaAssinatura, que também é
   usada no /demo com dados de exemplo. */

export type SubscriptionSummary = ResumoAssinatura;

export function SubscriptionPanel({
  workspaceId,
  checkoutPath,
  onChangePlan,
  onSummary,
}: {
  workspaceId?: string | null;
  /** Para onde vai o botão de assinar/mudar de plano. */
  checkoutPath?: string;
  onChangePlan?: () => void;
  /** Avisa o app quando o resumo é carregado (avisos de cobrança no sino). */
  onSummary?: (summary: SubscriptionSummary | null) => void;
}) {
  const [summary, setSummary] = React.useState<SubscriptionSummary | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [canceling, setCanceling] = React.useState(false);
  const [notice, setNotice] = React.useState<AvisoAssinatura | null>(null);
  const onSummaryRef = React.useRef(onSummary);
  onSummaryRef.current = onSummary;

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = await getBillingAuthHeaders(workspaceId);
      if (!headers) {
        setError('Entre na sua conta para ver a assinatura.');
        return;
      }
      const response = await fetch('/api/billing/subscription', { headers, cache: 'no-store' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof payload?.error === 'string' ? payload.error : 'Não foi possível carregar a assinatura.');
      }
      setSummary(payload as SubscriptionSummary);
      onSummaryRef.current?.(payload as SubscriptionSummary);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar a assinatura.');
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const result = new URLSearchParams(window.location.search).get('checkout');
    if (result === 'sucesso' || result === 'success') {
      setNotice({
        tom: 'success',
        text: 'Recebemos seu pedido. Assim que o Asaas confirmar, o plano é liberado nesta conta (costuma levar poucos instantes).',
      });
    } else if (result === 'aguardando') {
      setNotice({
        tom: 'info',
        text: 'Sua cobrança foi gerada. O link de pagamento também foi enviado para o seu e-mail pelo Asaas.',
      });
    } else if (result === 'cancelado' || result === 'expirado') {
      setNotice({ tom: 'info', text: 'O pagamento não foi concluído. Você pode tentar de novo quando quiser.' });
    }
  }, []);

  const goToCheckout = React.useCallback(() => {
    if (onChangePlan) {
      onChangePlan();
      return;
    }
    window.location.href = checkoutPath || '/app/checkout';
  }, [checkoutPath, onChangePlan]);

  const handleCancel = React.useCallback(async () => {
    if (!summary?.canCancel) return;
    const until = formatarDataAssinatura(summary.validUntil);
    setCanceling(true);
    setNotice(null);
    try {
      const headers = await getBillingAuthHeaders(workspaceId);
      if (!headers) throw new Error('Entre na sua conta para cancelar.');
      const response = await fetch('/api/billing/subscription', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'cancel' }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof payload?.error === 'string' ? payload.error : 'Não foi possível cancelar agora.');
      }
      setNotice({ tom: 'success', text: `Renovação cancelada. O plano continua ativo até ${until}.` });
      await load();
    } catch (cancelError) {
      setNotice({ tom: 'error', text: cancelError instanceof Error ? cancelError.message : 'Não foi possível cancelar agora.' });
    } finally {
      setCanceling(false);
    }
  }, [load, summary, workspaceId]);

  return (
    <TelaAssinatura
      resumo={summary}
      carregando={loading}
      erro={error}
      aviso={notice}
      cancelando={canceling}
      aoTentarDeNovo={() => void load()}
      aoAssinar={goToCheckout}
      aoCancelar={handleCancel}
    />
  );
}

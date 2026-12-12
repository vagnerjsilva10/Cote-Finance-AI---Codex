import 'server-only';

import { asaasRequest } from '@/lib/billing/asaas/client';
import { asaasCycle, type BillingInterval } from '@/lib/billing/asaas/rules';
import type { AsaasSubscriptionPayload } from '@/lib/billing/asaas/webhook-processor';

export type AsaasPaymentSummary = {
  id: string;
  status: string;
  value: number;
  dueDate: string;
  billingType: string;
  invoiceUrl: string | null;
  bankSlipUrl: string | null;
  paymentDate: string | null;
};

type AsaasList<T> = { data?: T[]; hasMore?: boolean };

/**
 * Assinatura por API (Pix ou boleto). Pix com pixAutomaticAuthorizationMode OPTIONAL: o cliente pode autorizar o
 * Pix Automático na 1ª cobrança; se não autorizar, recebe um Pix novo a cada ciclo.
 */
export async function createAsaasSubscription(params: {
  customerId: string;
  billingType: 'PIX' | 'BOLETO';
  value: number;
  nextDueDate: string;
  interval: BillingInterval;
  description: string;
  externalReference: string;
  successUrl: string | null;
}) {
  const body: Record<string, unknown> = {
    customer: params.customerId,
    billingType: params.billingType,
    value: params.value,
    nextDueDate: params.nextDueDate,
    cycle: asaasCycle(params.interval),
    description: params.description.slice(0, 500),
    externalReference: params.externalReference,
  };
  if (params.billingType === 'PIX') {
    body.pixAutomaticAuthorizationMode = 'OPTIONAL';
  }
  if (params.successUrl) {
    body.callback = { successUrl: params.successUrl, autoRedirect: true };
  }
  return asaasRequest<AsaasSubscriptionPayload>('/subscriptions', { method: 'POST', body });
}

export async function listSubscriptionPayments(subscriptionId: string, limit = 10): Promise<AsaasPaymentSummary[]> {
  const result = await asaasRequest<AsaasList<Record<string, unknown>>>(
    `/subscriptions/${encodeURIComponent(subscriptionId)}/payments`,
    { query: { limit } }
  );
  return (result.data ?? []).map((item) => ({
    id: String(item.id ?? ''),
    status: String(item.status ?? ''),
    value: Number(item.value ?? 0),
    dueDate: String(item.dueDate ?? ''),
    billingType: String(item.billingType ?? ''),
    invoiceUrl: typeof item.invoiceUrl === 'string' ? item.invoiceUrl : null,
    bankSlipUrl: typeof item.bankSlipUrl === 'string' ? item.bankSlipUrl : null,
    paymentDate: typeof item.paymentDate === 'string' ? item.paymentDate : null,
  }));
}

/** Remove a assinatura no Asaas (não gera novas cobranças). O acesso local continua até o fim do período. */
export async function deleteAsaasSubscription(subscriptionId: string) {
  return asaasRequest(`/subscriptions/${encodeURIComponent(subscriptionId)}`, { method: 'DELETE' });
}

/**
 * Assinatura criada por um checkout: o Asaas devolve checkoutSession na assinatura, mas não o externalReference.
 * Procura entre as assinaturas do cliente.
 */
export async function findSubscriptionByCheckout(
  checkoutId: string,
  customerId: string | null
): Promise<AsaasSubscriptionPayload | null> {
  if (!customerId) return null;
  const result = await asaasRequest<AsaasList<AsaasSubscriptionPayload>>('/subscriptions', {
    query: { customer: customerId, limit: 20 },
  });
  return (result.data ?? []).find((item) => item.checkoutSession === checkoutId) ?? null;
}

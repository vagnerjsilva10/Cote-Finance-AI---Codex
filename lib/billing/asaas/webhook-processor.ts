/*
 * Processamento dos eventos do webhook do Asaas. Sem dependência de banco ou rede: recebe um "store"
 * (Prisma em produção, memória nos testes) e os efeitos externos (Meta CAPI, consulta ao Asaas).
 *
 * Fluxo da rota: valida o token -> grava o evento (id único = idempotência) -> responde 200 -> processa.
 */

import {
  effectOfEvent,
  endOfDaySaoPaulo,
  normalizeInterval,
  normalizeMethod,
  normalizePaidPlan,
  paymentStatusFromEvent,
  periodEndAfterPayment,
  todayInSaoPaulo,
  tokenMatches,
  type BillingInterval,
  type BillingMethod,
  type PaidPlan,
} from './rules';

export const ASAAS_PROVIDER = 'asaas';

export type AsaasPaymentPayload = {
  id: string;
  customer?: string | null;
  subscription?: string | null;
  checkoutSession?: string | null;
  value?: number | null;
  dueDate?: string | null;
  billingType?: string | null;
  status?: string | null;
  invoiceUrl?: string | null;
  bankSlipUrl?: string | null;
  paymentDate?: string | null;
  confirmedDate?: string | null;
  clientPaymentDate?: string | null;
};

export type AsaasSubscriptionPayload = {
  id: string;
  customer?: string | null;
  nextDueDate?: string | null;
  status?: string | null;
  cycle?: string | null;
  billingType?: string | null;
  value?: number | null;
  checkoutSession?: string | null;
  externalReference?: string | null;
  deleted?: boolean | null;
};

export type AsaasCheckoutPayload = {
  id: string;
  status?: string | null;
  customer?: string | null;
  subscription?: { cycle?: string | null; nextDueDate?: string | null } | null;
};

export type AsaasWebhookPayload = {
  id: string;
  event: string;
  dateCreated?: string | null;
  payment?: AsaasPaymentPayload | null;
  subscription?: AsaasSubscriptionPayload | null;
  checkout?: AsaasCheckoutPayload | null;
};

export type StoredSubscription = {
  workspaceId: string;
  plan: string;
  status: string;
  currentPeriodEnd: Date | null;
  trialEndsAt: Date | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: Date | null;
  pastDueSince: Date | null;
  provider: string | null;
  providerCustomerId: string | null;
  providerSubscriptionId: string | null;
  billingType: string | null;
  billingInterval: string | null;
  lastInvoiceUrl: string | null;
};

export type SubscriptionPatch = Partial<Omit<StoredSubscription, 'workspaceId'>>;

export type StoredCheckout = {
  id: string;
  kind: 'CHECKOUT' | 'SUBSCRIPTION';
  workspaceId: string;
  userId: string;
  plan: PaidPlan;
  billingInterval: BillingInterval;
  billingType: BillingMethod;
  amount: number;
  trialDays: number;
  status: string;
  providerSubscriptionId: string | null;
  createdAt: Date;
};

export type StoredPayment = {
  providerPaymentId: string;
  workspaceId: string;
  providerSubscriptionId: string | null;
  status: string;
  billingType: string | null;
  value: number;
  dueDate: Date | null;
  paidAt: Date | null;
  invoiceUrl: string | null;
  bankSlipUrl: string | null;
};

export interface BillingStore {
  /** Grava o evento. inserted=false quando o id já existia; processed indica se já foi processado com sucesso. */
  recordEvent(input: { eventId: string; eventType: string; payload: unknown }): Promise<{ inserted: boolean; processed: boolean }>;
  markEventProcessed(eventId: string, error: string | null): Promise<void>;
  findCheckoutById(id: string): Promise<StoredCheckout | null>;
  findCheckoutBySubscriptionId(subscriptionId: string): Promise<StoredCheckout | null>;
  updateCheckout(id: string, patch: { status?: string; providerSubscriptionId?: string | null; paidAt?: Date | null }): Promise<void>;
  findSubscriptionByWorkspace(workspaceId: string): Promise<StoredSubscription | null>;
  findSubscriptionByProviderId(providerSubscriptionId: string): Promise<StoredSubscription | null>;
  saveSubscription(workspaceId: string, patch: SubscriptionPatch): Promise<void>;
  findPayment(providerPaymentId: string): Promise<StoredPayment | null>;
  savePayment(payment: StoredPayment): Promise<void>;
  /** Existe outro pagamento pago (CONFIRMED/RECEIVED) neste workspace, além deste? */
  hasOtherPaidPayment(workspaceId: string, exceptProviderPaymentId: string): Promise<boolean>;
  logWorkspaceEvent(workspaceId: string, type: string, payload: Record<string, unknown>): Promise<void>;
}

export interface BillingEffects {
  now(): Date;
  /** Evento Purchase na Meta CAPI (primeiro pagamento do workspace). */
  sendPurchase(input: { workspaceId: string; userId: string | null; value: number; plan: PaidPlan; eventId: string }): Promise<void>;
  /** Procura no Asaas a assinatura criada por um checkout (opcional). */
  findSubscriptionByCheckout?(checkoutId: string, customerId: string | null): Promise<AsaasSubscriptionPayload | null>;
}

export type ProcessOutcome = 'processed' | 'ignored';

const PAID_STATUSES = new Set(['CONFIRMED', 'RECEIVED']);
const PAYMENT_STATUS_RANK: Record<string, number> = {
  PENDING: 0,
  OVERDUE: 1,
  REFUSED: 1,
  CONFIRMED: 2,
  RECEIVED: 3,
  REFUNDED: 4,
  CHARGEBACK: 4,
  DELETED: 4,
};

/** Não deixa um evento atrasado (ex.: PAYMENT_CREATED depois do RECEIVED) rebaixar o status do pagamento. */
export function mergePaymentStatus(previous: string | null | undefined, next: string): string {
  if (!previous) return next;
  const prevRank = PAYMENT_STATUS_RANK[previous] ?? 0;
  const nextRank = PAYMENT_STATUS_RANK[next] ?? 0;
  return nextRank >= prevRank ? next : previous;
}

function ymdFromAsaasDate(value: string | null | undefined): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value || ''));
  return match ? match[1] : null;
}

function dateOrNull(value: string | null | undefined): Date | null {
  const ymd = ymdFromAsaasDate(value);
  return ymd ? endOfDaySaoPaulo(ymd) : null;
}

function maxDate(a: Date | null, b: Date | null): Date | null {
  if (!a) return b;
  if (!b) return a;
  return a.getTime() >= b.getTime() ? a : b;
}

type Target = {
  workspaceId: string;
  checkout: StoredCheckout | null;
  current: StoredSubscription | null;
};

async function resolveTarget(store: BillingStore, payload: AsaasWebhookPayload): Promise<Target | null> {
  const checkoutId = payload.payment?.checkoutSession || payload.subscription?.checkoutSession || payload.checkout?.id || null;
  const subscriptionId = payload.payment?.subscription || payload.subscription?.id || null;

  let checkout: StoredCheckout | null = null;
  if (checkoutId) checkout = await store.findCheckoutById(checkoutId);
  if (!checkout && subscriptionId) {
    checkout = (await store.findCheckoutBySubscriptionId(subscriptionId)) || (await store.findCheckoutById(subscriptionId));
  }

  if (checkout) {
    const current = await store.findSubscriptionByWorkspace(checkout.workspaceId);
    return { workspaceId: checkout.workspaceId, checkout, current };
  }

  if (subscriptionId) {
    const current = await store.findSubscriptionByProviderId(subscriptionId);
    if (current) return { workspaceId: current.workspaceId, checkout: null, current };
  }

  return null;
}

/** O evento se refere à assinatura que está ligada ao workspace agora (ou a nenhuma ainda)? */
function belongsToCurrent(target: Target, subscriptionId: string | null | undefined) {
  if (!subscriptionId) return true;
  const linked = target.current?.providerSubscriptionId;
  if (!linked) return true;
  return linked === subscriptionId;
}

async function recordPayment(
  store: BillingStore,
  workspaceId: string,
  payment: AsaasPaymentPayload,
  status: string,
  now: Date
): Promise<{ wasPaidBefore: boolean; mergedStatus: string }> {
  const existing = await store.findPayment(payment.id);
  const mergedStatus = mergePaymentStatus(existing?.status, status);
  const paidAt = PAID_STATUSES.has(mergedStatus)
    ? existing?.paidAt ?? dateOrNull(payment.paymentDate || payment.confirmedDate || payment.clientPaymentDate) ?? now
    : existing?.paidAt ?? null;

  await store.savePayment({
    providerPaymentId: payment.id,
    workspaceId,
    providerSubscriptionId: payment.subscription ?? existing?.providerSubscriptionId ?? null,
    status: mergedStatus,
    billingType: payment.billingType ?? existing?.billingType ?? null,
    value: typeof payment.value === 'number' ? payment.value : existing?.value ?? 0,
    dueDate: dateOrNull(payment.dueDate) ?? existing?.dueDate ?? null,
    paidAt,
    invoiceUrl: payment.invoiceUrl ?? existing?.invoiceUrl ?? null,
    bankSlipUrl: payment.bankSlipUrl ?? existing?.bankSlipUrl ?? null,
  });

  return { wasPaidBefore: Boolean(existing && PAID_STATUSES.has(existing.status)), mergedStatus };
}

async function startTrialFromCheckout(
  store: BillingStore,
  checkout: StoredCheckout,
  current: StoredSubscription | null,
  params: { subscriptionId: string | null; customerId: string | null; nextDueDate: string | null; now: Date }
) {
  if (checkout.trialDays <= 0) return false;
  // Pagamento já confirmado (eventos fora de ordem): não volta para teste.
  if (current && current.status === 'ACTIVE' && current.providerSubscriptionId && current.providerSubscriptionId === params.subscriptionId) {
    return false;
  }
  const trialEnd =
    (params.nextDueDate ? endOfDaySaoPaulo(params.nextDueDate) : null) ??
    new Date(checkout.createdAt.getTime() + checkout.trialDays * 86_400_000);

  await store.saveSubscription(checkout.workspaceId, {
    plan: checkout.plan,
    status: 'TRIALING',
    provider: ASAAS_PROVIDER,
    providerCustomerId: params.customerId ?? current?.providerCustomerId ?? null,
    providerSubscriptionId: params.subscriptionId ?? null,
    billingType: checkout.billingType,
    billingInterval: checkout.billingInterval,
    trialEndsAt: trialEnd,
    currentPeriodEnd: trialEnd,
    cancelAtPeriodEnd: false,
    canceledAt: null,
    pastDueSince: null,
  });
  await store.logWorkspaceEvent(checkout.workspaceId, 'billing.trial.started', {
    plan: checkout.plan,
    trialEndsAt: trialEnd.toISOString(),
    checkoutId: checkout.id,
  });
  return true;
}

export async function processAsaasEvent(
  payload: AsaasWebhookPayload,
  store: BillingStore,
  effects: BillingEffects
): Promise<ProcessOutcome> {
  const effect = effectOfEvent(payload.event);
  const now = effects.now();
  if (effect === 'ignore') return 'ignored';

  // ----- Checkout (cartão pelo Asaas Checkout) -----
  if (effect === 'checkout_paid' || effect === 'checkout_closed') {
    const checkoutPayload = payload.checkout;
    if (!checkoutPayload?.id) return 'ignored';
    const checkout = await store.findCheckoutById(checkoutPayload.id);
    if (!checkout) return 'ignored';

    if (effect === 'checkout_closed') {
      if (checkout.status === 'PENDING') {
        await store.updateCheckout(checkout.id, {
          status: String(payload.event).toUpperCase() === 'CHECKOUT_EXPIRED' ? 'EXPIRED' : 'CANCELED',
        });
      }
      return 'processed';
    }

    let subscriptionId = checkout.providerSubscriptionId;
    let nextDueDate = ymdFromAsaasDate(checkoutPayload.subscription?.nextDueDate);
    if (!subscriptionId && effects.findSubscriptionByCheckout) {
      const found = await effects.findSubscriptionByCheckout(checkout.id, checkoutPayload.customer ?? null).catch(() => null);
      if (found?.id) {
        subscriptionId = found.id;
        nextDueDate = ymdFromAsaasDate(found.nextDueDate) ?? nextDueDate;
      }
    }

    await store.updateCheckout(checkout.id, {
      status: 'PAID',
      paidAt: now,
      providerSubscriptionId: subscriptionId ?? null,
    });

    const current = await store.findSubscriptionByWorkspace(checkout.workspaceId);
    await startTrialFromCheckout(store, checkout, current, {
      subscriptionId: subscriptionId ?? null,
      customerId: checkoutPayload.customer ?? null,
      nextDueDate,
      now,
    });

    if (subscriptionId && current && !current.providerSubscriptionId && checkout.trialDays <= 0) {
      // Liga a assinatura ao workspace; o status muda quando a cobrança for confirmada.
      await store.saveSubscription(checkout.workspaceId, { providerSubscriptionId: subscriptionId });
    }

    await store.logWorkspaceEvent(checkout.workspaceId, 'billing.checkout.paid', {
      checkoutId: checkout.id,
      subscriptionId: subscriptionId ?? null,
      plan: checkout.plan,
    });
    return 'processed';
  }

  if (effect === 'subscription_created') {
    const subscription = payload.subscription;
    if (!subscription?.id) return 'ignored';
    const checkout =
      (subscription.checkoutSession ? await store.findCheckoutById(subscription.checkoutSession) : null) ||
      (await store.findCheckoutBySubscriptionId(subscription.id)) ||
      (await store.findCheckoutById(subscription.id));
    if (!checkout) return 'ignored';

    if (checkout.providerSubscriptionId !== subscription.id) {
      await store.updateCheckout(checkout.id, { providerSubscriptionId: subscription.id });
    }

    // Checkout com teste grátis: a assinatura só existe depois que o cliente concluiu o checkout.
    if (checkout.kind === 'CHECKOUT') {
      const current = await store.findSubscriptionByWorkspace(checkout.workspaceId);
      await startTrialFromCheckout(store, { ...checkout, providerSubscriptionId: subscription.id }, current, {
        subscriptionId: subscription.id,
        customerId: subscription.customer ?? null,
        nextDueDate: ymdFromAsaasDate(subscription.nextDueDate),
        now,
      });
    }
    return 'processed';
  }

  // ----- Eventos de cobrança e de assinatura -----
  const target = await resolveTarget(store, payload);
  if (!target) return 'ignored';
  const { workspaceId, checkout, current } = target;
  const payment = payload.payment ?? null;

  if (effect === 'payment_created') {
    if (!payment?.id) return 'ignored';
    await recordPayment(store, workspaceId, payment, 'PENDING', now);
    if (belongsToCurrent(target, payment.subscription) && payment.invoiceUrl && current?.provider === ASAAS_PROVIDER) {
      await store.saveSubscription(workspaceId, { lastInvoiceUrl: payment.invoiceUrl });
    }
    return 'processed';
  }

  if (effect === 'paid') {
    if (!payment?.id) return 'ignored';
    const plan = checkout?.plan ?? normalizePaidPlan(current?.plan);
    if (!plan) return 'ignored';
    const interval: BillingInterval =
      checkout?.billingInterval ?? normalizeInterval(current?.billingInterval) ?? 'MONTHLY';
    const dueYmd = ymdFromAsaasDate(payment.dueDate) ?? todayInSaoPaulo(now);
    const periodEnd = periodEndAfterPayment(dueYmd, interval);

    const subscriptionId = payment.subscription ?? checkout?.providerSubscriptionId ?? current?.providerSubscriptionId ?? null;
    const sameSubscription = Boolean(
      current?.providerSubscriptionId && subscriptionId && current.providerSubscriptionId === subscriptionId
    );
    // Cobrança de uma assinatura antiga (já trocada por outra): só registra o pagamento.
    if (current?.providerSubscriptionId && subscriptionId && !sameSubscription && !checkout) {
      await recordPayment(store, workspaceId, payment, paymentStatusFromEvent(payload.event), now);
      return 'processed';
    }

    const keepPeriod = sameSubscription && current?.status !== 'CANCELED' ? current?.currentPeriodEnd ?? null : null;
    const { wasPaidBefore } = await recordPayment(store, workspaceId, payment, paymentStatusFromEvent(payload.event), now);

    await store.saveSubscription(workspaceId, {
      plan,
      status: 'ACTIVE',
      provider: ASAAS_PROVIDER,
      providerCustomerId: payment.customer ?? current?.providerCustomerId ?? null,
      providerSubscriptionId: subscriptionId,
      billingType: normalizeMethod(payment.billingType) ?? checkout?.billingType ?? current?.billingType ?? null,
      billingInterval: interval,
      currentPeriodEnd: maxDate(keepPeriod, periodEnd),
      cancelAtPeriodEnd: sameSubscription ? Boolean(current?.cancelAtPeriodEnd) : false,
      canceledAt: sameSubscription ? current?.canceledAt ?? null : null,
      pastDueSince: null,
      lastInvoiceUrl: payment.invoiceUrl ?? current?.lastInvoiceUrl ?? null,
    });

    if (checkout && checkout.status !== 'PAID') {
      await store.updateCheckout(checkout.id, { status: 'PAID', paidAt: now, providerSubscriptionId: subscriptionId });
    }

    if (!wasPaidBefore) {
      const hadPaidBefore = await store.hasOtherPaidPayment(workspaceId, payment.id);
      if (!hadPaidBefore) {
        await effects
          .sendPurchase({
            workspaceId,
            userId: checkout?.userId ?? null,
            value: typeof payment.value === 'number' ? payment.value : checkout?.amount ?? 0,
            plan,
            eventId: payment.id,
          })
          .catch(() => undefined);
      }
      await store.logWorkspaceEvent(workspaceId, 'billing.payment.confirmed', {
        paymentId: payment.id,
        subscriptionId,
        plan,
        value: typeof payment.value === 'number' ? payment.value : null,
        firstPayment: !hadPaidBefore,
      });
    }
    return 'processed';
  }

  if (effect === 'overdue') {
    if (payment?.id) {
      await recordPayment(store, workspaceId, payment, paymentStatusFromEvent(payload.event), now);
    }
    if (!current || !belongsToCurrent(target, payment?.subscription)) return 'processed';
    if (current.status === 'CANCELED') return 'processed';

    const dueEnd = dateOrNull(payment?.dueDate) ?? now;
    await store.saveSubscription(workspaceId, {
      status: 'PAST_DUE',
      pastDueSince: current.pastDueSince ?? dueEnd,
      lastInvoiceUrl: payment?.invoiceUrl ?? current.lastInvoiceUrl,
    });
    await store.logWorkspaceEvent(workspaceId, 'billing.payment.overdue', {
      paymentId: payment?.id ?? null,
      event: payload.event,
    });
    return 'processed';
  }

  if (effect === 'refunded') {
    if (payment?.id) {
      await recordPayment(store, workspaceId, payment, paymentStatusFromEvent(payload.event), now);
    }
    if (!current || !belongsToCurrent(target, payment?.subscription)) return 'processed';
    // Estorno ou contestação: revoga o acesso na hora.
    await store.saveSubscription(workspaceId, {
      status: 'CANCELED',
      currentPeriodEnd: now,
      cancelAtPeriodEnd: false,
      canceledAt: now,
    });
    await store.logWorkspaceEvent(workspaceId, 'billing.payment.refunded', {
      paymentId: payment?.id ?? null,
      event: payload.event,
    });
    return 'processed';
  }

  if (effect === 'subscription_canceled') {
    const subscriptionId = payload.subscription?.id ?? null;
    if (!current || !subscriptionId || current.providerSubscriptionId !== subscriptionId) return 'ignored';
    // Vale até o fim do período já pago (ou do teste); depois o entitlement devolve FREE.
    await store.saveSubscription(workspaceId, {
      status: 'CANCELED',
      cancelAtPeriodEnd: true,
      canceledAt: current.canceledAt ?? now,
    });
    await store.logWorkspaceEvent(workspaceId, 'billing.subscription.canceled', {
      subscriptionId,
      event: payload.event,
      accessUntil: current.currentPeriodEnd ? current.currentPeriodEnd.toISOString() : null,
    });
    return 'processed';
  }

  return 'ignored';
}

export type WebhookHttpResult = {
  status: number;
  body: Record<string, unknown>;
  /** Trabalho a fazer depois de responder (a rota chama dentro de after()). */
  process?: () => Promise<ProcessOutcome | 'failed'>;
};

/**
 * Entrada HTTP do webhook: autentica, grava o evento e devolve a resposta imediata + o processamento.
 * Token ausente no ambiente = recusa (fail-closed).
 */
export async function handleAsaasWebhook(input: {
  token: string | null;
  expectedToken: string | null | undefined;
  rawBody: string;
  store: BillingStore;
  effects: BillingEffects;
}): Promise<WebhookHttpResult> {
  if (!String(input.expectedToken || '').trim()) {
    return { status: 503, body: { error: 'Webhook do Asaas não configurado.' } };
  }
  if (!tokenMatches(input.token, input.expectedToken)) {
    return { status: 401, body: { error: 'Token inválido.' } };
  }

  let payload: AsaasWebhookPayload;
  try {
    payload = JSON.parse(input.rawBody) as AsaasWebhookPayload;
  } catch {
    return { status: 400, body: { error: 'JSON inválido.' } };
  }

  const eventId = typeof payload?.id === 'string' ? payload.id.trim() : '';
  const eventType = typeof payload?.event === 'string' ? payload.event.trim() : '';
  if (!eventId || !eventType) {
    return { status: 400, body: { error: 'Evento sem id ou tipo.' } };
  }

  const recorded = await input.store.recordEvent({ eventId, eventType, payload });
  if (!recorded.inserted && recorded.processed) {
    return { status: 200, body: { received: true, duplicate: true } };
  }

  return {
    status: 200,
    body: { received: true },
    process: async () => {
      try {
        const outcome = await processAsaasEvent(payload, input.store, input.effects);
        await input.store.markEventProcessed(eventId, null);
        return outcome;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await input.store.markEventProcessed(eventId, message.slice(0, 500)).catch(() => undefined);
        return 'failed';
      }
    },
  };
}


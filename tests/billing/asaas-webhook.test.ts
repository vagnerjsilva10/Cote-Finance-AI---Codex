import test from 'node:test';
import assert from 'node:assert/strict';

import {
  handleAsaasWebhook,
  processAsaasEvent,
  type BillingEffects,
  type BillingStore,
  type StoredCheckout,
  type StoredPayment,
  type StoredSubscription,
  type SubscriptionPatch,
} from '../../lib/billing/asaas/webhook-processor';
import { resolveEntitlement } from '../../lib/billing/entitlement-core';
import { addCycleYmd, effectOfEvent, endOfDaySaoPaulo, firstDueDate, publicHttpsBase, tokenMatches } from '../../lib/billing/asaas/rules';

const TOKEN = 'token-do-webhook';
const NOW = new Date('2026-12-12T15:00:00.000Z');
const WORKSPACE = 'ws-1';

class MemoryStore implements BillingStore {
  events = new Map<string, { processed: boolean; error: string | null }>();
  checkouts = new Map<string, StoredCheckout>();
  subscriptions = new Map<string, StoredSubscription>();
  payments = new Map<string, StoredPayment>();
  logs: Array<{ workspaceId: string; type: string }> = [];

  async recordEvent(input: { eventId: string }) {
    const existing = this.events.get(input.eventId);
    if (existing) return { inserted: false, processed: existing.processed };
    this.events.set(input.eventId, { processed: false, error: null });
    return { inserted: true, processed: false };
  }
  async markEventProcessed(eventId: string, error: string | null) {
    this.events.set(eventId, { processed: !error, error });
  }
  async findCheckoutById(id: string) {
    return this.checkouts.get(id) ?? null;
  }
  async findCheckoutBySubscriptionId(subscriptionId: string) {
    return [...this.checkouts.values()].find((item) => item.providerSubscriptionId === subscriptionId) ?? null;
  }
  async updateCheckout(id: string, patch: { status?: string; providerSubscriptionId?: string | null }) {
    const current = this.checkouts.get(id);
    if (!current) return;
    this.checkouts.set(id, {
      ...current,
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.providerSubscriptionId !== undefined ? { providerSubscriptionId: patch.providerSubscriptionId } : {}),
    });
  }
  async findSubscriptionByWorkspace(workspaceId: string) {
    return this.subscriptions.get(workspaceId) ?? null;
  }
  async findSubscriptionByProviderId(providerSubscriptionId: string) {
    return [...this.subscriptions.values()].find((item) => item.providerSubscriptionId === providerSubscriptionId) ?? null;
  }
  async saveSubscription(workspaceId: string, patch: SubscriptionPatch) {
    const base: StoredSubscription = this.subscriptions.get(workspaceId) ?? {
      workspaceId,
      plan: 'FREE',
      status: 'ACTIVE',
      currentPeriodEnd: null,
      trialEndsAt: null,
      cancelAtPeriodEnd: false,
      canceledAt: null,
      pastDueSince: null,
      provider: null,
      providerCustomerId: null,
      providerSubscriptionId: null,
      billingType: null,
      billingInterval: null,
      lastInvoiceUrl: null,
    };
    const next = { ...base } as StoredSubscription;
    for (const [key, value] of Object.entries(patch)) {
      if (value !== undefined) (next as Record<string, unknown>)[key] = value;
    }
    this.subscriptions.set(workspaceId, next);
  }
  async findPayment(id: string) {
    return this.payments.get(id) ?? null;
  }
  async savePayment(payment: StoredPayment) {
    this.payments.set(payment.providerPaymentId, payment);
  }
  async hasOtherPaidPayment(workspaceId: string, exceptId: string) {
    return [...this.payments.values()].some(
      (item) => item.workspaceId === workspaceId && item.providerPaymentId !== exceptId && ['CONFIRMED', 'RECEIVED'].includes(item.status)
    );
  }
  async logWorkspaceEvent(workspaceId: string, type: string) {
    this.logs.push({ workspaceId, type });
  }
}

function makeEffects(now = NOW) {
  const purchases: Array<{ eventId: string; value: number }> = [];
  const effects: BillingEffects = {
    now: () => now,
    sendPurchase: async (input) => {
      purchases.push({ eventId: input.eventId, value: input.value });
    },
    findSubscriptionByCheckout: async () => ({ id: 'sub_card', nextDueDate: '2026-12-15' }),
  };
  return { effects, purchases };
}

function seedCheckout(store: MemoryStore, overrides: Partial<StoredCheckout> = {}) {
  const checkout: StoredCheckout = {
    id: 'chk_1',
    kind: 'CHECKOUT',
    workspaceId: WORKSPACE,
    userId: 'user-1',
    plan: 'PRO',
    billingInterval: 'MONTHLY',
    billingType: 'CREDIT_CARD',
    amount: 29,
    trialDays: 3,
    status: 'PENDING',
    providerSubscriptionId: null,
    createdAt: new Date('2026-12-12T12:00:00.000Z'),
    ...overrides,
  };
  store.checkouts.set(checkout.id, checkout);
  return checkout;
}

function seedPixSubscription(store: MemoryStore) {
  return seedCheckout(store, {
    id: 'sub_pix',
    kind: 'SUBSCRIPTION',
    billingType: 'PIX',
    trialDays: 0,
    providerSubscriptionId: 'sub_pix',
  });
}

async function deliver(store: MemoryStore, effects: BillingEffects, payload: Record<string, unknown>, token: string | null = TOKEN) {
  const result = await handleAsaasWebhook({
    token,
    expectedToken: TOKEN,
    rawBody: JSON.stringify(payload),
    store,
    effects,
  });
  const outcome = result.process ? await result.process() : null;
  return { ...result, outcome };
}

function paymentEvent(id: string, event: string, payment: Record<string, unknown>) {
  return { id, event, dateCreated: '2026-12-12 12:00:00', payment };
}

test('token errado ou ausente = 401; sem token configurado = 503', async () => {
  const store = new MemoryStore();
  const { effects } = makeEffects();
  const wrong = await deliver(store, effects, { id: 'evt_1', event: 'PAYMENT_RECEIVED' }, 'outro-token');
  assert.equal(wrong.status, 401);
  assert.equal(store.events.size, 0, 'nada é gravado sem autenticação');

  const missing = await deliver(store, effects, { id: 'evt_1', event: 'PAYMENT_RECEIVED' }, null);
  assert.equal(missing.status, 401);

  const unconfigured = await handleAsaasWebhook({ token: TOKEN, expectedToken: '', rawBody: '{}', store, effects });
  assert.equal(unconfigured.status, 503);

  assert.equal(tokenMatches(TOKEN, TOKEN), true);
  assert.equal(tokenMatches(`${TOKEN}x`, TOKEN), false);
});

test('JSON inválido ou evento sem id = 400', async () => {
  const store = new MemoryStore();
  const { effects } = makeEffects();
  const invalid = await handleAsaasWebhook({ token: TOKEN, expectedToken: TOKEN, rawBody: '{nao-json', store, effects });
  assert.equal(invalid.status, 400);
  const noId = await deliver(store, effects, { event: 'PAYMENT_RECEIVED' });
  assert.equal(noId.status, 400);
});

test('idempotência: o mesmo evento entregue duas vezes é processado uma vez só', async () => {
  const store = new MemoryStore();
  seedPixSubscription(store);
  const { effects, purchases } = makeEffects();
  const event = paymentEvent('evt_pago', 'PAYMENT_RECEIVED', {
    id: 'pay_1',
    subscription: 'sub_pix',
    value: 29,
    dueDate: '2026-12-12',
    billingType: 'PIX',
    customer: 'cus_1',
  });

  const first = await deliver(store, effects, event);
  assert.equal(first.status, 200);
  assert.equal(first.outcome, 'processed');

  const second = await deliver(store, effects, event);
  assert.equal(second.status, 200);
  assert.deepEqual(second.body, { received: true, duplicate: true });
  assert.equal(second.process, undefined);
  assert.equal(purchases.length, 1, 'Purchase enviado uma vez');
  assert.equal(store.logs.filter((item) => item.type === 'billing.payment.confirmed').length, 1);
});

test('evento que falhou no processamento é reprocessado na nova entrega', async () => {
  const store = new MemoryStore();
  seedPixSubscription(store);
  const { effects } = makeEffects();
  const original = store.savePayment.bind(store);
  let fail = true;
  store.savePayment = async (payment) => {
    if (fail) throw new Error('banco fora');
    return original(payment);
  };
  const event = paymentEvent('evt_retry', 'PAYMENT_RECEIVED', { id: 'pay_r', subscription: 'sub_pix', value: 29, dueDate: '2026-12-12' });
  const first = await deliver(store, effects, event);
  assert.equal(first.outcome, 'failed');
  assert.equal(store.events.get('evt_retry')?.processed, false);

  fail = false;
  const second = await deliver(store, effects, event);
  assert.equal(second.outcome, 'processed');
  assert.equal(store.subscriptions.get(WORKSPACE)?.status, 'ACTIVE');
});

test('Pix/boleto: PAYMENT_RECEIVED ativa e avança o período; Purchase só no primeiro pagamento', async () => {
  const store = new MemoryStore();
  seedPixSubscription(store);
  const { effects, purchases } = makeEffects();

  await deliver(store, effects, paymentEvent('evt_a', 'PAYMENT_CREATED', {
    id: 'pay_1', subscription: 'sub_pix', value: 29, dueDate: '2026-12-12', billingType: 'PIX', invoiceUrl: 'https://asaas/i/1',
  }));
  assert.equal(store.payments.get('pay_1')?.status, 'PENDING');

  await deliver(store, effects, paymentEvent('evt_b', 'PAYMENT_RECEIVED', {
    id: 'pay_1', subscription: 'sub_pix', value: 29, dueDate: '2026-12-12', billingType: 'PIX', customer: 'cus_1',
  }));
  const sub = store.subscriptions.get(WORKSPACE)!;
  assert.equal(sub.status, 'ACTIVE');
  assert.equal(sub.plan, 'PRO');
  assert.equal(sub.provider, 'asaas');
  assert.equal(sub.providerSubscriptionId, 'sub_pix');
  assert.equal(sub.currentPeriodEnd?.toISOString(), endOfDaySaoPaulo('2027-01-12')?.toISOString());
  assert.equal(store.checkouts.get('sub_pix')?.status, 'PAID');
  assert.deepEqual(purchases, [{ eventId: 'pay_1', value: 29 }]);

  // Renovação: avança mais um ciclo e não manda Purchase de novo.
  await deliver(store, effects, paymentEvent('evt_c', 'PAYMENT_RECEIVED', {
    id: 'pay_2', subscription: 'sub_pix', value: 29, dueDate: '2027-01-12', billingType: 'PIX',
  }));
  assert.equal(store.subscriptions.get(WORKSPACE)?.currentPeriodEnd?.toISOString(), endOfDaySaoPaulo('2027-02-12')?.toISOString());
  assert.equal(purchases.length, 1);
});

test('PAYMENT_CREATED atrasado não rebaixa um pagamento já recebido', async () => {
  const store = new MemoryStore();
  seedPixSubscription(store);
  const { effects } = makeEffects();
  await deliver(store, effects, paymentEvent('evt_1', 'PAYMENT_RECEIVED', { id: 'pay_1', subscription: 'sub_pix', value: 29, dueDate: '2026-12-12' }));
  await deliver(store, effects, paymentEvent('evt_2', 'PAYMENT_UPDATED', { id: 'pay_1', subscription: 'sub_pix', value: 29, dueDate: '2026-12-12' }));
  assert.equal(store.payments.get('pay_1')?.status, 'RECEIVED');
});

test('cartão com teste: CHECKOUT_PAID liga a assinatura e inicia o teste; 1ª cobrança ativa', async () => {
  const store = new MemoryStore();
  seedCheckout(store);
  const { effects, purchases } = makeEffects();

  await deliver(store, effects, {
    id: 'evt_chk',
    event: 'CHECKOUT_PAID',
    checkout: { id: 'chk_1', status: 'PAID', customer: 'cus_1' },
  });
  let sub = store.subscriptions.get(WORKSPACE)!;
  assert.equal(sub.status, 'TRIALING');
  assert.equal(sub.providerSubscriptionId, 'sub_card');
  assert.equal(sub.trialEndsAt?.toISOString(), endOfDaySaoPaulo('2026-12-15')?.toISOString());
  assert.equal(store.checkouts.get('chk_1')?.status, 'PAID');
  assert.equal(resolveEntitlement(sub, NOW).inTrial, true);
  assert.equal(purchases.length, 0, 'teste grátis não é compra');

  await deliver(store, effects, paymentEvent('evt_pay', 'PAYMENT_CONFIRMED', {
    id: 'pay_card_1', subscription: 'sub_card', checkoutSession: 'chk_1', value: 29, dueDate: '2026-12-15', billingType: 'CREDIT_CARD',
  }));
  sub = store.subscriptions.get(WORKSPACE)!;
  assert.equal(sub.status, 'ACTIVE');
  assert.equal(sub.billingType, 'CREDIT_CARD');
  assert.equal(sub.currentPeriodEnd?.toISOString(), endOfDaySaoPaulo('2027-01-15')?.toISOString());
  assert.equal(purchases.length, 1);
});

test('SUBSCRIPTION_CREATED com checkoutSession liga a assinatura ao workspace', async () => {
  const store = new MemoryStore();
  seedCheckout(store);
  const { effects } = makeEffects();
  await deliver(store, effects, {
    id: 'evt_sub',
    event: 'SUBSCRIPTION_CREATED',
    subscription: { id: 'sub_x', checkoutSession: 'chk_1', nextDueDate: '2026-12-15', customer: 'cus_1' },
  });
  assert.equal(store.checkouts.get('chk_1')?.providerSubscriptionId, 'sub_x');
  assert.equal(store.subscriptions.get(WORKSPACE)?.providerSubscriptionId, 'sub_x');
  assert.equal(store.subscriptions.get(WORKSPACE)?.status, 'TRIALING');
});

test('CHECKOUT_EXPIRED marca o checkout como expirado sem mexer na assinatura', async () => {
  const store = new MemoryStore();
  seedCheckout(store);
  const { effects } = makeEffects();
  await deliver(store, effects, { id: 'evt_exp', event: 'CHECKOUT_EXPIRED', checkout: { id: 'chk_1' } });
  assert.equal(store.checkouts.get('chk_1')?.status, 'EXPIRED');
  assert.equal(store.subscriptions.size, 0);
});

test('PAYMENT_OVERDUE: PAST_DUE com carência de 5 dias a partir do vencimento', async () => {
  const store = new MemoryStore();
  seedPixSubscription(store);
  const { effects } = makeEffects();
  await deliver(store, effects, paymentEvent('evt_1', 'PAYMENT_RECEIVED', { id: 'pay_1', subscription: 'sub_pix', value: 29, dueDate: '2026-11-12' }));
  await deliver(store, effects, paymentEvent('evt_2', 'PAYMENT_OVERDUE', {
    id: 'pay_2', subscription: 'sub_pix', value: 29, dueDate: '2026-12-12', invoiceUrl: 'https://asaas/i/2',
  }));
  const sub = store.subscriptions.get(WORKSPACE)!;
  assert.equal(sub.status, 'PAST_DUE');
  assert.equal(sub.pastDueSince?.toISOString(), endOfDaySaoPaulo('2026-12-12')?.toISOString());
  assert.equal(sub.lastInvoiceUrl, 'https://asaas/i/2');

  assert.equal(resolveEntitlement(sub, new Date('2026-12-14T12:00:00.000Z')).paid, true);
  assert.equal(resolveEntitlement(sub, new Date('2026-12-19T12:00:00.000Z')).paid, false);
});

test('PAYMENT_REFUNDED e CHARGEBACK revogam o acesso na hora', async () => {
  for (const event of ['PAYMENT_REFUNDED', 'PAYMENT_CHARGEBACK_REQUESTED']) {
    const store = new MemoryStore();
    seedPixSubscription(store);
    const { effects } = makeEffects();
    await deliver(store, effects, paymentEvent('evt_1', 'PAYMENT_RECEIVED', { id: 'pay_1', subscription: 'sub_pix', value: 29, dueDate: '2026-12-12' }));
    await deliver(store, effects, paymentEvent('evt_2', event, { id: 'pay_1', subscription: 'sub_pix', value: 29, dueDate: '2026-12-12' }));
    const sub = store.subscriptions.get(WORKSPACE)!;
    assert.equal(sub.status, 'CANCELED', event);
    assert.equal(resolveEntitlement(sub, new Date(NOW.getTime() + 1000)).paid, false, event);
  }
});

test('SUBSCRIPTION_DELETED: cancelado no fim do período (acesso até a data paga)', async () => {
  const store = new MemoryStore();
  seedPixSubscription(store);
  const { effects } = makeEffects();
  await deliver(store, effects, paymentEvent('evt_1', 'PAYMENT_RECEIVED', { id: 'pay_1', subscription: 'sub_pix', value: 29, dueDate: '2026-12-12' }));
  await deliver(store, effects, { id: 'evt_2', event: 'SUBSCRIPTION_DELETED', subscription: { id: 'sub_pix', deleted: true } });
  const sub = store.subscriptions.get(WORKSPACE)!;
  assert.equal(sub.status, 'CANCELED');
  assert.equal(sub.cancelAtPeriodEnd, true);
  assert.equal(resolveEntitlement(sub, NOW).paid, true);
  assert.equal(resolveEntitlement(sub, new Date('2027-01-14T12:00:00.000Z')).paid, false);
});

test('SUBSCRIPTION_INACTIVATED de outra assinatura é ignorado', async () => {
  const store = new MemoryStore();
  seedPixSubscription(store);
  const { effects } = makeEffects();
  await deliver(store, effects, paymentEvent('evt_1', 'PAYMENT_RECEIVED', { id: 'pay_1', subscription: 'sub_pix', value: 29, dueDate: '2026-12-12' }));
  const outcome = await processAsaasEvent(
    { id: 'evt_2', event: 'SUBSCRIPTION_INACTIVATED', subscription: { id: 'sub_outra' } },
    store,
    effects
  );
  assert.equal(outcome, 'ignored');
  assert.equal(store.subscriptions.get(WORKSPACE)?.status, 'ACTIVE');
});

test('evento desconhecido ou de cobrança sem vínculo é ignorado', async () => {
  const store = new MemoryStore();
  const { effects } = makeEffects();
  assert.equal(await processAsaasEvent({ id: 'e', event: 'PAYMENT_BANK_SLIP_VIEWED' }, store, effects), 'ignored');
  assert.equal(
    await processAsaasEvent(paymentEvent('e2', 'PAYMENT_RECEIVED', { id: 'pay_x', subscription: 'sub_desconhecida' }) as never, store, effects),
    'ignored'
  );
});

test('regras de datas e URLs do checkout', () => {
  assert.equal(addCycleYmd('2026-01-31', 'MONTHLY'), '2026-02-28');
  assert.equal(addCycleYmd('2026-12-12', 'ANNUAL'), '2027-12-12');
  assert.equal(firstDueDate(new Date('2026-12-12T15:00:00.000Z'), 3), '2026-12-15');
  // 23h de Brasília ainda é o mesmo dia.
  assert.equal(firstDueDate(new Date('2026-12-13T02:00:00.000Z'), 0), '2026-12-12');
  assert.equal(publicHttpsBase('https://app.exemplo.com.br/'), 'https://app.exemplo.com.br');
  assert.equal(publicHttpsBase('http://localhost:3000'), null);
  assert.equal(effectOfEvent('PAYMENT_CREDIT_CARD_CAPTURE_REFUSED'), 'overdue');
});

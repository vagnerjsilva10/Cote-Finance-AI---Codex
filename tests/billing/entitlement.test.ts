import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PAST_DUE_GRACE_DAYS,
  decideFeatureAccess,
  describeEntitlement,
  normalizeSubscriptionStatus,
  resolveEntitlement,
} from '../../lib/billing/entitlement-core';
import { evaluateQuota, saoPauloMonthRange } from '../../lib/billing/usage-core';
import { isValidCnpj, isValidCpf, isValidCpfCnpj } from '../../lib/billing/document';

const DAY = 86_400_000;
const NOW = new Date('2026-12-12T15:00:00.000Z');
const days = (n: number) => new Date(NOW.getTime() + n * DAY);

test('sem registro ou plano FREE: sem acesso pago', () => {
  const none = resolveEntitlement(null, NOW);
  assert.equal(none.plan, 'FREE');
  assert.equal(none.paid, false);
  assert.equal(none.reason, 'free');

  const free = resolveEntitlement({ plan: 'FREE', status: 'ACTIVE', currentPeriodEnd: null }, NOW);
  assert.equal(free.plan, 'FREE');
  assert.equal(free.paid, false);
});

test('teste grátis dentro do prazo libera o plano e marca inTrial', () => {
  const ent = resolveEntitlement(
    { plan: 'PRO', status: 'TRIALING', currentPeriodEnd: days(2), trialEndsAt: days(2), provider: 'asaas' },
    NOW
  );
  assert.equal(ent.plan, 'PRO');
  assert.equal(ent.paid, true);
  assert.equal(ent.inTrial, true);
  assert.equal(ent.reason, 'trialing');
  assert.equal(ent.validUntil?.getTime(), days(2).getTime());
  assert.equal(describeEntitlement(ent).label, 'Teste grátis');
});

test('teste grátis vencido: carência no Asaas, depois perde o acesso', () => {
  const inGrace = resolveEntitlement(
    { plan: 'PRO', status: 'TRIALING', currentPeriodEnd: days(-1), trialEndsAt: days(-1), provider: 'asaas' },
    NOW
  );
  assert.equal(inGrace.paid, true);
  assert.equal(inGrace.inGracePeriod, true);

  const expired = resolveEntitlement(
    { plan: 'PRO', status: 'TRIALING', currentPeriodEnd: days(-10), trialEndsAt: days(-10), provider: 'asaas' },
    NOW
  );
  assert.equal(expired.paid, false);
  assert.equal(expired.plan, 'FREE');
  assert.equal(expired.reason, 'trial_expired');

  const canceledTrial = resolveEntitlement(
    {
      plan: 'PRO',
      status: 'TRIALING',
      currentPeriodEnd: days(-1),
      trialEndsAt: days(-1),
      provider: 'asaas',
      cancelAtPeriodEnd: true,
    },
    NOW
  );
  assert.equal(canceledTrial.paid, false, 'teste cancelado não ganha carência');
});

test('assinatura ativa dentro do período libera o plano', () => {
  const ent = resolveEntitlement(
    { plan: 'PREMIUM', status: 'ACTIVE', currentPeriodEnd: days(20), provider: 'asaas' },
    NOW
  );
  assert.equal(ent.plan, 'PREMIUM');
  assert.equal(ent.paid, true);
  assert.equal(ent.reason, 'active');
  assert.equal(describeEntitlement(ent).label, 'Ativa');
});

test('ACTIVE sem data de fim só vale para cortesia manual (fecha B1/B2)', () => {
  const legacy = resolveEntitlement({ plan: 'PRO', status: 'ACTIVE', currentPeriodEnd: null }, NOW);
  assert.equal(legacy.paid, false);
  assert.equal(legacy.plan, 'FREE');
  assert.equal(legacy.reason, 'no_expiry');

  const manual = resolveEntitlement({ plan: 'PRO', status: 'ACTIVE', currentPeriodEnd: null, provider: 'manual' }, NOW);
  assert.equal(manual.paid, true);
  assert.equal(manual.plan, 'PRO');
});

test('ACTIVE vencido fora do Asaas (ex.: Stripe legado, Pix avulso) perde o acesso', () => {
  const ent = resolveEntitlement({ plan: 'PRO', status: 'ACTIVE', currentPeriodEnd: days(-1), provider: 'stripe' }, NOW);
  assert.equal(ent.paid, false);
  assert.equal(ent.reason, 'period_expired');
});

test(`vencido (PAST_DUE) dentro da carência de ${PAST_DUE_GRACE_DAYS} dias mantém o acesso`, () => {
  const ent = resolveEntitlement(
    { plan: 'PRO', status: 'PAST_DUE', currentPeriodEnd: days(-2), pastDueSince: days(-2), provider: 'asaas' },
    NOW
  );
  assert.equal(ent.paid, true);
  assert.equal(ent.plan, 'PRO');
  assert.equal(ent.inGracePeriod, true);
  assert.equal(ent.graceEndsAt?.getTime(), days(-2 + PAST_DUE_GRACE_DAYS).getTime());
  assert.equal(describeEntitlement(ent).label, 'Pagamento pendente');
});

test('vencido (PAST_DUE) fora da carência perde o acesso', () => {
  const ent = resolveEntitlement(
    { plan: 'PRO', status: 'PAST_DUE', currentPeriodEnd: days(-8), pastDueSince: days(-6), provider: 'asaas' },
    NOW
  );
  assert.equal(ent.paid, false);
  assert.equal(ent.plan, 'FREE');
  assert.equal(ent.reason, 'grace_expired');
});

test('ACTIVE do Asaas com renovação atrasada entra na carência a partir do fim do período', () => {
  const ent = resolveEntitlement({ plan: 'PRO', status: 'ACTIVE', currentPeriodEnd: days(-1), provider: 'asaas' }, NOW);
  assert.equal(ent.paid, true);
  assert.equal(ent.inGracePeriod, true);
});

test('estornado (CANCELED com fim = agora) não tem mais acesso', () => {
  const ent = resolveEntitlement(
    { plan: 'PRO', status: 'CANCELED', currentPeriodEnd: new Date(NOW.getTime() - 1000), provider: 'asaas' },
    NOW
  );
  assert.equal(ent.paid, false);
  assert.equal(ent.plan, 'FREE');
  assert.equal(ent.reason, 'canceled');
});

test('cancelado no fim do período: acesso até a data, depois FREE', () => {
  const snapshot = {
    plan: 'PRO',
    status: 'CANCELED',
    currentPeriodEnd: days(10),
    cancelAtPeriodEnd: true,
    provider: 'asaas',
  };
  const before = resolveEntitlement(snapshot, NOW);
  assert.equal(before.paid, true);
  assert.equal(before.plan, 'PRO');
  assert.equal(before.validUntil?.getTime(), days(10).getTime());
  assert.equal(describeEntitlement(before).label, 'Cancelamento agendado');

  const after = resolveEntitlement(snapshot, days(11));
  assert.equal(after.paid, false);
  assert.equal(after.plan, 'FREE');
});

test('ACTIVE com cancelamento agendado e período vencido não ganha carência', () => {
  const ent = resolveEntitlement(
    { plan: 'PRO', status: 'ACTIVE', currentPeriodEnd: days(-1), cancelAtPeriodEnd: true, provider: 'asaas' },
    NOW
  );
  assert.equal(ent.paid, false);
  assert.equal(ent.reason, 'canceled');
});

test('INCOMPLETE e PENDING legado não liberam nada', () => {
  assert.equal(normalizeSubscriptionStatus('PENDING'), 'INCOMPLETE');
  const ent = resolveEntitlement({ plan: 'PREMIUM', status: 'PENDING', currentPeriodEnd: days(30) }, NOW);
  assert.equal(ent.paid, false);
  assert.equal(ent.reason, 'incomplete');
});

test('acesso a recursos segue o plano e o pagamento', () => {
  const pro = resolveEntitlement({ plan: 'PRO', status: 'ACTIVE', currentPeriodEnd: days(5), provider: 'asaas' }, NOW);
  assert.deepEqual(decideFeatureAccess(pro, 'whatsapp_financial_assistant'), { allowed: true, reason: 'granted' });
  assert.equal(decideFeatureAccess(pro, 'premium_financial_conversational_assistant').allowed, false);

  const expired = resolveEntitlement({ plan: 'PREMIUM', status: 'ACTIVE', currentPeriodEnd: days(-30), provider: 'stripe' }, NOW);
  assert.deepEqual(decideFeatureAccess(expired, 'whatsapp_financial_assistant'), { allowed: false, reason: 'period_expired' });
});

test('limite mensal conta pela criação e respeita o pedido', () => {
  assert.deepEqual(evaluateQuota({ limit: 3, used: 2 }), { allowed: true, limit: 3, used: 2, remaining: 1 });
  assert.equal(evaluateQuota({ limit: 3, used: 3 }).allowed, false);
  assert.equal(evaluateQuota({ limit: 3, used: 2, requested: 2 }).allowed, false);
  assert.equal(evaluateQuota({ limit: null, used: 999 }).allowed, true);

  // 01/12 às 01h de Brasília = 01/12 04h UTC; 30/11 às 23h de Brasília = 01/12 02h UTC.
  const range = saoPauloMonthRange(new Date('2026-12-01T02:00:00.000Z'));
  assert.equal(range.monthKey, '2026-11');
  assert.equal(range.start.toISOString(), '2026-11-01T03:00:00.000Z');
  assert.equal(range.end.toISOString(), '2026-12-01T03:00:00.000Z');
});

test('CPF e CNPJ pelos dígitos verificadores', () => {
  assert.equal(isValidCpf('529.982.247-25'), true);
  assert.equal(isValidCpf('111.111.111-11'), false);
  assert.equal(isValidCpf('529.982.247-24'), false);
  assert.equal(isValidCnpj('11.222.333/0001-81'), true);
  assert.equal(isValidCnpj('11.222.333/0001-80'), false);
  assert.equal(isValidCpfCnpj('52998224725'), true);
  assert.equal(isValidCpfCnpj('123'), false);
});

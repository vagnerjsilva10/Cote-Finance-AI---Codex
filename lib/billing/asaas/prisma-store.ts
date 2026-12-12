import 'server-only';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { logWorkspaceEventSafe } from '@/lib/server/multi-tenant';
import { sendMetaPurchaseServerEvent } from '@/lib/server/tracking';
import { findSubscriptionByCheckout } from '@/lib/billing/asaas/subscriptions';
import { normalizeInterval, normalizeMethod, normalizePaidPlan } from '@/lib/billing/asaas/rules';
import {
  ASAAS_PROVIDER,
  type BillingEffects,
  type BillingStore,
  type StoredCheckout,
  type StoredPayment,
  type StoredSubscription,
  type SubscriptionPatch,
} from '@/lib/billing/asaas/webhook-processor';

const PAID = ['CONFIRMED', 'RECEIVED'];

type SubscriptionRow = Prisma.WorkspaceSubscriptionGetPayload<object>;
type CheckoutRow = Prisma.BillingCheckoutGetPayload<object>;

function toStoredSubscription(row: SubscriptionRow): StoredSubscription {
  return {
    workspaceId: row.workspace_id,
    plan: row.plan,
    status: row.status,
    currentPeriodEnd: row.current_period_end,
    trialEndsAt: row.trial_ends_at,
    cancelAtPeriodEnd: row.cancel_at_period_end,
    canceledAt: row.canceled_at,
    pastDueSince: row.past_due_since,
    provider: row.provider,
    providerCustomerId: row.provider_customer_id,
    providerSubscriptionId: row.provider_subscription_id,
    billingType: row.billing_type,
    billingInterval: row.billing_interval,
    lastInvoiceUrl: row.last_invoice_url,
  };
}

function toStoredCheckout(row: CheckoutRow): StoredCheckout {
  return {
    id: row.id,
    kind: row.kind === 'SUBSCRIPTION' ? 'SUBSCRIPTION' : 'CHECKOUT',
    workspaceId: row.workspace_id,
    userId: row.user_id,
    plan: normalizePaidPlan(row.plan) ?? 'PRO',
    billingInterval: normalizeInterval(row.billing_interval) ?? 'MONTHLY',
    billingType: normalizeMethod(row.billing_type) ?? 'CREDIT_CARD',
    amount: Number(row.amount),
    trialDays: row.trial_days,
    status: row.status,
    providerSubscriptionId: row.provider_subscription_id,
    createdAt: row.created_at,
  };
}

function subscriptionData(patch: SubscriptionPatch) {
  const data: Prisma.WorkspaceSubscriptionUncheckedUpdateInput = {};
  if (patch.plan !== undefined) data.plan = patch.plan;
  if (patch.status !== undefined) data.status = patch.status;
  if (patch.currentPeriodEnd !== undefined) data.current_period_end = patch.currentPeriodEnd;
  if (patch.trialEndsAt !== undefined) data.trial_ends_at = patch.trialEndsAt;
  if (patch.cancelAtPeriodEnd !== undefined) data.cancel_at_period_end = patch.cancelAtPeriodEnd;
  if (patch.canceledAt !== undefined) data.canceled_at = patch.canceledAt;
  if (patch.pastDueSince !== undefined) data.past_due_since = patch.pastDueSince;
  if (patch.provider !== undefined) data.provider = patch.provider;
  if (patch.providerCustomerId !== undefined) data.provider_customer_id = patch.providerCustomerId;
  if (patch.providerSubscriptionId !== undefined) data.provider_subscription_id = patch.providerSubscriptionId;
  if (patch.billingType !== undefined) data.billing_type = patch.billingType;
  if (patch.billingInterval !== undefined) data.billing_interval = patch.billingInterval;
  if (patch.lastInvoiceUrl !== undefined) data.last_invoice_url = patch.lastInvoiceUrl;
  return data;
}

export const prismaBillingStore: BillingStore = {
  async recordEvent({ eventId, eventType, payload }) {
    try {
      await prisma.billingEvent.create({
        data: {
          provider: ASAAS_PROVIDER,
          event_id: eventId,
          event_type: eventType,
          payload: payload as Prisma.InputJsonValue,
        },
      });
      return { inserted: true, processed: false };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await prisma.billingEvent.findUnique({
          where: { provider_event_id: { provider: ASAAS_PROVIDER, event_id: eventId } },
          select: { processed_at: true },
        });
        return { inserted: false, processed: Boolean(existing?.processed_at) };
      }
      throw error;
    }
  },

  async markEventProcessed(eventId, error) {
    await prisma.billingEvent.update({
      where: { provider_event_id: { provider: ASAAS_PROVIDER, event_id: eventId } },
      data: error
        ? { error, attempts: { increment: 1 }, processed_at: null }
        : { error: null, attempts: { increment: 1 }, processed_at: new Date() },
    });
  },

  async findCheckoutById(id) {
    const row = await prisma.billingCheckout.findUnique({ where: { id } });
    return row ? toStoredCheckout(row) : null;
  },

  async findCheckoutBySubscriptionId(subscriptionId) {
    const row = await prisma.billingCheckout.findUnique({ where: { provider_subscription_id: subscriptionId } });
    return row ? toStoredCheckout(row) : null;
  },

  async updateCheckout(id, patch) {
    await prisma.billingCheckout.update({
      where: { id },
      data: {
        status: patch.status,
        provider_subscription_id: patch.providerSubscriptionId === undefined ? undefined : patch.providerSubscriptionId,
        paid_at: patch.paidAt === undefined ? undefined : patch.paidAt,
      },
    });
  },

  async findSubscriptionByWorkspace(workspaceId) {
    const row = await prisma.workspaceSubscription.findUnique({ where: { workspace_id: workspaceId } });
    return row ? toStoredSubscription(row) : null;
  },

  async findSubscriptionByProviderId(providerSubscriptionId) {
    const row = await prisma.workspaceSubscription.findUnique({
      where: { provider_subscription_id: providerSubscriptionId },
    });
    return row ? toStoredSubscription(row) : null;
  },

  async saveSubscription(workspaceId, patch) {
    const data = subscriptionData(patch);
    // A assinatura nova "rouba" o id de outra linha antiga, se houver (id único).
    if (typeof patch.providerSubscriptionId === 'string') {
      await prisma.workspaceSubscription.updateMany({
        where: { provider_subscription_id: patch.providerSubscriptionId, NOT: { workspace_id: workspaceId } },
        data: { provider_subscription_id: null },
      });
    }
    await prisma.workspaceSubscription.upsert({
      where: { workspace_id: workspaceId },
      update: data,
      create: {
        ...(data as Prisma.WorkspaceSubscriptionUncheckedCreateInput),
        workspace_id: workspaceId,
        plan: typeof patch.plan === 'string' ? patch.plan : 'FREE',
        status: typeof patch.status === 'string' ? patch.status : 'ACTIVE',
      },
    });
  },

  async findPayment(providerPaymentId) {
    const row = await prisma.billingPayment.findUnique({
      where: { provider_provider_payment_id: { provider: ASAAS_PROVIDER, provider_payment_id: providerPaymentId } },
    });
    if (!row) return null;
    return {
      providerPaymentId: row.provider_payment_id,
      workspaceId: row.workspace_id,
      providerSubscriptionId: row.provider_subscription_id,
      status: row.status,
      billingType: row.billing_type,
      value: Number(row.value),
      dueDate: row.due_date,
      paidAt: row.paid_at,
      invoiceUrl: row.invoice_url,
      bankSlipUrl: row.bank_slip_url,
    } satisfies StoredPayment;
  },

  async savePayment(payment) {
    const data = {
      workspace_id: payment.workspaceId,
      provider_subscription_id: payment.providerSubscriptionId,
      status: payment.status,
      billing_type: payment.billingType,
      value: new Prisma.Decimal(payment.value || 0),
      due_date: payment.dueDate,
      paid_at: payment.paidAt,
      invoice_url: payment.invoiceUrl,
      bank_slip_url: payment.bankSlipUrl,
    };
    await prisma.billingPayment.upsert({
      where: { provider_provider_payment_id: { provider: ASAAS_PROVIDER, provider_payment_id: payment.providerPaymentId } },
      update: data,
      create: { ...data, provider: ASAAS_PROVIDER, provider_payment_id: payment.providerPaymentId },
    });
  },

  async hasOtherPaidPayment(workspaceId, exceptProviderPaymentId) {
    const count = await prisma.billingPayment.count({
      where: {
        workspace_id: workspaceId,
        status: { in: PAID },
        NOT: { provider_payment_id: exceptProviderPaymentId },
      },
    });
    return count > 0;
  },

  async logWorkspaceEvent(workspaceId, type, payload) {
    await logWorkspaceEventSafe({ workspaceId, type, payload: payload as Prisma.InputJsonObject });
  },
};

async function resolvePurchaser(workspaceId: string, userId: string | null) {
  const membership = userId
    ? await prisma.workspaceMember.findFirst({
        where: { workspace_id: workspaceId, user_id: userId },
        select: { user: { select: { id: true, email: true } } },
      })
    : await prisma.workspaceMember.findFirst({
        where: { workspace_id: workspaceId, role: 'OWNER' },
        select: { user: { select: { id: true, email: true } } },
      });
  return membership?.user ?? null;
}

export const asaasBillingEffects: BillingEffects = {
  now: () => new Date(),
  async sendPurchase({ workspaceId, userId, value, plan, eventId }) {
    const user = await resolvePurchaser(workspaceId, userId);
    await sendMetaPurchaseServerEvent({
      value,
      currency: 'BRL',
      plan,
      userId: user?.id ?? null,
      workspaceId,
      email: user?.email ?? null,
      eventId,
    });
  },
  findSubscriptionByCheckout,
};

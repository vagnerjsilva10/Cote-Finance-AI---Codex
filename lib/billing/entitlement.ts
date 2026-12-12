import 'server-only';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  resolveEntitlement,
  type Entitlement,
  type SubscriptionSnapshot,
} from '@/lib/billing/entitlement-core';

export * from '@/lib/billing/entitlement-core';

/*
 * getEntitlement(workspaceId): a ÚNICA função que decide o plano de um workspace (plano, status, validade,
 * teste grátis e carência). getWorkspacePlan, getWorkspaceFeatureAccess, o cron do WhatsApp e os limites
 * de uso usam esta função.
 */

export type WorkspaceEntitlement = Entitlement & {
  workspaceId: string;
  providerSubscriptionId: string | null;
  billingType: string | null;
  billingInterval: string | null;
  lastInvoiceUrl: string | null;
};

function isMissingColumnOrTable(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === 'P2021' || error.code === 'P2022';
  }
  const message = error instanceof Error ? error.message : String(error || '');
  return /does not exist|column .* does not exist/i.test(message);
}

type SnapshotRow = SubscriptionSnapshot & {
  providerSubscriptionId: string | null;
  billingType: string | null;
  billingInterval: string | null;
  lastInvoiceUrl: string | null;
};

export async function readSubscriptionSnapshot(workspaceId: string): Promise<SnapshotRow | null> {
  try {
    const row = await prisma.workspaceSubscription.findUnique({
      where: { workspace_id: workspaceId },
      select: {
        plan: true,
        status: true,
        current_period_end: true,
        trial_ends_at: true,
        cancel_at_period_end: true,
        past_due_since: true,
        provider: true,
        provider_subscription_id: true,
        billing_type: true,
        billing_interval: true,
        last_invoice_url: true,
        stripe_subscription_id: true,
      },
    });
    if (!row) return null;
    return {
      plan: row.plan,
      status: row.status,
      currentPeriodEnd: row.current_period_end,
      trialEndsAt: row.trial_ends_at,
      cancelAtPeriodEnd: row.cancel_at_period_end,
      pastDueSince: row.past_due_since,
      provider: row.provider ?? (row.stripe_subscription_id ? 'stripe' : null),
      providerSubscriptionId: row.provider_subscription_id,
      billingType: row.billing_type,
      billingInterval: row.billing_interval,
      lastInvoiceUrl: row.last_invoice_url,
    };
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    // Banco ainda sem a migração 202612111200_asaas_billing: lê só as colunas antigas.
    const rows = await prisma.$queryRaw<
      Array<{ plan: string | null; status: string | null; current_period_end: Date | null; stripe_subscription_id: string | null }>
    >`SELECT "plan", "status", "current_period_end", "stripe_subscription_id" FROM "WorkspaceSubscription" WHERE "workspace_id" = ${workspaceId} LIMIT 1`;
    const row = rows[0];
    if (!row) return null;
    return {
      plan: row.plan,
      status: row.status,
      currentPeriodEnd: row.current_period_end,
      trialEndsAt: null,
      cancelAtPeriodEnd: false,
      pastDueSince: null,
      provider: row.stripe_subscription_id ? 'stripe' : null,
      providerSubscriptionId: null,
      billingType: null,
      billingInterval: null,
      lastInvoiceUrl: null,
    };
  }
}

export async function getEntitlement(workspaceId: string, now: Date = new Date()): Promise<WorkspaceEntitlement> {
  const snapshot = await readSubscriptionSnapshot(workspaceId);
  const entitlement = resolveEntitlement(snapshot, now);
  return {
    ...entitlement,
    workspaceId,
    providerSubscriptionId: snapshot?.providerSubscriptionId ?? null,
    billingType: snapshot?.billingType ?? null,
    billingInterval: snapshot?.billingInterval ?? null,
    lastInvoiceUrl: snapshot?.lastInvoiceUrl ?? null,
  };
}

/** Entrada para as checagens antigas de capacidade do WhatsApp (plano efetivo + status ativo). */
export function capabilityInputFromEntitlement(entitlement: Entitlement) {
  return { plan: entitlement.plan, status: 'ACTIVE' as const };
}

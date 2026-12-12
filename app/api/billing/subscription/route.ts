import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  HttpError,
  logWorkspaceEventSafe,
  requireWorkspaceRole,
  resolveWorkspaceContext,
} from '@/lib/server/multi-tenant';
import { describeEntitlement, getEntitlement } from '@/lib/billing/entitlement';
import { getEditablePlanConfig } from '@/lib/server/superadmin-governance';
import { deleteAsaasSubscription, listSubscriptionPayments, type AsaasPaymentSummary } from '@/lib/billing/asaas/subscriptions';
import { AsaasError, isAsaasConfigured } from '@/lib/billing/asaas/client';
import { ASAAS_PROVIDER } from '@/lib/billing/asaas/webhook-processor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const METHOD_LABEL: Record<string, string> = {
  CREDIT_CARD: 'Cartão de crédito',
  PIX: 'Pix',
  BOLETO: 'Boleto',
};

function iso(value: Date | null | undefined) {
  return value ? value.toISOString() : null;
}

async function readPayments(workspaceId: string, providerSubscriptionId: string | null): Promise<AsaasPaymentSummary[]> {
  if (providerSubscriptionId && isAsaasConfigured()) {
    try {
      return await listSubscriptionPayments(providerSubscriptionId, 12);
    } catch {
      // Sem Asaas no momento: cai para o histórico local gravado pelo webhook.
    }
  }
  try {
    const rows = await prisma.billingPayment.findMany({
      where: { workspace_id: workspaceId },
      orderBy: { due_date: 'desc' },
      take: 12,
    });
    return rows.map((row) => ({
      id: row.provider_payment_id,
      status: row.status,
      value: Number(row.value),
      dueDate: row.due_date ? row.due_date.toISOString().slice(0, 10) : '',
      billingType: row.billing_type || '',
      invoiceUrl: row.invoice_url,
      bankSlipUrl: row.bank_slip_url,
      paymentDate: row.paid_at ? row.paid_at.toISOString().slice(0, 10) : null,
    }));
  } catch {
    return [];
  }
}

/** GET: resumo da assinatura do workspace ativo (plano, status, próximas cobranças, links de fatura). */
export async function GET(req: Request) {
  try {
    const context = await resolveWorkspaceContext(req);
    const entitlement = await getEntitlement(context.workspaceId);
    const description = describeEntitlement(entitlement);
    const canManage = context.role === 'OWNER' || context.role === 'ADMIN';
    const isAsaas = entitlement.provider === ASAAS_PROVIDER;

    const [payments, planConfig, pendingCheckout] = await Promise.all([
      isAsaas ? readPayments(context.workspaceId, entitlement.providerSubscriptionId) : Promise.resolve([]),
      entitlement.subscribedPlan === 'FREE' ? Promise.resolve(null) : getEditablePlanConfig(entitlement.subscribedPlan),
      prisma.billingCheckout
        .findFirst({
          where: {
            workspace_id: context.workspaceId,
            status: 'PENDING',
            created_at: { gte: new Date(Date.now() - 3 * 86_400_000) },
          },
          orderBy: { created_at: 'desc' },
          select: { billing_type: true, checkout_url: true, plan: true, created_at: true },
        })
        .catch(() => null),
    ]);

    const freeConfig = entitlement.plan === 'FREE' ? await getEditablePlanConfig('FREE') : null;
    const interval = entitlement.billingInterval === 'ANNUAL' ? 'ANNUAL' : entitlement.billingInterval ? 'MONTHLY' : null;
    const amount = planConfig ? (interval === 'ANNUAL' ? planConfig.annualPrice : planConfig.monthlyPrice) : 0;

    return NextResponse.json({
      workspaceId: context.workspaceId,
      workspaceName: context.workspaces.find((item) => item.id === context.workspaceId)?.name || 'Minha conta',
      role: context.role,
      canManage,
      plan: entitlement.plan,
      subscribedPlan: entitlement.subscribedPlan,
      planName: planConfig?.name || freeConfig?.name || 'Free',
      status: entitlement.status,
      statusLabel: description.label,
      statusMessage: description.message,
      paid: entitlement.paid,
      inTrial: entitlement.inTrial,
      inGracePeriod: entitlement.inGracePeriod,
      validUntil: iso(entitlement.validUntil),
      currentPeriodEnd: iso(entitlement.currentPeriodEnd),
      trialEndsAt: iso(entitlement.trialEndsAt),
      graceEndsAt: iso(entitlement.graceEndsAt),
      cancelAtPeriodEnd: entitlement.cancelAtPeriodEnd,
      provider: entitlement.provider,
      billingType: entitlement.billingType,
      billingTypeLabel: entitlement.billingType ? METHOD_LABEL[entitlement.billingType] || entitlement.billingType : null,
      interval,
      priceLabel: planConfig && amount > 0
        ? `R$ ${amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/${interval === 'ANNUAL' ? 'ano' : 'mês'}`
        : null,
      lastInvoiceUrl: entitlement.lastInvoiceUrl,
      features: (planConfig || freeConfig)?.features || [],
      payments,
      pendingCheckout: pendingCheckout
        ? {
            billingType: pendingCheckout.billing_type,
            url: pendingCheckout.checkout_url,
            plan: pendingCheckout.plan,
            createdAt: pendingCheckout.created_at.toISOString(),
          }
        : null,
      canCancel:
        canManage &&
        isAsaas &&
        Boolean(entitlement.providerSubscriptionId) &&
        entitlement.paid &&
        !entitlement.cancelAtPeriodEnd &&
        entitlement.status !== 'CANCELED',
      canSubscribe: canManage && !(isAsaas && entitlement.paid && !entitlement.cancelAtPeriodEnd),
      legacyProvider: entitlement.provider === 'stripe',
    });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('BILLING_SUBSCRIPTION_GET_ERROR', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Não foi possível carregar a assinatura.' }, { status: 500 });
  }
}

/**
 * POST {action: 'cancel'}: cancela a renovação no fim do período (só OWNER/ADMIN). O Asaas não tem
 * "cancelar no fim do período": removemos a assinatura lá (sem novas cobranças) e mantemos o acesso
 * até current_period_end aqui.
 */
export async function POST(req: Request) {
  try {
    const context = await resolveWorkspaceContext(req);
    requireWorkspaceRole(context, ['OWNER', 'ADMIN'], 'Só o dono ou um administrador pode cancelar a assinatura.');

    const body = ((await req.json().catch(() => null)) || {}) as { action?: string };
    if (body.action !== 'cancel') {
      return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
    }

    const entitlement = await getEntitlement(context.workspaceId);
    if (entitlement.provider !== ASAAS_PROVIDER || !entitlement.providerSubscriptionId) {
      return NextResponse.json(
        { error: 'Não há assinatura recorrente para cancelar nesta conta. Se for uma assinatura antiga, fale com o suporte.' },
        { status: 404 }
      );
    }
    if (entitlement.cancelAtPeriodEnd || entitlement.status === 'CANCELED') {
      return NextResponse.json({ ok: true, alreadyCanceled: true, accessUntil: iso(entitlement.validUntil) });
    }

    const now = new Date();
    await prisma.workspaceSubscription.update({
      where: { workspace_id: context.workspaceId },
      data: { cancel_at_period_end: true, canceled_at: now },
    });

    try {
      await deleteAsaasSubscription(entitlement.providerSubscriptionId);
    } catch (error) {
      await prisma.workspaceSubscription.update({
        where: { workspace_id: context.workspaceId },
        data: { cancel_at_period_end: false, canceled_at: null },
      });
      const message = error instanceof AsaasError ? error.message : 'Não foi possível cancelar agora. Tente de novo.';
      return NextResponse.json({ error: message }, { status: 502 });
    }

    await logWorkspaceEventSafe({
      workspaceId: context.workspaceId,
      userId: context.userId,
      type: 'billing.subscription.cancel_requested',
      payload: { subscriptionId: entitlement.providerSubscriptionId, accessUntil: iso(entitlement.validUntil) },
    });

    return NextResponse.json({ ok: true, accessUntil: iso(entitlement.validUntil) });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('BILLING_SUBSCRIPTION_POST_ERROR', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Não foi possível cancelar a assinatura agora.' }, { status: 500 });
  }
}

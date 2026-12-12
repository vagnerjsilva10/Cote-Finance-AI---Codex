import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { HttpError, requireWorkspaceRole, resolveWorkspaceContext } from '@/lib/server/multi-tenant';
import { isValidCpfCnpj } from '@/lib/billing/document';
import { normalizeInterval, normalizeMethod, normalizePaidPlan } from '@/lib/billing/asaas/rules';
import { findBillingCustomer } from '@/lib/billing/asaas/customers';
import { BILLING_UNAVAILABLE_MESSAGE, isAsaasConfigured } from '@/lib/billing/asaas/client';
import { startCheckout, toCheckoutHttpError, workspaceHadSubscriptionBefore } from '@/lib/billing/asaas/checkout';
import { logWorkspaceEventSafe } from '@/lib/server/multi-tenant';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type CheckoutBody = {
  plan?: string;
  interval?: string;
  method?: string;
  cpfCnpj?: string;
  name?: string;
};

/**
 * POST /api/billing/checkout {plan, interval, method, cpfCnpj?, name?}
 * Devolve { url } da página do Asaas (checkout do cartão ou fatura do Pix/boleto). Só OWNER e ADMIN.
 */
export async function POST(req: Request) {
  try {
    const context = await resolveWorkspaceContext(req);
    requireWorkspaceRole(context, ['OWNER', 'ADMIN'], 'Só o dono ou um administrador da conta pode assinar.');
    if (!isAsaasConfigured()) {
      return NextResponse.json({ error: BILLING_UNAVAILABLE_MESSAGE, code: 'BILLING_NOT_CONFIGURED' }, { status: 503 });
    }

    const body = ((await req.json().catch(() => null)) || {}) as CheckoutBody;
    const plan = normalizePaidPlan(body.plan);
    const interval = normalizeInterval(body.interval);
    const method = normalizeMethod(body.method);
    if (!plan || !interval || !method) {
      return NextResponse.json({ error: 'Escolha o plano, o período e a forma de pagamento.', code: 'INVALID_REQUEST' }, { status: 400 });
    }

    const existingCustomer = await findBillingCustomer(context.userId);
    const cpfCnpj = typeof body.cpfCnpj === 'string' ? body.cpfCnpj : '';
    if (!existingCustomer && !isValidCpfCnpj(cpfCnpj)) {
      return NextResponse.json({ error: 'Informe um CPF ou CNPJ válido.', code: 'INVALID_CPF_CNPJ' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { id: context.userId }, select: { name: true, email: true } });
    const name = (typeof body.name === 'string' && body.name.trim()) || user?.name || user?.email || context.email || 'Cliente Cote';
    const workspaceName = context.workspaces.find((item) => item.id === context.workspaceId)?.name || 'Minha conta';

    const result = await startCheckout({
      workspaceId: context.workspaceId,
      workspaceName,
      userId: context.userId,
      email: user?.email ?? context.email,
      name: name.trim(),
      cpfCnpj: existingCustomer ? null : cpfCnpj,
      plan,
      interval,
      method,
    });

    await logWorkspaceEventSafe({
      workspaceId: context.workspaceId,
      userId: context.userId,
      type: 'billing.checkout.created',
      payload: { plan, interval, method, kind: result.kind, id: result.id, trialDays: result.trialDays },
    });

    return NextResponse.json({ url: result.url, kind: result.kind, trialDays: result.trialDays, value: result.value });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const known = toCheckoutHttpError(error);
    if (known) {
      return NextResponse.json({ error: known.message, code: known.code }, { status: known.status });
    }
    console.error('BILLING_CHECKOUT_ERROR', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Não foi possível iniciar a assinatura agora.' }, { status: 500 });
  }
}

/** GET: diz se o usuário já tem cliente no Asaas (para a tela não pedir o CPF de novo). */
export async function GET(req: Request) {
  try {
    const context = await resolveWorkspaceContext(req);
    const [existingCustomer, hadSubscription] = await Promise.all([
      findBillingCustomer(context.userId),
      workspaceHadSubscriptionBefore(context.workspaceId).catch(() => true),
    ]);
    return NextResponse.json({
      billingAvailable: isAsaasConfigured(),
      needsDocument: !existingCustomer,
      role: context.role,
      canManage: context.role === 'OWNER' || context.role === 'ADMIN',
      trialEligible: !hadSubscription,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ needsDocument: true, trialEligible: false });
  }
}

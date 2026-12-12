import 'server-only';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { asaasRequest, AsaasError } from '@/lib/billing/asaas/client';
import { ensureAsaasCustomer } from '@/lib/billing/asaas/customers';
import { createAsaasSubscription, listSubscriptionPayments } from '@/lib/billing/asaas/subscriptions';
import { CHECKOUT_IMAGE_BASE64 } from '@/lib/billing/asaas/checkout-image';
import {
  asaasCycle,
  checkoutItemName,
  firstDueDate,
  publicHttpsBase,
  type BillingInterval,
  type BillingMethod,
  type PaidPlan,
} from '@/lib/billing/asaas/rules';
import { getPlanPrice } from '@/lib/billing/catalog';
import { getEntitlement } from '@/lib/billing/entitlement';
import { ASAAS_PROVIDER } from '@/lib/billing/asaas/webhook-processor';

/*
 * Início da assinatura (POST /api/billing/checkout):
 * - Cartão: Asaas Checkout hospedado, chargeTypes RECURRENT, billingTypes CREDIT_CARD, ciclo MONTHLY/YEARLY e
 *   1ª cobrança em hoje + dias de teste (só no cartão e só na primeira assinatura do workspace).
 * - Pix: assinatura por API, billingType PIX, pixAutomaticAuthorizationMode OPTIONAL.
 * - Boleto: assinatura por API, billingType BOLETO.
 * Nenhum dado de cartão passa pelo servidor. O status do workspace NÃO muda aqui (fim da brecha B5):
 * quem libera o plano é o webhook.
 */

export class CheckoutError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export type CheckoutResult = {
  url: string;
  kind: 'CHECKOUT' | 'SUBSCRIPTION';
  id: string;
  trialDays: number;
  value: number;
};

export function getAppBaseUrl() {
  return (
    publicHttpsBase(process.env.NEXT_PUBLIC_APP_URL) ??
    publicHttpsBase(process.env.APP_URL) ??
    (process.env.VERCEL_ENV === 'production' ? 'https://finance.cotejuros.com.br' : null)
  );
}

export async function workspaceHadSubscriptionBefore(workspaceId: string) {
  const [paidPayments, paidCheckouts, subscription] = await Promise.all([
    prisma.billingPayment.count({ where: { workspace_id: workspaceId, status: { in: ['CONFIRMED', 'RECEIVED'] } } }),
    prisma.billingCheckout.count({ where: { workspace_id: workspaceId, status: 'PAID' } }),
    prisma.workspaceSubscription.findUnique({
      where: { workspace_id: workspaceId },
      select: { trial_ends_at: true, stripe_subscription_id: true },
    }),
  ]);
  return paidPayments > 0 || paidCheckouts > 0 || Boolean(subscription?.trial_ends_at) || Boolean(subscription?.stripe_subscription_id);
}

export async function startCheckout(params: {
  workspaceId: string;
  workspaceName: string;
  userId: string;
  email: string | null;
  name: string;
  cpfCnpj: string | null;
  plan: PaidPlan;
  interval: BillingInterval;
  method: BillingMethod;
  now?: Date;
}): Promise<CheckoutResult> {
  const now = params.now ?? new Date();
  const appBase = getAppBaseUrl();
  if (!appBase) {
    throw new CheckoutError(
      503,
      'APP_URL_NOT_PUBLIC',
      'A cobrança precisa de NEXT_PUBLIC_APP_URL com endereço https público.'
    );
  }

  const price = await getPlanPrice(params.plan, params.interval);
  if (!price.active || price.value <= 0) {
    throw new CheckoutError(400, 'PLAN_NOT_AVAILABLE', 'Este plano não está disponível para assinatura agora.');
  }

  const entitlement = await getEntitlement(params.workspaceId, now);
  if (entitlement.provider === ASAAS_PROVIDER && entitlement.paid && !entitlement.cancelAtPeriodEnd) {
    throw new CheckoutError(
      409,
      entitlement.inGracePeriod ? 'PAYMENT_PENDING' : 'ALREADY_SUBSCRIBED',
      entitlement.inGracePeriod
        ? 'Há uma cobrança pendente nesta conta. Regularize em Minha assinatura.'
        : 'Esta conta já tem uma assinatura ativa. Veja os detalhes em Minha assinatura.'
    );
  }

  const trialDays =
    params.method === 'CREDIT_CARD' && price.trialDays > 0 && !(await workspaceHadSubscriptionBefore(params.workspaceId))
      ? price.trialDays
      : 0;

  let customerId: string;
  try {
    customerId = await ensureAsaasCustomer({
      userId: params.userId,
      name: params.name,
      email: params.email,
      cpfCnpj: params.cpfCnpj,
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'CPF_CNPJ_REQUIRED') {
      throw new CheckoutError(400, 'CPF_CNPJ_REQUIRED', 'Informe um CPF ou CNPJ válido para assinar.');
    }
    throw error;
  }

  const nextDueDate = firstDueDate(now, trialDays);
  const returnTo = `${appBase}/app/assinatura`;
  const description = `Assinatura ${price.name} ${params.interval === 'ANNUAL' ? 'anual' : 'mensal'} do Cote Finance AI.`;

  if (params.method === 'CREDIT_CARD') {
    // O cliente pronto não vai no checkout: com "customer", o Asaas exige telefone e endereço completos;
    // sem ele, a própria página pede os dados (comportamento visto no sandbox).
    const checkout = await asaasRequest<{ id: string; link?: string }>('/checkouts', {
      method: 'POST',
      body: {
        billingTypes: ['CREDIT_CARD'],
        chargeTypes: ['RECURRENT'],
        minutesToExpire: 60,
        externalReference: params.workspaceId,
        callback: {
          successUrl: `${returnTo}?checkout=sucesso`,
          cancelUrl: `${returnTo}?checkout=cancelado`,
          expiredUrl: `${returnTo}?checkout=expirado`,
        },
        items: [
          {
            name: checkoutItemName(price.name, params.interval),
            description: description.slice(0, 150),
            quantity: 1,
            value: price.value,
            imageBase64: CHECKOUT_IMAGE_BASE64,
          },
        ],
        subscription: {
          cycle: asaasCycle(params.interval),
          nextDueDate,
        },
      },
    });

    if (!checkout.id || !checkout.link) {
      throw new CheckoutError(502, 'CHECKOUT_FAILED', 'O provedor de pagamento não devolveu o link do checkout.');
    }

    await prisma.billingCheckout.create({
      data: {
        id: checkout.id,
        provider: ASAAS_PROVIDER,
        kind: 'CHECKOUT',
        workspace_id: params.workspaceId,
        user_id: params.userId,
        plan: params.plan,
        billing_interval: params.interval,
        billing_type: 'CREDIT_CARD',
        amount: new Prisma.Decimal(price.value),
        trial_days: trialDays,
        checkout_url: checkout.link,
      },
    });

    return { url: checkout.link, kind: 'CHECKOUT', id: checkout.id, trialDays, value: price.value };
  }

  const subscription = await createAsaasSubscription({
    customerId,
    billingType: params.method,
    value: price.value,
    nextDueDate,
    interval: params.interval,
    description,
    externalReference: params.workspaceId,
    successUrl: `${returnTo}?checkout=sucesso`,
  });

  if (!subscription?.id) {
    throw new CheckoutError(502, 'SUBSCRIPTION_FAILED', 'O provedor de pagamento não criou a assinatura.');
  }

  // A 1ª cobrança nasce junto com a assinatura: o link da fatura (Pix/boleto) vem da lista de cobranças.
  const payments = await listSubscriptionPayments(subscription.id, 1).catch(() => []);
  const firstPayment = payments[0] ?? null;
  const invoiceUrl = firstPayment?.invoiceUrl || firstPayment?.bankSlipUrl || null;

  await prisma.billingCheckout.create({
    data: {
      id: subscription.id,
      provider: ASAAS_PROVIDER,
      kind: 'SUBSCRIPTION',
      workspace_id: params.workspaceId,
      user_id: params.userId,
      plan: params.plan,
      billing_interval: params.interval,
      billing_type: params.method,
      amount: new Prisma.Decimal(price.value),
      trial_days: 0,
      provider_subscription_id: subscription.id,
      checkout_url: invoiceUrl,
    },
  });

  return {
    url: invoiceUrl || `${returnTo}?checkout=aguardando`,
    kind: 'SUBSCRIPTION',
    id: subscription.id,
    trialDays: 0,
    value: price.value,
  };
}

export function toCheckoutHttpError(error: unknown) {
  if (error instanceof CheckoutError) return { status: error.status, code: error.code, message: error.message };
  if (error instanceof AsaasError) return { status: error.status, code: error.code, message: error.message };
  return null;
}

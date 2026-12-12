export type BillingPlanCode = 'PRO' | 'PREMIUM';
export type BillingIntervalCode = 'MONTHLY' | 'ANNUAL';
export type CheckoutPlanLabel = 'Pro Mensal' | 'Pro Anual' | 'Premium Mensal' | 'Premium Anual';

type BillingPlanDetails = {
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  description: string;
  features: string[];
  trustBadges: string[];
};

export const BILLING_PLAN_DETAILS: Record<BillingPlanCode, BillingPlanDetails> = {
  PRO: {
    name: 'Pro',
    monthlyPrice: 29,
    annualPrice: 290,
    description:
      'Para quem quer controle completo do dinheiro, análises úteis com IA e lançamentos ilimitados no dia a dia.',
    features: [
      'Lançamentos ilimitados',
      'Relatórios completos e gráficos avançados',
      'Até 500 interações com IA por mês',
      'Insights financeiros automáticos',
      'Metas financeiras ilimitadas',
      'Acompanhamento de dívidas',
      'Controle de investimentos',
      'Resumos e alertas no WhatsApp',
      'Suporte por e-mail',
    ],
    trustBadges: ['Cobrança recorrente automática', 'Cancele quando quiser', 'Pagamento processado pelo Asaas'],
  },
  PREMIUM: {
    name: 'Premium',
    monthlyPrice: 49,
    annualPrice: 490,
    description:
      'Para operações que querem IA sem limite mensal, previsões mais profundas e uma camada mais estratégica de inteligência financeira.',
    features: [
      'Tudo do Pro',
      'IA financeira sem limite mensal',
      'Insights financeiros mais avançados',
      'Previsão de saldo e alertas inteligentes',
      'Análises profundas de saidas',
      'Automação financeira no WhatsApp',
      'Suporte por e-mail',
    ],
    trustBadges: ['Pagamento por cartão, Pix ou boleto', 'Cancele quando quiser', 'Cobrança protegida por SSL'],
  },
};

export function normalizeBillingPlan(value?: string | null): BillingPlanCode | null {
  if (!value) return null;
  const normalized = value.trim().toUpperCase();
  if (normalized === 'PRO' || normalized === 'PREMIUM') {
    return normalized;
  }
  return null;
}

export function normalizeBillingInterval(value?: string | null): BillingIntervalCode | null {
  if (!value) return null;
  const normalized = value.trim().toUpperCase();
  if (normalized === 'MONTHLY' || normalized === 'ANNUAL') {
    return normalized;
  }
  return null;
}

export function getCheckoutPlanLabel(
  plan: BillingPlanCode,
  interval: BillingIntervalCode
): CheckoutPlanLabel {
  if (plan === 'PREMIUM') {
    return interval === 'ANNUAL' ? 'Premium Anual' : 'Premium Mensal';
  }
  return interval === 'ANNUAL' ? 'Pro Anual' : 'Pro Mensal';
}

export function parseCheckoutPlanLabel(label?: string | null): {
  plan: BillingPlanCode;
  interval: BillingIntervalCode;
} | null {
  if (!label) return null;
  const normalized = label.trim().toLowerCase();

  if (normalized === 'pro mensal') {
    return { plan: 'PRO', interval: 'MONTHLY' };
  }
  if (normalized === 'pro anual') {
    return { plan: 'PRO', interval: 'ANNUAL' };
  }
  if (normalized === 'premium mensal') {
    return { plan: 'PREMIUM', interval: 'MONTHLY' };
  }
  if (normalized === 'premium anual') {
    return { plan: 'PREMIUM', interval: 'ANNUAL' };
  }

  return null;
}

export function formatBillingPrice(plan: BillingPlanCode, interval: BillingIntervalCode) {
  const amount =
    interval === 'ANNUAL'
      ? BILLING_PLAN_DETAILS[plan].annualPrice
      : BILLING_PLAN_DETAILS[plan].monthlyPrice;
  return `R$ ${amount.toLocaleString('pt-BR')}/${interval === 'ANNUAL' ? 'ano' : 'mês'}`;
}

export function getBillingTrialDays(plan: BillingPlanCode) {
  return plan === 'PRO' ? 3 : 0;
}

export function getCheckoutPath(params: {
  plan: BillingPlanCode;
  interval: BillingIntervalCode;
  workspaceId?: string | null;
}) {
  const searchParams = new URLSearchParams({
    plan: params.plan,
    interval: params.interval,
  });

  if (params.workspaceId) {
    searchParams.set('workspaceId', params.workspaceId);
  }

  return `/app/checkout?${searchParams.toString()}`;
}

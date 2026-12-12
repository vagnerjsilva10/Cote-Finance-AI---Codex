import 'server-only';

import { getEditablePlanConfig } from '@/lib/server/superadmin-governance';
import { toAsaasValue, type BillingInterval, type PaidPlan } from '@/lib/billing/asaas/rules';

/*
 * Preço da assinatura: vem SEMPRE do catálogo de planos do servidor (editável no superadmin).
 * Cartão, Pix e boleto cobram o mesmo valor (fim da divergência B7 entre catálogo e price do Stripe).
 */
export async function getPlanPrice(plan: PaidPlan, interval: BillingInterval) {
  const config = await getEditablePlanConfig(plan);
  const amount = interval === 'ANNUAL' ? config.annualPrice : config.monthlyPrice;
  return {
    plan,
    interval,
    name: config.name,
    active: config.active,
    value: toAsaasValue(amount),
    trialDays: Math.max(0, Math.floor(config.trialDays || 0)),
    label: `R$ ${Number(amount).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/${interval === 'ANNUAL' ? 'ano' : 'mês'}`,
  };
}

import 'server-only';

import { prisma } from '@/lib/prisma';
import { getEntitlement } from '@/lib/billing/entitlement';
import { getRuntimePlanLimits, getTransactionUsageEffectiveOffset } from '@/lib/server/superadmin-governance';
import { AUTOMATIC_TRANSACTION_ORIGINS, evaluateQuota, saoPauloMonthRange } from '@/lib/billing/usage-core';

/*
 * Limite de lançamentos aplicado no SERVIÇO: vale para a rota de lançamentos, o WhatsApp e as
 * ferramentas da IA. Conta pela data de criação (created_at) no mês de São Paulo.
 */

export class PlanLimitError extends Error {
  status = 403;
  code = 'PLAN_LIMIT_REACHED';
  limit: number;
  plan: string;

  constructor(plan: string, limit: number) {
    super(
      `Você atingiu o limite de ${limit} lançamentos por mês do plano ${plan === 'FREE' ? 'gratuito' : plan}. Assine o Pro para lançar sem limite.`
    );
    this.plan = plan;
    this.limit = limit;
  }
}

export async function getTransactionQuota(workspaceId: string, now: Date = new Date()) {
  const entitlement = await getEntitlement(workspaceId, now);
  const limits = await getRuntimePlanLimits(entitlement.plan);
  const limit = limits.transactionsPerMonth;
  if (typeof limit !== 'number') {
    return { plan: entitlement.plan, ...evaluateQuota({ limit: null, used: 0 }) };
  }

  const { start, end } = saoPauloMonthRange(now);
  const [count, offset] = await Promise.all([
    prisma.transaction.count({
      where: {
        workspace_id: workspaceId,
        created_at: { gte: start, lt: end },
        origin_type: { notIn: AUTOMATIC_TRANSACTION_ORIGINS },
      },
    }),
    getTransactionUsageEffectiveOffset(workspaceId),
  ]);

  return { plan: entitlement.plan, ...evaluateQuota({ limit, used: Math.max(0, count + offset) }) };
}

/** Lança PlanLimitError quando criar `requested` lançamentos passaria do limite do plano. */
export async function assertTransactionQuota(workspaceId: string, requested = 1, now: Date = new Date()) {
  const quota = await getTransactionQuota(workspaceId, now);
  const decision = evaluateQuota({ limit: quota.limit, used: quota.used, requested });
  if (!decision.allowed && typeof decision.limit === 'number') {
    throw new PlanLimitError(quota.plan, decision.limit);
  }
  return quota;
}

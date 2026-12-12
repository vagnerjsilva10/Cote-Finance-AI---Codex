import 'server-only';

import { getEntitlement, decideFeatureAccess } from '@/lib/billing/entitlement';
import {
  evaluateFeatureAccessFromSnapshot,
  type FeatureAccessResult,
  type FeatureKey,
  type WorkspacePlan,
} from '@/lib/billing/feature-access-evaluator';

export type { FeatureAccessResult, FeatureKey, WorkspacePlan };
export { evaluateFeatureAccessFromSnapshot };

/**
 * Acesso a um recurso pago. Usa getEntitlement (fonte única), que já considera validade do período,
 * teste grátis e carência de pagamento.
 */
export async function getWorkspaceFeatureAccess(params: {
  workspaceId: string;
  featureKey: FeatureKey;
  now?: Date;
}): Promise<FeatureAccessResult> {
  const entitlement = await getEntitlement(params.workspaceId, params.now);
  const decision = decideFeatureAccess(entitlement, params.featureKey);

  return {
    featureKey: params.featureKey,
    allowed: decision.allowed,
    reason: decision.reason,
    plan: entitlement.subscribedPlan,
    status: entitlement.status,
    currentPeriodEnd: entitlement.validUntil ? entitlement.validUntil.toISOString() : null,
    source: entitlement.status ? 'workspace_subscription' : 'none',
  };
}

export async function assertWorkspaceFeatureAccess(params: {
  workspaceId: string;
  featureKey: FeatureKey;
  now?: Date;
}) {
  const result = await getWorkspaceFeatureAccess(params);
  if (!result.allowed) {
    throw new Error(
      `Feature access denied (${result.featureKey}): reason=${result.reason} plan=${result.plan} status=${result.status || 'null'}`
    );
  }
  return result;
}

/*
 * Regras puras do direito de uso (entitlement) de um workspace. Sem banco, sem rede: recebe o registro da
 * assinatura e a data de agora e decide plano efetivo, status, validade, teste grátis e carência.
 *
 * Fonte única: WorkspaceSubscription (por workspace). Não existe mais "maior plano entre usuário e workspace":
 * o plano do usuário (Profile.plan / SubscriptionEntitlement) deixou de dar acesso.
 *
 * Status gravados: TRIALING, ACTIVE, PAST_DUE, CANCELED, INCOMPLETE (legado: PENDING = INCOMPLETE).
 */

export type BillingPlan = 'FREE' | 'PRO' | 'PREMIUM';
export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'INCOMPLETE';

/** Carência depois do vencimento de uma cobrança não paga (cartão recusado, Pix ou boleto em atraso). */
export const PAST_DUE_GRACE_DAYS = 5;
const DAY_MS = 86_400_000;

export type SubscriptionSnapshot = {
  plan: string | null | undefined;
  status: string | null | undefined;
  currentPeriodEnd: Date | null | undefined;
  trialEndsAt?: Date | null;
  cancelAtPeriodEnd?: boolean | null;
  pastDueSince?: Date | null;
  provider?: string | null;
};

export type EntitlementReason =
  | 'free'
  | 'active'
  | 'trialing'
  | 'grace_period'
  | 'grace_expired'
  | 'trial_expired'
  | 'period_expired'
  | 'canceled'
  | 'incomplete'
  | 'no_expiry'
  | 'manual';

export type Entitlement = {
  /** Plano que vale agora (FREE quando o acesso pago acabou). */
  plan: BillingPlan;
  /** Plano contratado/registrado, mesmo que vencido. */
  subscribedPlan: BillingPlan;
  status: SubscriptionStatus | null;
  /** true quando há acesso pago neste momento. */
  paid: boolean;
  /** Até quando o acesso pago vale (fim do período, do teste ou da carência). */
  validUntil: Date | null;
  currentPeriodEnd: Date | null;
  trialEndsAt: Date | null;
  inTrial: boolean;
  inGracePeriod: boolean;
  graceEndsAt: Date | null;
  cancelAtPeriodEnd: boolean;
  provider: string | null;
  reason: EntitlementReason;
};

export function normalizeBillingPlan(value: string | null | undefined): BillingPlan {
  const normalized = String(value || '').trim().toUpperCase();
  return normalized === 'PRO' || normalized === 'PREMIUM' ? normalized : 'FREE';
}

export function normalizeSubscriptionStatus(value: string | null | undefined): SubscriptionStatus | null {
  const normalized = String(value || '').trim().toUpperCase();
  switch (normalized) {
    case 'ACTIVE':
    case 'TRIALING':
    case 'PAST_DUE':
      return normalized;
    case 'CANCELED':
    case 'CANCELLED':
      return 'CANCELED';
    case 'INCOMPLETE':
    case 'PENDING':
      return 'INCOMPLETE';
    default:
      return null;
  }
}

const PLAN_WEIGHT: Record<BillingPlan, number> = { FREE: 0, PRO: 1, PREMIUM: 2 };

export function planWeight(plan: BillingPlan) {
  return PLAN_WEIGHT[plan];
}

export function graceEndFrom(start: Date | null | undefined): Date | null {
  if (!start) return null;
  return new Date(start.getTime() + PAST_DUE_GRACE_DAYS * DAY_MS);
}

function isOnOrBefore(now: Date, limit: Date | null | undefined) {
  return Boolean(limit) && now.getTime() <= (limit as Date).getTime();
}

export function resolveEntitlement(snapshot: SubscriptionSnapshot | null | undefined, now: Date = new Date()): Entitlement {
  const subscribedPlan = normalizeBillingPlan(snapshot?.plan);
  const status = normalizeSubscriptionStatus(snapshot?.status);
  const currentPeriodEnd = snapshot?.currentPeriodEnd ?? null;
  const trialEndsAt = snapshot?.trialEndsAt ?? null;
  const cancelAtPeriodEnd = Boolean(snapshot?.cancelAtPeriodEnd);
  const provider = snapshot?.provider ? String(snapshot.provider).toLowerCase() : null;

  const base = {
    subscribedPlan,
    status,
    currentPeriodEnd,
    trialEndsAt,
    cancelAtPeriodEnd,
    provider,
    inTrial: false,
    inGracePeriod: false,
    graceEndsAt: null as Date | null,
  };

  const grant = (reason: EntitlementReason, validUntil: Date | null, extra: Partial<Entitlement> = {}): Entitlement => ({
    ...base,
    plan: subscribedPlan,
    paid: true,
    validUntil,
    reason,
    ...extra,
  });

  const deny = (reason: EntitlementReason, extra: Partial<Entitlement> = {}): Entitlement => ({
    ...base,
    plan: 'FREE',
    paid: false,
    validUntil: null,
    reason,
    ...extra,
  });

  if (!snapshot || subscribedPlan === 'FREE') {
    return deny('free');
  }

  const graceFrom = (start: Date | null) => {
    const graceEndsAt = graceEndFrom(start);
    if (graceEndsAt && isOnOrBefore(now, graceEndsAt)) {
      return grant('grace_period', graceEndsAt, { inGracePeriod: true, graceEndsAt });
    }
    return deny('grace_expired', { graceEndsAt });
  };

  switch (status) {
    case 'TRIALING': {
      const trialLimit = trialEndsAt ?? currentPeriodEnd;
      if (isOnOrBefore(now, trialLimit)) {
        return grant('trialing', trialLimit, { inTrial: true });
      }
      // Fim do teste sem a 1ª cobrança confirmada: no Asaas a cobrança pode chegar no mesmo dia;
      // a carência vale também aqui, a não ser que o cancelamento já esteja agendado.
      if (provider === 'asaas' && !cancelAtPeriodEnd && trialLimit) {
        const result = graceFrom(trialLimit);
        return result.paid ? result : deny('trial_expired', { graceEndsAt: result.graceEndsAt });
      }
      return deny('trial_expired');
    }

    case 'ACTIVE': {
      if (!currentPeriodEnd) {
        // Cortesia do superadmin pode não ter prazo. Registro antigo sem prazo (cópia de plano em
        // workspace novo, Pix avulso) NÃO dá acesso: fecha as brechas B1 e B2.
        return provider === 'manual' ? grant('manual', null) : deny('no_expiry');
      }
      if (isOnOrBefore(now, currentPeriodEnd)) {
        return grant('active', currentPeriodEnd);
      }
      // Período acabou e a renovação ainda não foi confirmada: carência só para assinatura recorrente
      // do Asaas que não está com cancelamento agendado.
      if (provider === 'asaas' && !cancelAtPeriodEnd) {
        return graceFrom(currentPeriodEnd);
      }
      return deny(cancelAtPeriodEnd ? 'canceled' : 'period_expired');
    }

    case 'PAST_DUE': {
      return graceFrom(snapshot.pastDueSince ?? currentPeriodEnd);
    }

    case 'CANCELED': {
      // Cancelado com período já pago: vale até o fim do período.
      if (isOnOrBefore(now, currentPeriodEnd)) {
        return grant('canceled', currentPeriodEnd);
      }
      return deny('canceled');
    }

    case 'INCOMPLETE':
    default:
      return deny('incomplete');
  }
}

export type FeatureKey = 'whatsapp_financial_assistant' | 'premium_financial_conversational_assistant';

export const FEATURE_MIN_PLAN: Record<FeatureKey, BillingPlan> = {
  whatsapp_financial_assistant: 'PRO',
  premium_financial_conversational_assistant: 'PREMIUM',
};

export type FeatureDecision = {
  allowed: boolean;
  reason: 'granted' | 'missing_subscription' | 'plan_not_allowed' | 'status_not_active' | 'period_expired';
};

export function decideFeatureAccess(entitlement: Entitlement, featureKey: FeatureKey): FeatureDecision {
  const minPlan = FEATURE_MIN_PLAN[featureKey];
  if (entitlement.subscribedPlan === 'FREE') {
    return { allowed: false, reason: entitlement.status ? 'plan_not_allowed' : 'missing_subscription' };
  }
  if (planWeight(entitlement.subscribedPlan) < planWeight(minPlan)) {
    return { allowed: false, reason: 'plan_not_allowed' };
  }
  if (!entitlement.paid) {
    const expired =
      entitlement.reason === 'period_expired' ||
      entitlement.reason === 'grace_expired' ||
      entitlement.reason === 'trial_expired' ||
      entitlement.reason === 'no_expiry';
    return { allowed: false, reason: expired ? 'period_expired' : 'status_not_active' };
  }
  return { allowed: true, reason: 'granted' };
}

/** Rótulo em português do status, para a tela de assinatura. */
export function describeEntitlement(entitlement: Entitlement): { label: string; message: string } {
  const fmt = (date: Date | null) =>
    date ? date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : null;

  if (entitlement.subscribedPlan === 'FREE') {
    return { label: 'Plano gratuito', message: 'Você está no plano gratuito. Assine para liberar todos os recursos.' };
  }
  if (entitlement.inTrial) {
    return {
      label: 'Teste grátis',
      message: `Seu teste grátis vai até ${fmt(entitlement.validUntil)}. A primeira cobrança acontece nessa data.`,
    };
  }
  if (entitlement.inGracePeriod) {
    return {
      label: 'Pagamento pendente',
      message: `Não identificamos o pagamento da última cobrança. O acesso continua até ${fmt(entitlement.graceEndsAt)}; regularize para não perder os recursos.`,
    };
  }
  if (entitlement.paid && entitlement.cancelAtPeriodEnd) {
    return {
      label: 'Cancelamento agendado',
      message: `A renovação foi cancelada. O plano continua ativo até ${fmt(entitlement.validUntil)}.`,
    };
  }
  if (entitlement.paid && entitlement.status === 'CANCELED') {
    return { label: 'Cancelada', message: `A assinatura foi encerrada. O acesso vale até ${fmt(entitlement.validUntil)}.` };
  }
  if (entitlement.paid) {
    return {
      label: 'Ativa',
      message: entitlement.validUntil
        ? `Assinatura em dia. Período atual até ${fmt(entitlement.validUntil)}.`
        : 'Assinatura ativa.',
    };
  }
  if (entitlement.reason === 'incomplete') {
    return { label: 'Aguardando pagamento', message: 'A assinatura ainda não foi paga. Conclua o pagamento para liberar o plano.' };
  }
  return { label: 'Encerrada', message: 'O período pago terminou. Assine novamente para voltar a usar os recursos do plano.' };
}

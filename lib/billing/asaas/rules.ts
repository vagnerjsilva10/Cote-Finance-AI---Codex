/*
 * Regras puras da integração com o Asaas (sem rede e sem banco), usadas pelo cliente, pelo checkout e pelo webhook.
 * Documentação: https://docs.asaas.com (checkout recorrente, assinaturas e eventos de webhook).
 */

export type AsaasEnv = 'sandbox' | 'production';
export type BillingInterval = 'MONTHLY' | 'ANNUAL';
export type BillingMethod = 'CREDIT_CARD' | 'PIX' | 'BOLETO';
export type PaidPlan = 'PRO' | 'PREMIUM';

export function asaasEnv(env: Record<string, string | undefined> = process.env): AsaasEnv {
  return String(env.ASAAS_ENV || '').trim().toLowerCase() === 'production' ? 'production' : 'sandbox';
}

/** Sandbox e produção têm chaves diferentes; uma chave não funciona no outro ambiente. */
export function asaasBaseUrl(mode: AsaasEnv): string {
  return mode === 'production' ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3';
}

/**
 * A chave do Asaas começa com "$" (ex.: $aact_...). Alguns carregadores de .env tratam "$nome" como variável;
 * por isso aceitamos também "\$aact_..." e removemos a barra.
 */
export function normalizeAsaasKey(raw: string | null | undefined): string {
  const key = String(raw || '').trim();
  return key.startsWith('\\$') ? key.slice(1) : key;
}

export function normalizeInterval(value: unknown): BillingInterval | null {
  const normalized = String(value || '').trim().toUpperCase();
  if (normalized === 'MONTHLY' || normalized === 'MENSAL') return 'MONTHLY';
  if (normalized === 'ANNUAL' || normalized === 'YEARLY' || normalized === 'ANUAL') return 'ANNUAL';
  return null;
}

export function normalizeMethod(value: unknown): BillingMethod | null {
  const normalized = String(value || '').trim().toUpperCase();
  if (normalized === 'CREDIT_CARD' || normalized === 'CARD' || normalized === 'CARTAO' || normalized === 'CARTÃO') {
    return 'CREDIT_CARD';
  }
  if (normalized === 'PIX') return 'PIX';
  if (normalized === 'BOLETO') return 'BOLETO';
  return null;
}

export function normalizePaidPlan(value: unknown): PaidPlan | null {
  const normalized = String(value || '').trim().toUpperCase();
  return normalized === 'PRO' || normalized === 'PREMIUM' ? normalized : null;
}

export function asaasCycle(interval: BillingInterval): 'MONTHLY' | 'YEARLY' {
  return interval === 'ANNUAL' ? 'YEARLY' : 'MONTHLY';
}

export function intervalFromCycle(cycle: unknown): BillingInterval | null {
  const normalized = String(cycle || '').trim().toUpperCase();
  if (normalized === 'YEARLY') return 'ANNUAL';
  if (normalized === 'MONTHLY') return 'MONTHLY';
  return null;
}

/** Nome do item no checkout: o Asaas aceita no máximo 30 caracteres. */
export function checkoutItemName(planName: string, interval: BillingInterval): string {
  return `Cote ${planName} ${interval === 'ANNUAL' ? 'anual' : 'mensal'}`.slice(0, 30);
}

/** Valor em reais com 2 casas, como o Asaas espera. */
export function toAsaasValue(amount: number): number {
  return Math.round(Number(amount) * 100) / 100;
}

const YMD = /^(\d{4})-(\d{2})-(\d{2})/;

/** Data de hoje no fuso de São Paulo, em AAAA-MM-DD. */
export function todayInSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function parseYmd(ymd: string): { y: number; m: number; d: number } | null {
  const match = YMD.exec(String(ymd || ''));
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function formatYmd(y: number, m: number, d: number) {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function addDaysYmd(ymd: string, days: number): string {
  const parts = parseYmd(ymd);
  if (!parts) return ymd;
  const date = new Date(Date.UTC(parts.y, parts.m - 1, parts.d + days));
  return formatYmd(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** Soma um ciclo (mês ou ano) a uma data AAAA-MM-DD; dia 31 vira o último dia do mês quando preciso. */
export function addCycleYmd(ymd: string, interval: BillingInterval): string {
  const parts = parseYmd(ymd);
  if (!parts) return ymd;
  const months = interval === 'ANNUAL' ? 12 : 1;
  const totalMonths = parts.y * 12 + (parts.m - 1) + months;
  const y = Math.floor(totalMonths / 12);
  const m = (totalMonths % 12) + 1;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return formatYmd(y, m, Math.min(parts.d, lastDay));
}

/** Fim do dia (23:59:59.999) de uma data AAAA-MM-DD no horário de São Paulo (UTC-3, sem horário de verão). */
export function endOfDaySaoPaulo(ymd: string): Date | null {
  const parts = parseYmd(ymd);
  if (!parts) return null;
  return new Date(`${formatYmd(parts.y, parts.m, parts.d)}T23:59:59.999-03:00`);
}

/** Primeira cobrança: hoje, ou hoje + dias de teste grátis. */
export function firstDueDate(now: Date, trialDays: number): string {
  return addDaysYmd(todayInSaoPaulo(now), Math.max(0, Math.floor(trialDays || 0)));
}

/**
 * Fim do período pago depois de uma cobrança paga: vencimento da cobrança + 1 ciclo, até o fim do dia.
 * Usar o vencimento (e não a data do pagamento) torna CONFIRMED e RECEIVED do mesmo pagamento idempotentes.
 */
export function periodEndAfterPayment(dueDate: string, interval: BillingInterval): Date | null {
  return endOfDaySaoPaulo(addCycleYmd(dueDate, interval));
}

/**
 * Endereço de volta do checkout. O Asaas só aceita endereço público com https (recusa http://localhost).
 * Devolve null quando NEXT_PUBLIC_APP_URL não serve.
 */
export function publicHttpsBase(appUrl: string | null | undefined): string | null {
  const value = String(appUrl || '').trim().replace(/\/+$/, '');
  if (!/^https:\/\//i.test(value)) return null;
  if (/^https:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/i.test(value)) return null;
  return value;
}

/** Comparação em tempo constante do token do webhook (cabeçalho asaas-access-token). */
export function tokenMatches(received: string | null | undefined, expected: string | null | undefined): boolean {
  const a = String(received ?? '');
  const b = String(expected ?? '').trim();
  if (!b) return false;
  // Compara sempre o comprimento do esperado para não vazar o tamanho pelo tempo.
  let diff = a.length === b.length ? 0 : 1;
  for (let i = 0; i < b.length; i += 1) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    diff |= ca ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export type AsaasEventEffect =
  | 'paid'
  | 'overdue'
  | 'refunded'
  | 'subscription_canceled'
  | 'subscription_created'
  | 'checkout_paid'
  | 'checkout_closed'
  | 'payment_created'
  | 'ignore';

/** O que cada evento faz. Eventos fora da lista são gravados e ignorados. */
export function effectOfEvent(event: string): AsaasEventEffect {
  switch (String(event || '').toUpperCase()) {
    case 'PAYMENT_CONFIRMED':
    case 'PAYMENT_RECEIVED':
      return 'paid';
    case 'PAYMENT_OVERDUE':
    case 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED':
      return 'overdue';
    case 'PAYMENT_REFUNDED':
    case 'PAYMENT_CHARGEBACK_REQUESTED':
    case 'PAYMENT_CHARGEBACK_DISPUTE':
      return 'refunded';
    case 'SUBSCRIPTION_DELETED':
    case 'SUBSCRIPTION_INACTIVATED':
      return 'subscription_canceled';
    case 'SUBSCRIPTION_CREATED':
      return 'subscription_created';
    case 'CHECKOUT_PAID':
      return 'checkout_paid';
    case 'CHECKOUT_CANCELED':
    case 'CHECKOUT_EXPIRED':
      return 'checkout_closed';
    case 'PAYMENT_CREATED':
    case 'PAYMENT_UPDATED':
      return 'payment_created';
    default:
      return 'ignore';
  }
}

/** Status gravado na tabela de pagamentos a partir do evento. */
export function paymentStatusFromEvent(event: string): string {
  switch (String(event || '').toUpperCase()) {
    case 'PAYMENT_CONFIRMED':
      return 'CONFIRMED';
    case 'PAYMENT_RECEIVED':
      return 'RECEIVED';
    case 'PAYMENT_OVERDUE':
      return 'OVERDUE';
    case 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED':
      return 'REFUSED';
    case 'PAYMENT_REFUNDED':
      return 'REFUNDED';
    case 'PAYMENT_CHARGEBACK_REQUESTED':
    case 'PAYMENT_CHARGEBACK_DISPUTE':
      return 'CHARGEBACK';
    case 'PAYMENT_DELETED':
      return 'DELETED';
    default:
      return 'PENDING';
  }
}

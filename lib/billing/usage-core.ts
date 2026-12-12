/*
 * Regras puras do limite de lançamentos por mês (plano FREE). O mês é o de São Paulo e a contagem é
 * pela DATA DE CRIAÇÃO do lançamento (created_at), não pela data informada no lançamento: lançar com
 * data de outro mês não "foge" do limite (brecha B9).
 */

/** Origens automáticas (projeções de recorrência e de dívidas) não contam no limite do usuário. */
export const AUTOMATIC_TRANSACTION_ORIGINS = ['RECURRENCE', 'DEBT'];

/** Início do mês corrente e do próximo, no fuso de São Paulo (UTC-3, sem horário de verão). */
export function saoPauloMonthRange(now: Date = new Date()): { start: Date; end: Date; monthKey: string } {
  const shifted = new Date(now.getTime() - 3 * 3_600_000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const start = new Date(Date.UTC(year, month, 1, 3, 0, 0, 0));
  const end = new Date(Date.UTC(year, month + 1, 1, 3, 0, 0, 0));
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  return { start, end, monthKey };
}

export type QuotaDecision = {
  allowed: boolean;
  limit: number | null;
  used: number;
  remaining: number | null;
};

export function evaluateQuota(params: { limit: number | null | undefined; used: number; requested?: number }): QuotaDecision {
  const requested = Math.max(1, Math.floor(params.requested ?? 1));
  const used = Math.max(0, Math.floor(params.used || 0));
  if (typeof params.limit !== 'number' || !Number.isFinite(params.limit)) {
    return { allowed: true, limit: null, used, remaining: null };
  }
  const limit = Math.max(0, Math.floor(params.limit));
  return {
    allowed: used + requested <= limit,
    limit,
    used,
    remaining: Math.max(0, limit - used),
  };
}

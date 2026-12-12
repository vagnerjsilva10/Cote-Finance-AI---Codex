/*
 * Vínculo do WhatsApp por código. Regras puras (sem banco e sem rede).
 *
 * O número só fica CONNECTED quando chega, do próprio número, uma mensagem com o código de 6 dígitos
 * mostrado no app ou uma resposta à mensagem de conexão (template). Entrega ou leitura do template não
 * provam que o número é de quem pediu.
 */

import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

export const LINK_CODE_TTL_MS = 15 * 60_000;
export const LINK_CODE_MAX_ATTEMPTS = 5;
export const LINK_CODE_RESEND_INTERVAL_MS = 60_000;

export type PendingLink = {
  phoneNumber: string;
  messageId: string | null;
  requestedAt: string;
  codeHash?: string | null;
  codeExpiresAt?: string | null;
  attempts?: number | null;
};

export type LinkDecision =
  | { result: 'confirmed'; via: 'code' | 'reply' }
  | { result: 'expired' }
  | { result: 'locked' }
  | { result: 'wrong_code' }
  | { result: 'no_match' };

export function generateLinkCode(pickDigit: (max: number) => number = randomInt): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) code += String(pickDigit(10));
  return code;
}

export function hashLinkCode(workspaceId: string, code: string): string {
  return createHash('sha256').update(`cote-whatsapp-link:${workspaceId}:${code}`, 'utf8').digest('hex');
}

/** Acha um código de 6 dígitos no texto ("123456", "123 456" ou "123-456"). */
export function extractLinkCode(text: string | null | undefined): string | null {
  const compact = String(text || '').replace(/(\d)[\s.-](?=\d)/g, '$1');
  const match = /(?:^|\D)(\d{6})(?!\d)/.exec(compact);
  return match ? match[1] : null;
}

function sameHash(a: string, b: string) {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

export function linkExpiresAt(pending: PendingLink): Date | null {
  if (pending.codeExpiresAt) {
    const parsed = new Date(pending.codeExpiresAt);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const requested = new Date(pending.requestedAt);
  return Number.isNaN(requested.getTime()) ? null : new Date(requested.getTime() + LINK_CODE_TTL_MS);
}

/** Pode pedir um novo código? (no máximo 1 por minuto para o mesmo número) */
export function canResendLinkCode(pending: PendingLink | null | undefined, phoneNumber: string, now: Date): boolean {
  if (!pending || pending.phoneNumber !== phoneNumber) return true;
  const requested = new Date(pending.requestedAt).getTime();
  if (!Number.isFinite(requested)) return true;
  return now.getTime() - requested >= LINK_CODE_RESEND_INTERVAL_MS;
}

export function decideLinkConfirmation(params: {
  pending: PendingLink | null | undefined;
  workspaceId: string;
  sender: string;
  code: string | null;
  contextMessageId: string | null;
  now: Date;
}): LinkDecision {
  const { pending } = params;
  if (!pending || pending.phoneNumber !== params.sender) return { result: 'no_match' };

  const isReply = Boolean(params.contextMessageId && pending.messageId && params.contextMessageId === pending.messageId);
  const hasCode = Boolean(params.code && pending.codeHash);
  if (!isReply && !hasCode) return { result: 'no_match' };

  if ((pending.attempts ?? 0) >= LINK_CODE_MAX_ATTEMPTS) return { result: 'locked' };

  const expiresAt = linkExpiresAt(pending);
  if (!expiresAt || params.now.getTime() > expiresAt.getTime()) return { result: 'expired' };

  if (hasCode && sameHash(hashLinkCode(params.workspaceId, params.code as string), pending.codeHash as string)) {
    return { result: 'confirmed', via: 'code' };
  }
  if (isReply) return { result: 'confirmed', via: 'reply' };
  return { result: 'wrong_code' };
}

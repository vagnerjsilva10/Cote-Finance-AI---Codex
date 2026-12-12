import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LINK_CODE_MAX_ATTEMPTS,
  LINK_CODE_TTL_MS,
  canResendLinkCode,
  decideLinkConfirmation,
  extractLinkCode,
  generateLinkCode,
  hashLinkCode,
  type PendingLink,
} from '../../lib/whatsapp/link-code';

const NOW = new Date('2026-12-12T15:00:00.000Z');
const WORKSPACE = 'ws-1';
const PHONE = '5511999998888';

function pending(overrides: Partial<PendingLink> = {}): PendingLink {
  return {
    phoneNumber: PHONE,
    messageId: 'wamid.template',
    requestedAt: new Date(NOW.getTime() - 60_000).toISOString(),
    codeHash: hashLinkCode(WORKSPACE, '482913'),
    codeExpiresAt: new Date(NOW.getTime() + LINK_CODE_TTL_MS - 60_000).toISOString(),
    attempts: 0,
    ...overrides,
  };
}

const decide = (params: Partial<Parameters<typeof decideLinkConfirmation>[0]>) =>
  decideLinkConfirmation({
    pending: pending(),
    workspaceId: WORKSPACE,
    sender: PHONE,
    code: null,
    contextMessageId: null,
    now: NOW,
    ...params,
  });

test('gera 6 dígitos e acha o código no texto', () => {
  const code = generateLinkCode();
  assert.match(code, /^\d{6}$/);
  assert.equal(extractLinkCode('meu código é 482913'), '482913');
  assert.equal(extractLinkCode('482 913'), '482913');
  assert.equal(extractLinkCode('482-913'), '482913');
  assert.equal(extractLinkCode('gastei 50 no mercado'), null);
  assert.equal(extractLinkCode('1234567'), null);
});

test('código certo do próprio número confirma', () => {
  assert.deepEqual(decide({ code: '482913' }), { result: 'confirmed', via: 'code' });
});

test('resposta à mensagem de conexão confirma', () => {
  assert.deepEqual(decide({ contextMessageId: 'wamid.template' }), { result: 'confirmed', via: 'reply' });
});

test('outro número, código errado, expirado ou bloqueado não confirmam', () => {
  assert.equal(decide({ code: '482913', sender: '5511000000000' }).result, 'no_match');
  assert.equal(decide({ code: '111111' }).result, 'wrong_code');
  assert.equal(decide({ code: '482913', workspaceId: 'outro-ws' }).result, 'wrong_code');
  assert.equal(decide({ code: '482913', now: new Date(NOW.getTime() + LINK_CODE_TTL_MS) }).result, 'expired');
  assert.equal(decide({ code: '482913', pending: pending({ attempts: LINK_CODE_MAX_ATTEMPTS }) }).result, 'locked');
  assert.equal(decide({ contextMessageId: 'wamid.outra' }).result, 'no_match');
  assert.equal(decide({ pending: null, code: '482913' }).result, 'no_match');
});

test('mensagem sem código e sem resposta não mexe no vínculo', () => {
  assert.equal(decide({}).result, 'no_match');
});

test('reenvio do código no máximo uma vez por minuto para o mesmo número', () => {
  const recent = pending({ requestedAt: new Date(NOW.getTime() - 30_000).toISOString() });
  assert.equal(canResendLinkCode(recent, PHONE, NOW), false);
  assert.equal(canResendLinkCode(recent, '5511000000000', NOW), true);
  assert.equal(canResendLinkCode(pending({ requestedAt: new Date(NOW.getTime() - 61_000).toISOString() }), PHONE, NOW), true);
  assert.equal(canResendLinkCode(null, PHONE, NOW), true);
});

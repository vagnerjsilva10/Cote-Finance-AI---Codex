import 'server-only';

import { prisma } from '@/lib/prisma';
import { normalizeWhatsappPhone, sendWhatsAppTextMessage } from '@/lib/whatsapp';
import { getWorkspaceWhatsAppConfig, saveWorkspaceWhatsAppConfig } from '@/lib/server/whatsapp-config';
import { logWorkspaceEventSafe } from '@/lib/server/multi-tenant';
import { LINK_CODE_MAX_ATTEMPTS, decideLinkConfirmation, extractLinkCode } from '@/lib/whatsapp/link-code';
import type { NormalizedIncomingWhatsAppMessage } from '@/lib/whatsapp/normalize-incoming-message';

/** Outro workspace já tem este número conectado? */
export async function findOtherWorkspaceWithPhone(phoneNumber: string, exceptWorkspaceId: string) {
  return prisma.workspace.findFirst({
    where: {
      whatsapp_phone_number: phoneNumber,
      whatsapp_status: 'CONNECTED',
      id: { not: exceptWorkspaceId },
    },
    select: { id: true },
  });
}

async function reply(to: string, text: string) {
  try {
    await sendWhatsAppTextMessage({ to, text });
  } catch (error) {
    console.error('WHATSAPP_LINK_REPLY_FAILED', error instanceof Error ? error.message : error);
  }
}

/**
 * Confirma o vínculo do WhatsApp quando chega, do próprio número, o código de 6 dígitos mostrado no app
 * ou uma resposta à mensagem de conexão. Devolve handled=true quando a mensagem era sobre o vínculo
 * (confirmada, código errado, expirado), para ela não seguir para o assistente financeiro.
 */
export async function tryConfirmWhatsAppLink(message: NormalizedIncomingWhatsAppMessage): Promise<{ handled: boolean }> {
  const sender = normalizeWhatsappPhone(message.from);
  if (!sender) return { handled: false };

  const code = message.kind === 'text' ? extractLinkCode(message.text) : null;
  const contextMessageId = message.contextMessageId ?? null;
  if (!code && !contextMessageId) return { handled: false };

  const candidates = await prisma.workspace.findMany({
    where: { whatsapp_phone_number: sender, whatsapp_status: 'CONNECTING' },
    select: { id: true, name: true },
    orderBy: { updated_at: 'desc' },
    take: 5,
  });
  if (candidates.length === 0) return { handled: false };

  const now = new Date();
  let sawExpired = false;
  let sawWrongCode = false;
  let sawLocked = false;

  for (const workspace of candidates) {
    const config = await getWorkspaceWhatsAppConfig(workspace.id);
    const pending = config.pendingConnection;
    const decision = decideLinkConfirmation({
      pending: pending ? { ...pending, phoneNumber: normalizeWhatsappPhone(pending.phoneNumber) || pending.phoneNumber } : null,
      workspaceId: workspace.id,
      sender,
      code,
      contextMessageId,
      now,
    });

    if (decision.result === 'no_match') continue;

    if (decision.result === 'expired') {
      sawExpired = true;
      continue;
    }

    if (decision.result === 'locked') {
      sawLocked = true;
      continue;
    }

    if (decision.result === 'wrong_code') {
      sawWrongCode = true;
      const attempts = (pending?.attempts ?? 0) + 1;
      if (attempts >= LINK_CODE_MAX_ATTEMPTS) {
        await saveWorkspaceWhatsAppConfig({
          workspaceId: workspace.id,
          lastConnectionState: 'failed',
          lastErrorMessage: 'Muitas tentativas com código errado. Peça um novo código no app.',
          lastErrorCategory: 'link_code',
          pendingConnection: null,
        });
        await prisma.workspace.update({
          where: { id: workspace.id },
          data: { whatsapp_status: 'FAILED', whatsapp_connected_at: null },
        });
        sawLocked = true;
      } else if (pending) {
        await saveWorkspaceWhatsAppConfig({
          workspaceId: workspace.id,
          pendingConnection: { ...pending, attempts },
        });
      }
      continue;
    }

    // Confirmado: o número é de quem pediu. Ainda assim, um número só pode estar em um workspace.
    const other = await findOtherWorkspaceWithPhone(sender, workspace.id);
    if (other) {
      await saveWorkspaceWhatsAppConfig({
        workspaceId: workspace.id,
        lastConnectionState: 'failed',
        lastErrorMessage: 'Este número já está conectado a outra conta do Cote Finance AI.',
        lastErrorCategory: 'phone_in_use',
        pendingConnection: null,
      });
      await prisma.workspace.update({
        where: { id: workspace.id },
        data: { whatsapp_status: 'FAILED', whatsapp_connected_at: null },
      });
      await reply(
        sender,
        'Este número já está conectado a outra conta do Cote Finance AI. Desconecte lá antes de conectar aqui.'
      );
      return { handled: true };
    }

    await prisma.workspace.update({
      where: { id: workspace.id },
      data: { whatsapp_status: 'CONNECTED', whatsapp_phone_number: sender, whatsapp_connected_at: now },
    });
    await saveWorkspaceWhatsAppConfig({
      workspaceId: workspace.id,
      lastConnectionState: 'connected',
      lastErrorMessage: null,
      lastErrorCategory: null,
      lastValidatedAt: now.toISOString(),
      pendingConnection: null,
    });
    await logWorkspaceEventSafe({
      workspaceId: workspace.id,
      type: 'workspace.whatsapp.connected',
      payload: { phoneNumber: sender, via: decision.via, messageId: message.messageId },
    });
    await reply(sender, `Pronto! Este WhatsApp está conectado à conta "${workspace.name}" no Cote Finance AI.`);
    return { handled: true };
  }

  if (sawLocked) {
    await reply(sender, 'Muitas tentativas com código errado. Peça um novo código na aba Integrações do app.');
    return { handled: true };
  }
  if (sawExpired) {
    await reply(sender, 'Esse código expirou. Peça um novo na aba Integrações do app.');
    return { handled: true };
  }
  if (sawWrongCode) {
    await reply(sender, 'Código inválido. Confira o código de 6 dígitos mostrado na aba Integrações do app.');
    return { handled: true };
  }
  return { handled: false };
}

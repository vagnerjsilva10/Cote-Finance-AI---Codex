import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  extractMetaMessageAcceptance,
  getUserFacingWhatsAppError,
  getWhatsAppConfig,
  isValidE164Phone,
  normalizeWhatsappPhone,
  sendWhatsAppTemplate,
  verifyWhatsAppConnection,
  WhatsAppApiError,
  WHATSAPP_CONFIG_MISSING_ERROR,
  WHATSAPP_TEMPLATES,
  WHATSAPP_VERIFY_TOKEN_MISSING_ERROR,
} from '@/lib/whatsapp';
import {
  getWorkspaceWhatsAppConfig,
  resolveWorkspaceWhatsAppConfig,
  saveWorkspaceWhatsAppConfig,
} from '@/lib/server/whatsapp-config';
import { logWhatsAppOperationalEvent } from '@/lib/server/whatsapp-observability';
import {
  getWhatsAppCapabilityPolicy,
  hasWhatsAppCapability,
  type WhatsAppCapability,
} from '@/lib/server/whatsapp-capabilities';
import { HttpError, getWorkspacePlan, logWorkspaceEventSafe, resolveWorkspaceContext } from '@/lib/server/multi-tenant';
import { sendWorkspaceWhatsAppDigest } from '@/lib/server/whatsapp-digest';
import { findOtherWorkspaceWithPhone } from '@/lib/server/whatsapp-link';
import {
  LINK_CODE_TTL_MS,
  canResendLinkCode,
  generateLinkCode,
  hashLinkCode,
} from '@/lib/whatsapp/link-code';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type WorkspaceWhatsAppAction = 'connect' | 'disconnect' | 'send_test';

type WorkspaceWhatsAppBody = {
  action?: WorkspaceWhatsAppAction;
  phoneNumber?: string;
};

const REQUIRED_CAPABILITY_BY_ACTION: Partial<Record<WorkspaceWhatsAppAction, WhatsAppCapability>> = {
  connect: 'connect',
  send_test: 'manual_test_send',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

/** Config devolvida ao navegador: sem o hash do código de vínculo. */
function publicConfig<T extends { pendingConnection?: { codeHash?: string | null } | null }>(config: T): T {
  if (!config.pendingConnection) return config;
  return { ...config, pendingConnection: { ...config.pendingConnection, codeHash: null } };
}

function getMetaSummary(error: unknown) {
  if (!(error instanceof WhatsAppApiError)) return null;
  return {
    status: error.status,
    category: error.category,
    message: error.message,
    metaCode: error.metaCode ?? null,
    metaSubcode: error.metaSubcode ?? null,
    fbtraceId: error.fbtraceId ?? null,
    templateName: error.templateName ?? null,
    languageCode: error.languageCode ?? null,
    destination: error.destination,
  };
}

function normalizeWorkspaceConnectionState(params: {
  workspaceStatus: string | null;
  lastConnectionState: string | null;
}) {
  if (params.workspaceStatus === 'CONNECTING') return 'connecting';
  if (params.workspaceStatus === 'CONNECTED') return 'connected';
  if (params.workspaceStatus === 'FAILED') return 'failed';
  if (params.lastConnectionState === 'failed' || params.lastConnectionState === 'error') return 'failed';
  if (params.workspaceStatus === 'DISCONNECTED') return 'disconnected';
  return 'idle';
}

export async function POST(req: Request) {
  try {
    const context = await resolveWorkspaceContext(req);
    const body = ((await req.json().catch(() => ({}))) || {}) as WorkspaceWhatsAppBody;
    const action = body.action;

    if (!action || !['connect', 'disconnect', 'send_test'].includes(action)) {
      return jsonResponse({ error: 'Ação do WhatsApp inválida.' }, 400);
    }

    const workspacePlan = await getWorkspacePlan(context.workspaceId, context.userId);
    const requiredCapability = REQUIRED_CAPABILITY_BY_ACTION[action];

    if (requiredCapability && !hasWhatsAppCapability(workspacePlan, requiredCapability)) {
      const policy = getWhatsAppCapabilityPolicy(requiredCapability);
      return jsonResponse(
        {
          error: policy.message,
          currentPlan: workspacePlan,
          requiredPlan: policy.requiredPlan,
          code: policy.code,
        },
        403
      );
    }

    const currentWorkspace = await prisma.workspace.findUnique({
      where: { id: context.workspaceId },
      select: {
        whatsapp_phone_number: true,
        whatsapp_status: true,
      },
    });

    const persistedConfig = await getWorkspaceWhatsAppConfig(context.workspaceId);

    const normalizedPhone =
      typeof body.phoneNumber === 'string' && body.phoneNumber.trim()
        ? normalizeWhatsappPhone(body.phoneNumber)
        : currentWorkspace?.whatsapp_phone_number ?? null;

    const resolvedConfig = resolveWorkspaceWhatsAppConfig({
      workspaceConfig: persistedConfig,
      connectedPhoneNumber: normalizedPhone,
    });

    const diagnosticBase = {
      numeroConectado: normalizedPhone,
      connectionState: normalizeWorkspaceConnectionState({
        workspaceStatus: currentWorkspace?.whatsapp_status ?? null,
        lastConnectionState: resolvedConfig.lastConnectionState,
      }),
      lastValidatedAt: resolvedConfig.lastValidatedAt,
      lastTestSentAt: resolvedConfig.lastTestSentAt,
      lastErrorMessage: resolvedConfig.lastErrorMessage,
    };

    if (action === 'disconnect') {
      const updatedConfig = await saveWorkspaceWhatsAppConfig({
        workspaceId: context.workspaceId,
        userId: context.userId,
        lastConnectionState: 'disconnected',
        lastErrorMessage: null,
        lastErrorCategory: null,
        pendingConnection: null,
        pendingTest: null,
      });

      await prisma.workspace.update({
        where: { id: context.workspaceId },
        data: {
          whatsapp_phone_number: null,
          whatsapp_status: 'DISCONNECTED',
          whatsapp_connected_at: null,
        },
      });

      await logWorkspaceEventSafe({
        workspaceId: context.workspaceId,
        userId: context.userId,
        type: 'whatsapp.disconnected',
      });

      return jsonResponse({
        success: true,
        message: 'WhatsApp desconectado com sucesso.',
        status: 'DISCONNECTED',
        config: publicConfig(updatedConfig),
        phoneNumber: null,
        diagnostic: {
          ...diagnosticBase,
          numeroConectado: null,
          connectionState: 'disconnected',
          lastErrorMessage: null,
        },
      });
    }

    if (action === 'connect') {
      if (!normalizedPhone) {
        return jsonResponse(
          {
            error: 'Informe um número válido para conectar o WhatsApp.',
            diagnostic: diagnosticBase,
          },
          400
        );
      }

      if (!isValidE164Phone(normalizedPhone)) {
        return jsonResponse(
          {
            error: 'Número inválido. Verifique o formato com DDD.',
            diagnostic: diagnosticBase,
          },
          400
        );
      }

      let phoneNumberId: string | null = null;
      try {
        phoneNumberId = getWhatsAppConfig().phoneNumberId;
      } catch {
        phoneNumberId = null;
      }

      if (phoneNumberId && normalizedPhone === phoneNumberId) {
        return jsonResponse(
          {
            error: 'Número inválido. Verifique o formato com DDD.',
            diagnostic: {
              ...diagnosticBase,
              numeroConectado: normalizedPhone,
            },
          },
          400
        );
      }

      // Idempotência: evita novo envio/template quando já está conectado no mesmo número.
      if (
        currentWorkspace?.whatsapp_status === 'CONNECTED' &&
        currentWorkspace?.whatsapp_phone_number === normalizedPhone
      ) {
        const updatedConfig = await saveWorkspaceWhatsAppConfig({
          workspaceId: context.workspaceId,
          userId: context.userId,
          lastConnectionState: 'connected',
          lastErrorMessage: null,
          lastErrorCategory: null,
          lastValidatedAt: new Date().toISOString(),
        });

        return jsonResponse({
          success: true,
          message: 'WhatsApp já está conectado neste número.',
          status: 'CONNECTED',
          phoneNumber: normalizedPhone,
          config: publicConfig(updatedConfig),
          diagnostic: {
            ...diagnosticBase,
            numeroConectado: normalizedPhone,
            connectionState: 'connected',
            lastValidatedAt: updatedConfig.lastValidatedAt,
            lastErrorMessage: null,
            metaResult: null,
          },
        });
      }

      // Um número só pode estar conectado em um workspace.
      const phoneInUse = await findOtherWorkspaceWithPhone(normalizedPhone, context.workspaceId);
      if (phoneInUse) {
        return jsonResponse(
          {
            error: 'Este número já está conectado a outra conta do Cote Finance AI. Desconecte lá antes de usar aqui.',
            code: 'PHONE_IN_USE',
            diagnostic: diagnosticBase,
          },
          409
        );
      }

      if (!canResendLinkCode(persistedConfig.pendingConnection, normalizedPhone, new Date())) {
        return jsonResponse(
          {
            error: 'Acabamos de enviar um código para este número. Aguarde um minuto para pedir outro.',
            code: 'LINK_CODE_RATE_LIMITED',
            status: currentWorkspace?.whatsapp_status ?? 'CONNECTING',
            diagnostic: diagnosticBase,
          },
          429
        );
      }

      logWhatsAppOperationalEvent('WHATSAPP_CONNECT_START', {
        workspaceId: context.workspaceId,
        destination: normalizedPhone,
        templateName: WHATSAPP_TEMPLATES.CONNECT.name,
        messageId: null,
        statusFinal: 'STARTED',
        failureReason: null,
        deliveryMode: 'template',
      });

      try {
        await verifyWhatsAppConnection();
      } catch (error) {
        const userError = getUserFacingWhatsAppError(error);
        const updatedConfig = await saveWorkspaceWhatsAppConfig({
          workspaceId: context.workspaceId,
          userId: context.userId,
          lastConnectionState: 'failed',
          lastErrorMessage: userError.message,
          lastErrorCategory: error instanceof WhatsAppApiError ? error.category : 'unknown',
          lastValidatedAt: new Date().toISOString(),
          pendingConnection: null,
          pendingTest: null,
        });

        await prisma.workspace.update({
          where: { id: context.workspaceId },
          data: {
            whatsapp_phone_number: normalizedPhone,
            whatsapp_status: 'FAILED',
            whatsapp_connected_at: null,
          },
        });

        return jsonResponse(
          {
            error: userError.message,
            config: publicConfig(updatedConfig),
            diagnostic: {
              ...diagnosticBase,
              numeroConectado: normalizedPhone,
              connectionState: 'failed',
              lastValidatedAt: updatedConfig.lastValidatedAt,
              lastErrorMessage: updatedConfig.lastErrorMessage,
              metaResult: null,
            },
          },
          userError.status
        );
      }

      await prisma.workspace.update({
        where: { id: context.workspaceId },
        data: {
          whatsapp_phone_number: normalizedPhone,
          whatsapp_status: 'CONNECTING',
          whatsapp_connected_at: null,
        },
      });

      await saveWorkspaceWhatsAppConfig({
        workspaceId: context.workspaceId,
        userId: context.userId,
        lastConnectionState: 'connecting',
        lastErrorMessage: null,
        lastErrorCategory: null,
        lastValidatedAt: new Date().toISOString(),
        pendingConnection: null,
        pendingTest: null,
      });

      const activeWorkspaceName =
        context.workspaces.find((workspace) => workspace.id === context.workspaceId)?.name || 'Meu Workspace';

      try {
        const metaResponse = await sendWhatsAppTemplate({
          to: normalizedPhone,
          templateName: WHATSAPP_TEMPLATES.CONNECT.name,
          languageCode: WHATSAPP_TEMPLATES.CONNECT.language,
          variables: ['cliente', activeWorkspaceName],
        });

        const acceptance = extractMetaMessageAcceptance(metaResponse);
        const connectMessageId = acceptance.messageIds[0] ?? null;
        const verificationCode = generateLinkCode();
        const requestedAt = new Date();
        const codeExpiresAt = new Date(requestedAt.getTime() + LINK_CODE_TTL_MS).toISOString();
        let businessPhoneNumber: string | null = null;
        try {
          businessPhoneNumber = getWhatsAppConfig().expectedDisplayPhoneNumber || null;
        } catch {
          businessPhoneNumber = null;
        }

        await logWorkspaceEventSafe({
          workspaceId: context.workspaceId,
          userId: context.userId,
          type: 'whatsapp.connect.requested',
          payload: {
            phoneNumber: normalizedPhone,
            templateName: WHATSAPP_TEMPLATES.CONNECT.name,
            languageCode: WHATSAPP_TEMPLATES.CONNECT.language,
            deliveryMode: 'template',
            metaAccepted: true,
            messageId: connectMessageId,
            messageIds: acceptance.messageIds,
            contactWaIds: acceptance.contactWaIds,
          },
        });

        const updatedConfig = await saveWorkspaceWhatsAppConfig({
          workspaceId: context.workspaceId,
          userId: context.userId,
          lastConnectionState: 'connecting',
          lastErrorMessage: null,
          lastErrorCategory: null,
          lastValidatedAt: new Date().toISOString(),
          pendingConnection: {
            messageId: connectMessageId,
            phoneNumber: normalizedPhone,
            templateName: WHATSAPP_TEMPLATES.CONNECT.name,
            languageCode: WHATSAPP_TEMPLATES.CONNECT.language,
            deliveryMode: 'template',
            requestedAt: requestedAt.toISOString(),
            codeHash: hashLinkCode(context.workspaceId, verificationCode),
            codeExpiresAt,
            attempts: 0,
          },
        });

        logWhatsAppOperationalEvent('WHATSAPP_CONNECT_META_ACCEPTED', {
          workspaceId: context.workspaceId,
          destination: normalizedPhone,
          templateName: WHATSAPP_TEMPLATES.CONNECT.name,
          messageId: connectMessageId,
          statusFinal: 'ACCEPTED',
          failureReason: null,
          deliveryMode: 'template',
        });

        return jsonResponse({
          success: true,
          message: `Para confirmar que o número é seu, envie o código ${verificationCode} pelo WhatsApp para o Cote Finance AI${
            businessPhoneNumber ? ` (${businessPhoneNumber})` : ''
          } ou responda à mensagem que acabamos de enviar. O código vale 15 minutos.`,
          status: 'CONNECTING',
          phoneNumber: normalizedPhone,
          verificationCode,
          codeExpiresAt,
          businessPhoneNumber,
          config: publicConfig(updatedConfig),
          diagnostic: {
            ...diagnosticBase,
            numeroConectado: normalizedPhone,
            connectionState: 'connecting',
            lastValidatedAt: updatedConfig.lastValidatedAt,
            lastErrorMessage: null,
            metaResult: {
              accepted: true,
              httpStatus: 200,
              messageId: connectMessageId,
              messageIds: acceptance.messageIds,
              to: normalizedPhone,
              phoneNumberId,
            },
          },
        });
      } catch (error) {
        const userError = getUserFacingWhatsAppError(error);
        const metaSummary = getMetaSummary(error);

        if (userError.shouldLogInternalDetailsOnly) {
          console.error('WHATSAPP_TEMPLATE_INTERNAL_ERROR', {
            workspaceId: context.workspaceId,
            to: normalizedPhone,
            phoneNumberId,
            meta: metaSummary,
          });
        }

        console.error('WHATSAPP_CONNECT_FAILED', {
          workspaceId: context.workspaceId,
          stage: 'send_message',
          to: normalizedPhone,
          phoneNumberId,
          error: userError.message,
          meta: metaSummary,
        });

        await logWorkspaceEventSafe({
          workspaceId: context.workspaceId,
          userId: context.userId,
          type: 'whatsapp.connect.welcome_failed',
          payload: {
            phoneNumber: normalizedPhone,
            templateName: WHATSAPP_TEMPLATES.CONNECT.name,
            languageCode: WHATSAPP_TEMPLATES.CONNECT.language,
            userFacingCode: userError.code,
            userFacingStatus: userError.status,
            shouldLogInternalDetailsOnly: userError.shouldLogInternalDetailsOnly,
            meta: metaSummary,
          },
        });

        const updatedConfig = await saveWorkspaceWhatsAppConfig({
          workspaceId: context.workspaceId,
          userId: context.userId,
          lastConnectionState: 'failed',
          lastErrorMessage: userError.message,
          lastErrorCategory: error instanceof WhatsAppApiError ? error.category : 'unknown',
          lastValidatedAt: new Date().toISOString(),
          pendingConnection: null,
          pendingTest: null,
        });

        await prisma.workspace.update({
          where: { id: context.workspaceId },
          data: {
            whatsapp_phone_number: normalizedPhone,
            whatsapp_status: 'FAILED',
            whatsapp_connected_at: null,
          },
        });

        return jsonResponse(
          {
            error: userError.message,
            config: publicConfig(updatedConfig),
            diagnostic: {
              ...diagnosticBase,
              numeroConectado: normalizedPhone,
              connectionState: 'failed',
              lastValidatedAt: updatedConfig.lastValidatedAt,
              lastErrorMessage: updatedConfig.lastErrorMessage,
              metaResult: userError.shouldLogInternalDetailsOnly ? null : metaSummary,
            },
          },
          userError.status
        );
      }
    }

    if (!normalizedPhone) {
      return jsonResponse(
        {
          error: 'Conecte o WhatsApp antes de enviar um teste.',
          diagnostic: diagnosticBase,
        },
        400
      );
    }

    try {
      logWhatsAppOperationalEvent('WHATSAPP_TEST_START', {
        workspaceId: context.workspaceId,
        destination: normalizedPhone,
        templateName: resolvedConfig.digestTemplateName,
        messageId: null,
        statusFinal: 'STARTED',
        failureReason: null,
        deliveryMode: 'template',
      });

      const result = await sendWorkspaceWhatsAppDigest({
        workspaceId: context.workspaceId,
        force: true,
        source: 'manual',
        destinationOverride: normalizedPhone,
        resolvedConfig,
      });

      if (!result.sent) {
        const status =
          result.reason === 'plan_not_eligible'
            ? 403
            : result.reason === 'not_connected'
              ? 400
              : result.reason === 'workspace_not_found'
                ? 404
                : 409;

        const policy = getWhatsAppCapabilityPolicy('manual_test_send');
        const errorMessage =
          result.reason === 'plan_not_eligible'
            ? policy.message
            : result.reason === 'not_connected'
              ? 'Conecte o WhatsApp antes de enviar um teste.'
              : result.reason === 'no_content'
                ? 'Ainda não há dados suficientes para montar um resumo de teste.'
                : 'Não foi possível enviar o teste agora.';

        return jsonResponse(
          {
            error: errorMessage,
            code: result.reason === 'plan_not_eligible' ? policy.code : undefined,
            requiredPlan: result.reason === 'plan_not_eligible' ? policy.requiredPlan : undefined,
            diagnostic: {
              ...diagnosticBase,
              metaResult: null,
            },
          },
          status
        );
      }

      const updatedConfig = await saveWorkspaceWhatsAppConfig({
        workspaceId: context.workspaceId,
        userId: context.userId,
        lastConnectionState: 'connected',
        lastErrorMessage: null,
        lastErrorCategory: null,
        lastTestSentAt: new Date().toISOString(),
        pendingTest: {
          messageId: result.messageId,
          phoneNumber: normalizedPhone,
          templateName: result.templateName,
          languageCode: result.deliveryMode === 'template' ? WHATSAPP_TEMPLATES.DIGEST.language : null,
          deliveryMode: result.deliveryMode,
          requestedAt: new Date().toISOString(),
        },
      });

      await logWorkspaceEventSafe({
        workspaceId: context.workspaceId,
        userId: context.userId,
        type: 'whatsapp.test.requested',
        payload: {
          phoneNumber: normalizedPhone,
          messageId: result.messageId,
          messageIds: result.messageIds,
          deliveryMode: result.deliveryMode,
          templateName: result.templateName,
        },
      });

      logWhatsAppOperationalEvent('WHATSAPP_TEST_META_ACCEPTED', {
        workspaceId: context.workspaceId,
        destination: normalizedPhone,
        templateName: result.templateName,
        messageId: result.messageId,
        statusFinal: 'ACCEPTED',
        failureReason: null,
        deliveryMode: result.deliveryMode,
      });

      return jsonResponse({
        success: true,
        message: 'Teste aceito pela Meta. Aguardando confirmação de entrega.',
        config: publicConfig(updatedConfig),
        preview: result.preview,
        deliveryMode: result.deliveryMode,
        diagnostic: {
          ...diagnosticBase,
          connectionState: 'connected',
          lastTestSentAt: updatedConfig.lastTestSentAt,
          lastErrorMessage: null,
          metaResult:
            result.deliveryMode === 'template'
              ? 'Mensagem de teste aceita pela Meta. Aguardando entrega.'
              : 'Mensagem de teste em texto aceita pela Meta. Aguardando entrega.',
        },
      });
    } catch (error) {
      const userError = getUserFacingWhatsAppError(error);
      const keepConnectedState = currentWorkspace?.whatsapp_status === 'CONNECTED';
      const nextConnectionState = keepConnectedState ? 'connected' : 'failed';
      const updatedConfig = await saveWorkspaceWhatsAppConfig({
        workspaceId: context.workspaceId,
        userId: context.userId,
        lastConnectionState: nextConnectionState,
        lastErrorMessage: userError.message,
        lastErrorCategory: error instanceof WhatsAppApiError ? error.category : 'unknown',
        pendingTest: null,
      });

      return jsonResponse(
        {
          error: userError.message,
          config: publicConfig(updatedConfig),
          diagnostic: {
            ...diagnosticBase,
            connectionState: nextConnectionState,
            lastErrorMessage: updatedConfig.lastErrorMessage,
            metaResult: null,
          },
        },
        userError.status
      );
    }
  } catch (error: unknown) {
    if (error instanceof HttpError) {
      return jsonResponse({ error: error.message }, error.status);
    }

    console.error('WhatsApp workspace route error:', error);

    if (
      error instanceof Error &&
      (error.message === WHATSAPP_CONFIG_MISSING_ERROR ||
        error.message === WHATSAPP_VERIFY_TOKEN_MISSING_ERROR)
    ) {
      return jsonResponse({ error: error.message }, 500);
    }

    return jsonResponse(
      {
        error: error instanceof Error ? error.message : 'Falha ao processar a integração do WhatsApp.',
      },
      500
    );
  }
}

import 'server-only';
import { Prisma } from '@prisma/client';
import { asPrismaServiceUnavailableError, assertPrismaAvailable, prisma } from '@/lib/prisma';
import { getSupabaseClient } from '@/lib/supabase';
import { setupUser } from '@/lib/auth-setup';
import { PLAN_LIMITS, type WorkspacePlan } from '@/lib/billing/limits';
import { getEntitlement, normalizeBillingPlan } from '@/lib/billing/entitlement';
import { getUserLifecycleStatus, getWorkspaceLifecycleStatus } from '@/lib/server/superadmin-governance';

export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER';
export { PLAN_LIMITS };
export type { WorkspacePlan };

export type WorkspaceSummary = {
  id: string;
  name: string;
  role: WorkspaceRole;
};

export type WorkspaceContext = {
  userId: string;
  email: string | null;
  workspaceId: string;
  role: WorkspaceRole;
  workspaces: WorkspaceSummary[];
};

export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function normalizePlan(value: string | null | undefined): WorkspacePlan {
  return normalizeBillingPlan(value);
}

function readBearerToken(req: Request) {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  return authHeader.slice('Bearer '.length).trim();
}

function readWorkspaceHint(req: Request) {
  const headerWorkspaceId = req.headers.get('x-workspace-id')?.trim();
  if (headerWorkspaceId) return headerWorkspaceId;

  const url = new URL(req.url);
  const queryWorkspaceId = url.searchParams.get('workspaceId')?.trim();
  if (queryWorkspaceId) return queryWorkspaceId;

  return null;
}

function isMissingTableError(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === 'P2021' || error.code === 'P2022';
  }
  const message = error instanceof Error ? error.message : String(error || '');
  return /does not exist|relation .* does not exist|table .* doesn't exist|column .* does not exist/i.test(
    message
  );
}

function throwWorkspaceDatabaseError(error: unknown): never {
  const prismaError = asPrismaServiceUnavailableError(error);
  if (prismaError) {
    throw new HttpError(503, prismaError.message);
  }
  throw error instanceof Error ? error : new Error(String(error || 'Unknown workspace database error'));
}

async function findWorkspaceMemberships(userId: string) {
  assertPrismaAvailable();

  try {
    return await prisma.workspaceMember.findMany({
      where: { user_id: userId },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        workspace: {
          created_at: 'asc',
        },
      },
    });
  } catch (error) {
    if (asPrismaServiceUnavailableError(error)) {
      throwWorkspaceDatabaseError(error);
    }

    if (!isMissingTableError(error)) throw error;

    try {
      return await prisma.workspaceMember.findMany({
        where: { user_id: userId },
        include: {
          workspace: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: {
          workspace_id: 'asc',
        },
      });
    } catch (fallbackError) {
      if (asPrismaServiceUnavailableError(fallbackError)) {
        throwWorkspaceDatabaseError(fallbackError);
      }
      throw fallbackError;
    }
  }
}

// Cada chamada da API validava o token no Supabase (ida e volta pela internet). O mesmo token, já validado,
// fica guardado 60 s por instância: a tela inicial faz várias chamadas seguidas e só a primeira paga essa ida.
// Nunca guarda além da validade do próprio token.
const TTL_TOKEN_MS = 60_000;
const tokensValidados = new Map<string, { ate: number; id: string; email: string | null }>();

function expiracaoDoToken(token: string) {
  try {
    const corpo = JSON.parse(Buffer.from(token.split('.')[1] || '', 'base64url').toString('utf8')) as { exp?: number };
    return typeof corpo.exp === 'number' ? corpo.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

async function validaToken(token: string) {
  const agora = Date.now();
  const guardado = tokensValidados.get(token);
  if (guardado && guardado.ate > agora) return { id: guardado.id, email: guardado.email };

  const supabase = getSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);
  if (error || !user?.id) return null;

  const exp = expiracaoDoToken(token);
  const ate = Math.min(agora + TTL_TOKEN_MS, exp || agora + TTL_TOKEN_MS);
  if (tokensValidados.size > 1000) tokensValidados.clear();
  tokensValidados.set(token, { ate, id: user.id, email: user.email ?? null });
  return { id: user.id, email: user.email ?? null };
}

export async function requireAuthenticatedUser(req: Request) {
  const token = readBearerToken(req);
  if (!token) {
    throw new HttpError(401, 'Unauthorized');
  }

  const user = await validaToken(token);
  if (!user) {
    throw new HttpError(401, 'Unauthorized');
  }

  const lifecycle = await getUserLifecycleStatus(user.id);
  if (lifecycle.status === 'SUSPENDED') {
    throw new HttpError(423, lifecycle.reason || 'Usuário suspenso temporariamente pelo administrador.');
  }
  if (lifecycle.status === 'BLOCKED') {
    throw new HttpError(423, lifecycle.reason || 'Usuário bloqueado pelo administrador.');
  }

  return {
    userId: user.id,
    email: user.email,
    token,
  };
}

export async function resolveWorkspaceContext(req: Request): Promise<WorkspaceContext> {
  const authUser = await requireAuthenticatedUser(req);

  let memberships = await findWorkspaceMemberships(authUser.userId);

  if (memberships.length === 0 && authUser.email) {
    await setupUser({
      id: authUser.userId,
      email: authUser.email,
    });
    memberships = await findWorkspaceMemberships(authUser.userId);
  }

  if (memberships.length === 0) {
    throw new HttpError(404, 'Workspace not found');
  }

  const workspaceHint = readWorkspaceHint(req);
  const hintedMembership = workspaceHint
    ? memberships.find((item) => item.workspace_id === workspaceHint)
    : null;

  if (workspaceHint && !hintedMembership) {
    throw new HttpError(403, 'Workspace access denied');
  }

  const membership = hintedMembership || memberships[0];

  if (!membership) {
    throw new HttpError(403, 'Workspace access denied');
  }

  const lifecycle = await getWorkspaceLifecycleStatus(membership.workspace_id);
  if (lifecycle.status === 'SUSPENDED') {
    throw new HttpError(423, lifecycle.reason || 'Workspace suspenso temporariamente pelo administrador.');
  }

  return {
    userId: authUser.userId,
    email: authUser.email,
    workspaceId: membership.workspace_id,
    role: (membership.role as WorkspaceRole) || 'MEMBER',
    workspaces: memberships.map((item) => ({
      id: item.workspace.id,
      name: item.workspace.name,
      role: (item.role as WorkspaceRole) || 'MEMBER',
    })),
  };
}

/**
 * Plano que vale agora para o workspace. Usa getEntitlement (fonte única: WorkspaceSubscription, com
 * validade, teste grátis e carência). O plano do usuário não dá mais acesso (fim da brecha B1).
 * userId fica na assinatura por compatibilidade com quem já chama.
 */
export async function getWorkspacePlan(workspaceId: string, _userId?: string): Promise<WorkspacePlan> {
  assertPrismaAvailable();
  try {
    const entitlement = await getEntitlement(workspaceId);
    return entitlement.plan;
  } catch (error) {
    if (asPrismaServiceUnavailableError(error)) {
      throwWorkspaceDatabaseError(error);
    }
    if (!isMissingTableError(error)) {
      throw error;
    }
    return 'FREE';
  }
}

export function requireWorkspaceRole(
  context: Pick<WorkspaceContext, 'role'>,
  roles: WorkspaceRole[],
  message = 'Você não tem permissão para esta ação nesta conta.'
) {
  if (!roles.includes(context.role)) {
    throw new HttpError(403, message);
  }
}

export async function upsertWorkspaceSubscriptionSafe(params: {
  workspaceId: string;
  plan: WorkspacePlan;
  status: 'ACTIVE' | 'CANCELED' | 'INCOMPLETE';
  currentPeriodEnd?: Date | null;
}) {
  try {
    return await prisma.workspaceSubscription.upsert({
      where: { workspace_id: params.workspaceId },
      update: {
        plan: params.plan,
        status: params.status,
        current_period_end: params.currentPeriodEnd ?? null,
      },
      create: {
        workspace_id: params.workspaceId,
        plan: params.plan,
        status: params.status,
        current_period_end: params.currentPeriodEnd ?? null,
      },
    });
  } catch (error) {
    if (asPrismaServiceUnavailableError(error)) {
      return null;
    }
    if (isMissingTableError(error)) return null;
    throw error;
  }
}

export async function getWorkspacePreference(workspaceId: string, userId: string) {
  assertPrismaAvailable();

  try {
    const preference = await prisma.workspacePreference.findUnique({
      where: { workspace_id: workspaceId },
      select: {
        onboarding_completed: true,
        onboarding_dismissed: true,
        objective: true,
        financial_profile: true,
        ai_suggestions_enabled: true,
      },
    });

    if (preference) return preference;
  } catch (error) {
    if (asPrismaServiceUnavailableError(error)) {
      throwWorkspaceDatabaseError(error);
    }
    if (!isMissingTableError(error)) {
      throw error;
    }
  }

  let profile: { tutorial_completed: boolean | null } | null = null;
  try {
    profile = await prisma.profile.findUnique({
      where: { user_id: userId },
      select: { tutorial_completed: true },
    });
  } catch (error) {
    if (asPrismaServiceUnavailableError(error)) {
      throwWorkspaceDatabaseError(error);
    }
    if (!isMissingTableError(error)) {
      throw error;
    }
  }

  return {
    onboarding_completed: Boolean(profile?.tutorial_completed),
    onboarding_dismissed: Boolean(profile?.tutorial_completed),
    objective: null,
    financial_profile: null,
    ai_suggestions_enabled: true,
  };
}

export async function upsertWorkspacePreferenceSafe(params: {
  workspaceId: string;
  onboardingCompleted?: boolean;
  onboardingDismissed?: boolean;
  objective?: string | null;
  financialProfile?: string | null;
  aiSuggestionsEnabled?: boolean;
  userId?: string;
}) {
  try {
    return await prisma.workspacePreference.upsert({
      where: { workspace_id: params.workspaceId },
      update: {
        onboarding_completed:
          typeof params.onboardingCompleted === 'boolean'
            ? params.onboardingCompleted
            : undefined,
        onboarding_dismissed:
          typeof params.onboardingDismissed === 'boolean'
            ? params.onboardingDismissed
            : undefined,
        objective: params.objective ?? undefined,
        financial_profile: params.financialProfile ?? undefined,
        ai_suggestions_enabled:
          typeof params.aiSuggestionsEnabled === 'boolean'
            ? params.aiSuggestionsEnabled
            : undefined,
      },
      create: {
        workspace_id: params.workspaceId,
        onboarding_completed: Boolean(params.onboardingCompleted),
        onboarding_dismissed:
          typeof params.onboardingDismissed === 'boolean'
            ? params.onboardingDismissed
            : Boolean(params.onboardingCompleted),
        objective: params.objective ?? undefined,
        financial_profile: params.financialProfile ?? undefined,
        ai_suggestions_enabled:
          typeof params.aiSuggestionsEnabled === 'boolean'
            ? params.aiSuggestionsEnabled
            : true,
      },
    });
  } catch (error) {
    if (asPrismaServiceUnavailableError(error)) {
      return null;
    }
    if (!isMissingTableError(error)) {
      throw error;
    }

    if (params.userId && typeof params.onboardingCompleted === 'boolean') {
      try {
        await prisma.profile.upsert({
          where: { user_id: params.userId },
          update: {
            tutorial_completed: params.onboardingCompleted,
          },
          create: {
            user_id: params.userId,
            tutorial_completed: params.onboardingCompleted,
            plan: 'FREE',
          },
        });
      } catch (profileError) {
        if (!asPrismaServiceUnavailableError(profileError)) {
          throw profileError;
        }
      }
    }
    return null;
  }
}

export async function logWorkspaceEventSafe(params: {
  workspaceId: string;
  userId?: string | null;
  type: string;
  payload?: Prisma.InputJsonObject;
}) {
  try {
    await prisma.workspaceEvent.create({
      data: {
        workspace_id: params.workspaceId,
        user_id: params.userId ?? undefined,
        type: params.type,
        payload: params.payload,
      },
    });
  } catch (error) {
    if (asPrismaServiceUnavailableError(error)) {
      return;
    }
    if (!isMissingTableError(error)) {
      console.error('Workspace event write failed:', error);
    }
  }
}

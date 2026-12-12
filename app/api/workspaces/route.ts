import { NextResponse } from 'next/server';
import { asPrismaServiceUnavailableError, prisma } from '@/lib/prisma';
import {
  HttpError,
  getWorkspacePlan,
  getWorkspacePreference,
  logWorkspaceEventSafe,
  requireAuthenticatedUser,
  resolveWorkspaceContext,
  upsertWorkspacePreferenceSafe,
  upsertWorkspaceSubscriptionSafe,
} from '@/lib/server/multi-tenant';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request) {
  try {
    const context = await resolveWorkspaceContext(req);

    const workspaces = await Promise.all(
      context.workspaces.map(async (workspace) => {
        const [plan, preference] = await Promise.all([
          getWorkspacePlan(workspace.id, context.userId),
          getWorkspacePreference(workspace.id, context.userId),
        ]);

        return {
          id: workspace.id,
          name: workspace.name,
          role: workspace.role,
          plan,
          onboardingCompleted: Boolean(preference.onboarding_completed),
        };
      })
    );

    return NextResponse.json({
      workspaces,
      activeWorkspaceId: context.workspaceId,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const prismaError = asPrismaServiceUnavailableError(error);
    if (prismaError) {
      return NextResponse.json({ error: prismaError.message }, { status: 503 });
    }

    console.error('Workspaces GET Error:', error);
    return NextResponse.json({ error: 'Failed to fetch workspaces' }, { status: 500 });
  }
}

type CreateWorkspaceBody = {
  name?: string;
};

type DeleteWorkspaceBody = {
  workspaceId?: string;
  confirmationName?: string;
};

/** Cada usuário pode ser dono de no máximo esta quantidade de contas no plano gratuito (evita multiplicar limites). */
const MAX_OWNED_FREE_WORKSPACES = 1;

async function countOwnedFreeWorkspaces(userId: string) {
  const owned = await prisma.workspaceMember.findMany({
    where: { user_id: userId, role: 'OWNER' },
    select: { workspace_id: true },
  });
  let free = 0;
  for (const membership of owned) {
    const plan = await getWorkspacePlan(membership.workspace_id, userId);
    if (plan === 'FREE') free += 1;
  }
  return free;
}

export async function POST(req: Request) {
  try {
    const authUser = await requireAuthenticatedUser(req);
    const body = (await req.json().catch(() => null)) as CreateWorkspaceBody | null;
    const name = body?.name?.trim() || 'Nova Conta';

    // Workspace novo nasce FREE: o plano pago de outra conta não é copiado (brecha B1).
    const ownedFree = await countOwnedFreeWorkspaces(authUser.userId);
    if (ownedFree >= MAX_OWNED_FREE_WORKSPACES) {
      throw new HttpError(
        409,
        'Você já tem uma conta no plano gratuito. Assine um plano nela (ou exclua-a) antes de criar outra conta.'
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({
        data: {
          name,
        },
        select: {
          id: true,
          name: true,
        },
      });

      await tx.workspaceMember.create({
        data: {
          workspace_id: workspace.id,
          user_id: authUser.userId,
          role: 'OWNER',
        },
      });

      await tx.wallet.create({
        data: {
          workspace_id: workspace.id,
          name: 'Carteira Principal',
          type: 'CASH',
          balance: 0,
        },
      });

      return workspace;
    });

    await Promise.allSettled([
      upsertWorkspaceSubscriptionSafe({
        workspaceId: created.id,
        plan: 'FREE',
        status: 'ACTIVE',
      }),
      upsertWorkspacePreferenceSafe({
        workspaceId: created.id,
        onboardingCompleted: false,
        aiSuggestionsEnabled: true,
        userId: authUser.userId,
      }),
      logWorkspaceEventSafe({
        workspaceId: created.id,
        userId: authUser.userId,
        type: 'workspace.created',
        payload: {
          source: 'api/workspaces',
        },
      }),
    ]);

    return NextResponse.json(
      {
        workspace: created,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const prismaError = asPrismaServiceUnavailableError(error);
    if (prismaError) {
      return NextResponse.json({ error: prismaError.message }, { status: 503 });
    }

    console.error('Workspaces POST Error:', error);
    return NextResponse.json({ error: 'Failed to create workspace' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const context = await resolveWorkspaceContext(req);
    const body = (await req.json().catch(() => null)) as DeleteWorkspaceBody | null;
    const url = new URL(req.url);

    const workspaceId =
      body?.workspaceId?.trim() || url.searchParams.get('id')?.trim() || context.workspaceId;

    const targetWorkspace = context.workspaces.find((workspace) => workspace.id === workspaceId);
    if (!targetWorkspace) {
      throw new HttpError(403, 'Workspace access denied');
    }

    if (targetWorkspace.role !== 'OWNER') {
      throw new HttpError(403, 'Somente o proprietário pode excluir este workspace.');
    }

    const remainingWorkspaces = context.workspaces.filter((workspace) => workspace.id !== workspaceId);
    if (remainingWorkspaces.length === 0) {
      throw new HttpError(409, 'Crie outra conta antes de excluir este workspace.');
    }

    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, name: true },
    });
    if (!workspace) {
      throw new HttpError(404, 'Workspace not found');
    }

    const confirmationName = body?.confirmationName?.trim() || '';
    if (confirmationName !== workspace.name) {
      throw new HttpError(400, 'Digite o nome do workspace exatamente para confirmar a exclusão.');
    }

    await prisma.$transaction(async (tx) => {
      await tx.workspaceEvent.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.dashboardReadModel.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.calendarEventReadModel.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.dailyCashProjection.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.categorySuggestion.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.recurrenceRule.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.financialEvent.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.transaction.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.investment.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.goal.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.recurringDebt.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.debt.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.wallet.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.workspacePreference.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.workspaceSubscription.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.workspaceMember.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.marketingAttribution.deleteMany({
        where: { workspace_id: workspace.id },
      });
      await tx.workspace.delete({
        where: { id: workspace.id },
      });
    });

    return NextResponse.json({
      ok: true,
      deletedWorkspaceId: workspace.id,
      deletedWorkspaceName: workspace.name,
      nextWorkspaceId: remainingWorkspaces[0]?.id || null,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const prismaError = asPrismaServiceUnavailableError(error);
    if (prismaError) {
      return NextResponse.json({ error: prismaError.message }, { status: 503 });
    }

    console.error('Workspaces DELETE Error:', error);
    return NextResponse.json({ error: 'Failed to delete workspace' }, { status: 500 });
  }
}

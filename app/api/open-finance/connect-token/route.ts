import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { HttpError, getWorkspacePlan, resolveWorkspaceContext } from '@/lib/server/multi-tenant';
import { criarConnectToken, pluggyConfigurado } from '@/lib/server/pluggy';
import { acessoOpenFinance } from '@/lib/server/open-finance';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function urlDoWebhook() {
  const base = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/$/, '');
  return /^https:\/\//.test(base) ? `${base}/api/open-finance/webhook` : null;
}

// Token de 30 minutos para abrir o widget da Pluggy. Com { conexaoId } abre a mesma conexão para reconectar.
export async function POST(req: Request) {
  try {
    const context = await resolveWorkspaceContext(req);
    if (!pluggyConfigurado()) return NextResponse.json({ error: 'Open Finance ainda não está disponível.' }, { status: 503 });
    const plano = await getWorkspacePlan(context.workspaceId, context.userId);
    if (!acessoOpenFinance(context.email, plano).liberado) {
      return NextResponse.json({ error: 'Conectar o banco faz parte do plano Pro.', code: 'PLAN_REQUIRED' }, { status: 403 });
    }
    const corpo = (await req.json().catch(() => ({}))) as { conexaoId?: unknown };
    let itemId: string | null = null;
    if (typeof corpo.conexaoId === 'string' && corpo.conexaoId) {
      const conexao = await prisma.bankConnection.findFirst({ where: { id: corpo.conexaoId, workspace_id: context.workspaceId }, select: { item_id: true } });
      if (!conexao) return NextResponse.json({ error: 'Conexão não encontrada.' }, { status: 404 });
      itemId = conexao.item_id;
    }
    const accessToken = await criarConnectToken({ clientUserId: context.workspaceId, itemId, webhookUrl: urlDoWebhook() });
    return NextResponse.json({ accessToken, itemId, sandbox: process.env.PLUGGY_SANDBOX === '1' });
  } catch (error) {
    if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('[api/open-finance/connect-token]', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Não foi possível abrir a conexão com o banco agora.' }, { status: 502 });
  }
}

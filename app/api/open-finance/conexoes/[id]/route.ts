import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { HttpError, resolveWorkspaceContext } from '@/lib/server/multi-tenant';
import { apagarItem } from '@/lib/server/pluggy';
import { listarConexoes } from '@/lib/server/open-finance';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Desconectar: apaga o acesso na Pluggy. Os lançamentos e as carteiras que vieram do banco ficam no app.
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await resolveWorkspaceContext(req);
    const { id } = await params;
    const conexao = await prisma.bankConnection.findFirst({ where: { id, workspace_id: context.workspaceId } });
    if (!conexao) return NextResponse.json({ error: 'Conexão não encontrada.' }, { status: 404 });
    await apagarItem(conexao.item_id).catch((erro) => {
      if ((erro as { status?: number })?.status !== 404) throw erro;
    });
    await prisma.bankConnection.update({ where: { id: conexao.id }, data: { status: 'DELETED' } });
    return NextResponse.json({ conexoes: await listarConexoes(context.workspaceId) });
  } catch (error) {
    if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('[api/open-finance/conexoes/:id]', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Não foi possível desconectar o banco agora.' }, { status: 500 });
  }
}

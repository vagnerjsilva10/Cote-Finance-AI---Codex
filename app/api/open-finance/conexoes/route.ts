import { NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { HttpError, resolveWorkspaceContext } from '@/lib/server/multi-tenant';
import { buscarItem, pluggyConfigurado } from '@/lib/server/pluggy';
import { listarConexoes, sincronizarConexao } from '@/lib/server/open-finance';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

/*
  Depois que o widget conecta, o navegador manda o itemId. O servidor confere na Pluggy que o item é deste workspace
  (clientUserId = id do workspace, gravado no connect token) antes de salvar, e já começa a primeira sincronização.
*/
export async function POST(req: Request) {
  try {
    const context = await resolveWorkspaceContext(req);
    if (!pluggyConfigurado()) return NextResponse.json({ error: 'Open Finance ainda não está disponível.' }, { status: 503 });
    const corpo = (await req.json().catch(() => ({}))) as { itemId?: unknown };
    const itemId = typeof corpo.itemId === 'string' ? corpo.itemId.trim() : '';
    if (!itemId) return NextResponse.json({ error: 'Conexão inválida.' }, { status: 400 });

    const item = await buscarItem(itemId);
    if (item.clientUserId !== context.workspaceId) {
      return NextResponse.json({ error: 'Esta conexão não pertence a esta conta.' }, { status: 403 });
    }
    const existente = await prisma.bankConnection.findUnique({ where: { provider_item_id: { provider: 'PLUGGY', item_id: itemId } } });
    if (existente && existente.workspace_id !== context.workspaceId) {
      return NextResponse.json({ error: 'Esta conexão não pertence a esta conta.' }, { status: 403 });
    }
    const dados = {
      status: String(item.status || 'UPDATING').toUpperCase(),
      connector_id: item.connector?.id ?? null,
      connector_name: item.connector?.name ?? null,
      connector_logo: item.connector?.imageUrl ?? null,
      error_message: null,
    };
    const conexao = existente
      ? await prisma.bankConnection.update({ where: { id: existente.id }, data: dados })
      : await prisma.bankConnection.create({
          data: { ...dados, workspace_id: context.workspaceId, provider: 'PLUGGY', item_id: itemId, created_by: context.userId },
        });

    after(async () => {
      await sincronizarConexao(conexao.id);
    });
    return NextResponse.json({ conexoes: await listarConexoes(context.workspaceId) });
  } catch (error) {
    if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('[api/open-finance/conexoes]', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Não foi possível salvar a conexão com o banco.' }, { status: 500 });
  }
}

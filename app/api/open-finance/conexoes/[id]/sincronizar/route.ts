import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { HttpError, resolveWorkspaceContext } from '@/lib/server/multi-tenant';
import { atualizarItem } from '@/lib/server/pluggy';
import { listarConexoes, sincronizarConexao } from '@/lib/server/open-finance';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

/*
  "Sincronizar agora": primeiro importa o que a Pluggy já tem (ela atualiza cada banco sozinha uma vez por dia).
  Se a última leitura tem mais de 4 horas, também pede dados novos ao banco; quando o banco responder, o webhook
  (ou o acompanhamento da tela, em GET /api/open-finance) importa o resto.
*/
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await resolveWorkspaceContext(req);
    const { id } = await params;
    const conexao = await prisma.bankConnection.findFirst({ where: { id, workspace_id: context.workspaceId, status: { not: 'DELETED' } } });
    if (!conexao) return NextResponse.json({ error: 'Conexão não encontrada.' }, { status: 404 });
    if (conexao.last_sync_at && Date.now() - conexao.last_sync_at.getTime() < 60 * 1000) {
      return NextResponse.json({ resultado: { status: conexao.status, contas: 0, importados: 0 }, conexoes: await listarConexoes(context.workspaceId) });
    }
    const leituraAntiga = !conexao.last_sync_at || Date.now() - conexao.last_sync_at.getTime() > 4 * 60 * 60 * 1000;
    const resultado = await sincronizarConexao(conexao.id);
    if (leituraAntiga && !resultado.erro && !resultado.ocupada && resultado.status === 'UPDATED') {
      const item = await atualizarItem(conexao.item_id).catch(() => null);
      if (item) {
        await prisma.bankConnection.update({ where: { id: conexao.id }, data: { status: String(item.status || 'UPDATING').toUpperCase() } });
      }
    }
    return NextResponse.json({ resultado, conexoes: await listarConexoes(context.workspaceId) });
  } catch (error) {
    if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('[api/open-finance/sincronizar]', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Não foi possível sincronizar agora.' }, { status: 500 });
  }
}

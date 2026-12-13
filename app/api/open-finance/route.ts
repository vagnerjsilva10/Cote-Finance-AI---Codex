import { NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { asPrismaServiceUnavailableError } from '@/lib/prisma';
import { HttpError, getWorkspacePlan, resolveWorkspaceContext } from '@/lib/server/multi-tenant';
import { pluggyConfigurado } from '@/lib/server/pluggy';
import { acessoOpenFinance, listarConexoes, sincronizarConexao, tabelaAusente } from '@/lib/server/open-finance';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

/*
  Estado do Open Finance do workspace:
  - disponivel: as credenciais da Pluggy estão no servidor e a tabela BankConnection existe
  - liberado: o plano do workspace permite conectar banco (Pro e Premium)
  - conexoes: bancos conectados, com status e última sincronização
  A tela chama esta rota a cada poucos segundos enquanto um banco está atualizando. Para não depender só do webhook,
  uma conexão parada em UPDATING há mais de 15 s (ou pronta e nunca lida) ganha uma sincronização depois da resposta.
*/
export async function GET(req: Request) {
  try {
    const context = await resolveWorkspaceContext(req);
    const plano = await getWorkspacePlan(context.workspaceId, context.userId);
    const { visivel, liberado } = acessoOpenFinance(context.email, plano);
    if (!pluggyConfigurado() || !visivel) return NextResponse.json({ disponivel: false, liberado, conexoes: [] });
    try {
      const conexoes = await listarConexoes(context.workspaceId);
      const limite = new Date(Date.now() - 15 * 1000);
      const pendentes = await prisma.bankConnection.findMany({
        where: {
          workspace_id: context.workspaceId,
          updated_at: { lt: limite },
          OR: [{ status: 'UPDATING' }, { status: 'UPDATED', last_sync_at: null }],
          AND: [{ OR: [{ syncing_until: null }, { syncing_until: { lt: new Date() } }] }],
        },
        select: { id: true },
        take: 3,
      });
      if (pendentes.length > 0) {
        after(async () => {
          for (const { id } of pendentes) await sincronizarConexao(id);
        });
      }
      return NextResponse.json({ disponivel: true, liberado, sandbox: process.env.PLUGGY_SANDBOX === '1', conexoes });
    } catch (erro) {
      if (tabelaAusente(erro)) return NextResponse.json({ disponivel: false, liberado, conexoes: [] });
      throw erro;
    }
  } catch (error) {
    if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (asPrismaServiceUnavailableError(error)) return NextResponse.json({ error: 'Banco de dados indisponível agora.' }, { status: 503 });
    console.error('[api/open-finance]', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Não foi possível carregar o Open Finance.' }, { status: 500 });
  }
}

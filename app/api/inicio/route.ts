import { NextResponse } from 'next/server';
import { asPrismaServiceUnavailableError } from '@/lib/prisma';
import { montarInicio } from '@/lib/server/inicio';
import { HttpError, resolveWorkspaceContext } from '@/lib/server/multi-tenant';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Tela Início: tudo numa chamada (saldo, previsão, livre por dia, contas, categorias, dívidas, metas, como começar).
export async function GET(req: Request) {
  try {
    const context = await resolveWorkspaceContext(req);
    const dados = await montarInicio(context.workspaceId);
    return NextResponse.json(dados, { headers: { 'cache-control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const indisponivel = asPrismaServiceUnavailableError(error);
    if (indisponivel) {
      return NextResponse.json({ error: 'O banco de dados está indisponível agora. Tente de novo em instantes.' }, { status: 503 });
    }
    console.error('[api/inicio]', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Não foi possível montar o resumo do mês.' }, { status: 500 });
  }
}

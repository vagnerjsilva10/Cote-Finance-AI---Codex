import { NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { assinaturaValida } from '@/lib/server/pluggy';
import { sincronizarConexao, tabelaAusente } from '@/lib/server/open-finance';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

/*
  Webhook da Pluggy (cadastrado no painel dela, apontando para /api/open-finance/webhook).
  Só aceita chamadas assinadas com PLUGGY_WEBHOOK_SECRET. Responde na hora e sincroniza depois (after).
  item/updated e transactions/* → sincroniza; item/error e item/login_error → guarda o status; item/deleted → marca.
*/
export async function POST(req: Request) {
  const segredo = process.env.PLUGGY_WEBHOOK_SECRET || '';
  const corpo = await req.text();
  if (!segredo || !assinaturaValida(corpo, req.headers.get('x-pluggy-signature'), segredo)) {
    return NextResponse.json({ error: 'assinatura inválida' }, { status: 401 });
  }

  let evento: { event?: string; itemId?: string; error?: { message?: string } } = {};
  try {
    evento = JSON.parse(corpo);
  } catch {
    return NextResponse.json({ ok: true });
  }
  const itemId = typeof evento.itemId === 'string' ? evento.itemId : '';
  if (!itemId) return NextResponse.json({ ok: true });

  try {
    const conexao = await prisma.bankConnection.findUnique({ where: { provider_item_id: { provider: 'PLUGGY', item_id: itemId } } });
    if (!conexao || conexao.status === 'DELETED') return NextResponse.json({ ok: true });
    const tipo = String(evento.event || '');
    if (tipo === 'item/deleted') {
      await prisma.bankConnection.update({ where: { id: conexao.id }, data: { status: 'DELETED' } });
    } else if (tipo === 'item/error' || tipo === 'item/login_error' || tipo === 'item/waiting_user_input') {
      await prisma.bankConnection.update({
        where: { id: conexao.id },
        data: {
          status: tipo === 'item/waiting_user_input' ? 'WAITING_USER_INPUT' : tipo === 'item/login_error' ? 'LOGIN_ERROR' : 'OUTDATED',
          error_message: evento.error?.message ? String(evento.error.message).slice(0, 300) : null,
        },
      });
    } else if (tipo === 'item/created' || tipo === 'item/updated' || tipo.startsWith('transactions/')) {
      after(async () => {
        await sincronizarConexao(conexao.id);
      });
    }
  } catch (erro) {
    if (!tabelaAusente(erro)) console.error('[api/open-finance/webhook]', erro instanceof Error ? erro.message : erro);
  }
  return NextResponse.json({ ok: true });
}

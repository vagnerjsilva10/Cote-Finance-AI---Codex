import { NextResponse } from 'next/server';
import { asPrismaServiceUnavailableError } from '@/lib/prisma';
import { HttpError, resolveWorkspaceContext } from '@/lib/server/multi-tenant';
import { getTransactionQuota } from '@/lib/billing/usage-limits';
import { importarLancamentos, type LinhaParaImportar } from '@/lib/server/importar-lancamentos';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAXIMO_LINHAS = 2000;

/*
  Importa o extrato que a pessoa conferiu na tela (o arquivo OFX/CSV é lido no navegador por lib/importar-extrato.ts).
  Corpo: { walletId, linhas: [{ id, data: 'AAAA-MM-DD', descricao, valor (+ entrada, − saída) }], cartao?, saldoHoje? }
*/
export async function POST(req: Request) {
  try {
    const context = await resolveWorkspaceContext(req);
    const corpo = (await req.json().catch(() => null)) as {
      walletId?: unknown;
      linhas?: unknown;
      cartao?: unknown;
      saldoHoje?: unknown;
    } | null;

    const walletId = typeof corpo?.walletId === 'string' ? corpo.walletId : '';
    if (!walletId) return NextResponse.json({ error: 'Escolha a carteira do extrato.' }, { status: 400 });
    if (!Array.isArray(corpo?.linhas) || corpo.linhas.length === 0) {
      return NextResponse.json({ error: 'Nenhuma linha para importar.' }, { status: 400 });
    }
    if (corpo.linhas.length > MAXIMO_LINHAS) {
      return NextResponse.json({ error: `Importe até ${MAXIMO_LINHAS} linhas por vez. Divida o período em partes.` }, { status: 400 });
    }

    const linhas: LinhaParaImportar[] = corpo.linhas
      .map((l: any) => ({
        id: String(l?.id ?? '').slice(0, 150),
        data: String(l?.data ?? ''),
        descricao: String(l?.descricao ?? '').replace(/\s+/g, ' ').trim(),
        valor: Math.round(Number(l?.valor) * 100) / 100,
      }))
      .filter((l) => l.id && /^\d{4}-\d{2}-\d{2}$/.test(l.data) && Number.isFinite(l.valor) && l.valor !== 0 && Math.abs(l.valor) < 100_000_000);
    if (linhas.length === 0) return NextResponse.json({ error: 'As linhas do arquivo não têm data e valor válidos.' }, { status: 400 });

    // Plano Free: o extrato conta no limite de lançamentos do mês, como qualquer lançamento feito à mão.
    const cota = await getTransactionQuota(context.workspaceId);
    if (typeof cota.limit === 'number') {
      const restam = Math.max(0, cota.limit - cota.used);
      if (linhas.length > restam) {
        return NextResponse.json(
          {
            error:
              restam === 0
                ? `O plano gratuito já usou os ${cota.limit} lançamentos deste mês. Assine o Pro para importar o extrato inteiro.`
                : `O plano gratuito ainda tem ${restam} lançamentos neste mês e você marcou ${linhas.length}. Desmarque algumas linhas ou assine o Pro para importar tudo.`,
            code: 'PLAN_LIMIT_REACHED',
            restam,
          },
          { status: 403 }
        );
      }
    }

    const saldoHoje = typeof corpo.saldoHoje === 'number' && Number.isFinite(corpo.saldoHoje) ? Math.round(corpo.saldoHoje * 100) / 100 : null;
    const resultado = await importarLancamentos({
      workspaceId: context.workspaceId,
      walletId,
      linhas,
      origem: 'IMPORT',
      cartao: corpo.cartao === true,
      saldoHoje,
    });
    return NextResponse.json(resultado);
  } catch (error) {
    if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status });
    if ((error as any)?.status === 404) return NextResponse.json({ error: 'Carteira não encontrada.' }, { status: 404 });
    if (asPrismaServiceUnavailableError(error)) {
      return NextResponse.json({ error: 'O banco de dados está indisponível agora. Tente de novo em instantes.' }, { status: 503 });
    }
    console.error('[api/importar/extrato]', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Não foi possível importar o extrato.' }, { status: 500 });
  }
}

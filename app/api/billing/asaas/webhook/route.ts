import { after, NextResponse } from 'next/server';
import { handleAsaasWebhook } from '@/lib/billing/asaas/webhook-processor';
import { asaasBillingEffects, prismaBillingStore } from '@/lib/billing/asaas/prisma-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/*
 * Webhook do Asaas. Valida o cabeçalho asaas-access-token (tempo constante) contra ASAAS_WEBHOOK_TOKEN,
 * grava o evento (id único = idempotência), responde 200 e processa depois da resposta (after()).
 * O Asaas pausa a fila depois de 15 falhas seguidas: por isso a resposta não depende do processamento.
 */
export async function POST(req: Request) {
  const rawBody = await req.text();

  try {
    const result = await handleAsaasWebhook({
      token: req.headers.get('asaas-access-token'),
      expectedToken: process.env.ASAAS_WEBHOOK_TOKEN,
      rawBody,
      store: prismaBillingStore,
      effects: asaasBillingEffects,
    });

    if (result.process) {
      const work = result.process;
      after(async () => {
        const outcome = await work();
        if (outcome === 'failed') {
          console.error('ASAAS_WEBHOOK_PROCESS_FAILED');
        }
      });
    }

    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    // Falha ao gravar o evento: devolve erro para o Asaas reenviar.
    console.error('ASAAS_WEBHOOK_RECORD_FAILED', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Falha ao registrar o evento.' }, { status: 500 });
  }
}

/* Grava um lançamento como o app antigo: POST/PATCH /api/transactions, ou POST /api/recurrence-rules quando é uma
   entrada recorrente nova. Usado por Lançamentos e por Carteiras (transferir e ajustar saldo). */

import type { DadosFormLancamento } from '@/components/telas/lancamentos/form-lancamento';
import { fluxoParaBackend, formaParaBackend, tipoParaBackend } from '@/components/app/mapeadores';
import type { AuthHeadersResolver } from '@/app/app/modules/shared/resource-client';

async function lerErro(resposta: Response, padrao: string) {
  const dados = await resposta.json().catch(() => ({}));
  if (typeof dados?.message === 'string' && dados.message) return dados.message;
  if (typeof dados?.error === 'string' && dados.error) return dados.error;
  return padrao;
}

export async function salvarLancamentoNaApi(obterCabecalhos: AuthHeadersResolver, dados: DadosFormLancamento, id?: string) {
  if (dados.recorrente && !id) {
    const resposta = await fetch('/api/recurrence-rules', {
      method: 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({
        kind: 'INCOME',
        title: dados.descricao,
        description: null,
        amount: dados.valor,
        wallet: dados.carteira,
        category: dados.categoria,
        paymentMethod: formaParaBackend(dados.formaPagamento),
        frequency: dados.frequencia,
        interval: 1,
        startDate: dados.data,
        endDate: dados.fimRecorrencia.trim() ? dados.fimRecorrencia : null,
        status: 'ACTIVE',
      }),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, 'Falha ao salvar entrada recorrente.'));
    return;
  }

  const resposta = await fetch('/api/transactions', {
    method: id ? 'PATCH' : 'POST',
    headers: await obterCabecalhos(true),
    body: JSON.stringify({
      ...(id ? { id } : {}),
      description: dados.descricao,
      amount: dados.valor,
      flowType: fluxoParaBackend(dados.tipo),
      type: tipoParaBackend(dados.tipo),
      category: dados.categoria,
      paymentMethod: formaParaBackend(dados.formaPagamento),
      wallet: dados.carteira,
      destinationWallet: dados.tipo === 'transfer' ? dados.carteiraDestino : null,
      receiptUrl: dados.comprovanteUrl || null,
      date: dados.data,
    }),
  });
  if (!resposta.ok) throw new Error(await lerErro(resposta, 'Falha ao salvar o lançamento.'));
}

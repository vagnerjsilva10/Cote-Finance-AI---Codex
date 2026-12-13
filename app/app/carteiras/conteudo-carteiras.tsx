'use client';

import * as React from 'react';
import { TelaCarteiras } from '@/components/telas/carteiras/tela-carteiras';
import type { DadosImportacao, ResultadoImportacaoTela } from '@/components/telas/carteiras/importar-extrato';
import { useParametroInicial } from '@/lib/use-parametro-inicial';
import { OpenFinanceApp } from './open-finance-app';
import { tipoCarteiraPeloNome } from '@/lib/tipo-carteira';
import type { CarteiraTela, DadosFormCarteira } from '@/components/telas/carteiras/regras';
import type { ContaFixaTela, DividaTela } from '@/components/telas/dividas/regras';
import type { InvestimentoTela } from '@/components/telas/investimentos/regras';
import type { DadosFormLancamento } from '@/components/telas/lancamentos/form-lancamento';
import { useSessao } from '@/components/app/sessao/provedor-sessao';
import { mapearContaFixaApi, mapearDividaApi, mapearInvestimentoApi } from '@/components/app/mapeadores';
import { salvarLancamentoNaApi } from '@/components/app/salvar-lancamento';
import { fetchDebtsContext, fetchRecurringDebtsContext } from '@/app/app/modules/debts/data-client';
import { fetchInvestmentsContext } from '@/app/app/modules/investments/data-client';

/* Carteiras do app: o saldo de cada carteira vem do resumo da conta (o mesmo que a casca já carrega). Criar e excluir
   usam POST /api/wallets e DELETE /api/wallets?id=, como no app antigo. Transferir e ajustar saldo gravam um lançamento
   em /api/transactions. Investimentos e dívidas vêm das mesmas rotas das telas deles, sem filtro de período. */

async function lerErro(resposta: Response, padrao: string) {
  const dados = await resposta.json().catch(() => ({}));
  if (typeof dados?.error === 'string' && dados.error) return dados.error;
  if (typeof dados?.message === 'string' && dados.message) return dados.message;
  return padrao;
}

export function ConteudoCarteiras() {
  const { obterCabecalhos, workspaceAtivoId, shell, carregandoShell, plano, recarregarShell } = useSessao();
  const [investimentos, setInvestimentos] = React.useState<InvestimentoTela[]>([]);
  const [dividas, setDividas] = React.useState<DividaTela[]>([]);
  const [contasFixas, setContasFixas] = React.useState<ContaFixaTela[]>([]);
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState<string | null>(null);
  const [versao, setVersao] = React.useState(0);

  React.useEffect(() => {
    if (!workspaceAtivoId) return;
    let ativo = true;
    const opcoes = { getAuthHeaders: obterCabecalhos, workspaceIdOverride: workspaceAtivoId };
    setCarregando(true);
    setErro(null);
    Promise.all([fetchInvestmentsContext(opcoes), fetchDebtsContext(opcoes), fetchRecurringDebtsContext(opcoes)])
      .then(([listaInvestimentos, listaDividas, listaContas]) => {
        if (!ativo) return;
        setInvestimentos(Array.isArray(listaInvestimentos) ? listaInvestimentos.map(mapearInvestimentoApi) : []);
        setDividas(Array.isArray(listaDividas) ? listaDividas.map(mapearDividaApi) : []);
        setContasFixas(Array.isArray(listaContas) ? listaContas.map(mapearContaFixaApi) : []);
      })
      .catch((falha) => {
        if (ativo) setErro(falha instanceof Error ? falha.message : 'Não foi possível carregar investimentos e dívidas.');
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [obterCabecalhos, versao, workspaceAtivoId]);

  const carteiras = React.useMemo<CarteiraTela[]>(
    () =>
      (shell?.wallets || []).map((carteira) => ({
        id: carteira.id,
        nome: carteira.name,
        saldo: Number(carteira.balance || 0),
      })),
    [shell?.wallets]
  );

  const aoCriarCarteira = async (dados: DadosFormCarteira) => {
    const resposta = await fetch('/api/wallets', {
      method: 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({
        bank: '',
        name: dados.nome,
        type: dados.tipo || tipoCarteiraPeloNome(dados.nome),
        initialBalance: String(dados.saldoInicial),
      }),
    });
    const corpo = await resposta.clone().json().catch(() => ({}));
    if (!resposta.ok || !corpo?.wallet?.id) {
      throw new Error(await lerErro(resposta, `Falha ao criar carteira (HTTP ${resposta.status}).`));
    }
    await recarregarShell();
  };

  const aoExcluirCarteira = async (carteira: CarteiraTela) => {
    const resposta = await fetch(`/api/wallets?id=${encodeURIComponent(carteira.id)}`, {
      method: 'DELETE',
      headers: await obterCabecalhos(false),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, `Falha ao excluir carteira (HTTP ${resposta.status}).`));
    await recarregarShell();
  };

  const aoImportarExtrato = async (dados: DadosImportacao): Promise<ResultadoImportacaoTela> => {
    const resposta = await fetch('/api/importar/extrato', {
      method: 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify(dados),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, `Falha ao importar o extrato (HTTP ${resposta.status}).`));
    const resultado = (await resposta.json()) as ResultadoImportacaoTela;
    await recarregarShell();
    return resultado;
  };

  const parametroImportar = useParametroInicial('importar');

  const aoSalvarLancamento = async (dados: DadosFormLancamento) => {
    await salvarLancamentoNaApi(obterCabecalhos, dados);
    await recarregarShell();
  };

  return (
    <TelaCarteiras
      carteiras={carteiras}
      investimentos={investimentos}
      dividas={dividas}
      contasFixas={contasFixas}
      carregando={carregando || !workspaceAtivoId || (!shell && carregandoShell)}
      erro={erro}
      aoTentarDeNovo={() => {
        setVersao((atual) => atual + 1);
        void recarregarShell();
      }}
      comAnalise={plano !== 'FREE'}
      hrefAssinatura="/app/assinatura"
      hrefLancamentos="/app/lancamentos"
      hrefInvestimentos="/app/investimentos"
      hrefDividas="/app/dividas"
      aoCriarCarteira={aoCriarCarteira}
      aoExcluirCarteira={aoExcluirCarteira}
      aoSalvarLancamento={aoSalvarLancamento}
      aoImportarExtrato={aoImportarExtrato}
      abrirImportar={parametroImportar === '1'}
      bancosConectados={<OpenFinanceApp aoMudarCarteiras={recarregarShell} />}
    />
  );
}

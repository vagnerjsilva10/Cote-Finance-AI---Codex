'use client';

import * as React from 'react';
import { TelaCarteiras } from '@/components/telas/carteiras/tela-carteiras';
import type { InvestimentoTela } from '@/components/telas/investimentos/regras';
import { saldosDasCarteiras } from '@/lib/demo/dados';
import { criarDividasDemo, type EstadoDividasDemo } from '@/lib/demo/dados-dividas';
import { criarInvestimentosDemo } from '@/lib/demo/dados-investimentos';
import type { DadosImportacao, ResultadoImportacaoTela } from '@/components/telas/carteiras/importar-extrato';
import { categoriaPorRegra } from '@/lib/categorizar';
import { useParametroInicial } from '@/lib/use-parametro-inicial';
import { useDemo, useFatiaDemo } from './provedor-demo';
import { AvisoDemo } from './aviso-demo';
import { OpenFinanceDemo } from './open-finance-demo';

/* Carteiras do /demo: o saldo de cada carteira sai dos lançamentos de exemplo, então transferir e ajustar saldo
   aparecem aqui e em Lançamentos. Investimentos e dívidas são os mesmos das telas deles na demonstração. */

export function CarteirasDemo() {
  const { pronto, carteiras, lancamentos, salvarLancamento, criarCarteira, excluirCarteira } = useDemo();
  const [estadoDividas] = useFatiaDemo<EstadoDividasDemo>('dividas', criarDividasDemo);
  const [investimentos] = useFatiaDemo<InvestimentoTela[]>('investimentos', criarInvestimentosDemo);
  const saldos = React.useMemo(() => saldosDasCarteiras(carteiras, lancamentos), [carteiras, lancamentos]);
  const [importados, setImportados] = useFatiaDemo<string[]>('extratos-importados', () => []);
  const parametroImportar = useParametroInicial('importar');

  // Mesmas regras do servidor (lib/server/importar-lancamentos.ts), só que na lista local da demonstração.
  const aoImportarExtrato = async (dados: DadosImportacao): Promise<ResultadoImportacaoTela> => {
    const carteira = saldos.find((item) => item.id === dados.walletId);
    if (!carteira) throw new Error('Carteira não encontrada.');
    const ja = new Set(importados ?? []);
    const novas = dados.linhas.filter((linha) => !ja.has(`${carteira.id}:${linha.id}`));
    const categorias: Record<string, number> = {};
    for (const linha of novas) {
      const tipo = linha.valor > 0 ? 'income' : 'expense';
      const categoria = categoriaPorRegra(linha.descricao, linha.valor > 0 ? 'entrada' : 'saida') || 'Outros';
      categorias[categoria] = (categorias[categoria] || 0) + 1;
      salvarLancamento({
        tipo,
        valor: Math.abs(linha.valor),
        descricao: linha.descricao,
        categoria,
        data: linha.data,
        carteira: carteira.nome,
        carteiraDestino: '',
        formaPagamento: dados.cartao ? 'Cartão' : 'Outro',
        comprovanteUrl: null,
        recorrente: false,
        frequencia: 'MONTHLY',
        fimRecorrencia: '',
      });
    }
    const delta = Math.round(novas.reduce((soma, linha) => soma + linha.valor, 0) * 100) / 100;
    const depois = Math.round((carteira.saldo + delta) * 100) / 100;
    const ajuste = typeof dados.saldoHoje === 'number' ? Math.round((dados.saldoHoje - depois) * 100) / 100 : 0;
    if (Math.abs(ajuste) >= 0.01) {
      salvarLancamento({
        tipo: ajuste > 0 ? 'income' : 'expense',
        valor: Math.abs(ajuste),
        descricao: 'Ajuste de saldo',
        categoria: 'Outros',
        data: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }),
        carteira: carteira.nome,
        carteiraDestino: '',
        formaPagamento: 'Outro',
        comprovanteUrl: null,
        recorrente: false,
        frequencia: 'MONTHLY',
        fimRecorrencia: '',
      });
    }
    setImportados(() => [...ja, ...novas.map((linha) => `${carteira.id}:${linha.id}`)]);
    return {
      importados: novas.length,
      jaImportados: dados.linhas.length - novas.length,
      iguaisAoManual: 0,
      ajuste,
      saldoFinal: Math.round((depois + ajuste) * 100) / 100,
      categorias,
    };
  };

  return (
    <TelaCarteiras
      carteiras={saldos}
      investimentos={investimentos ?? []}
      dividas={estadoDividas?.dividas ?? []}
      contasFixas={estadoDividas?.contasFixas ?? []}
      carregando={!pronto || !estadoDividas || !investimentos}
      comAnalise
      hrefAssinatura="/demo/assinatura"
      hrefLancamentos="/demo/lancamentos"
      hrefInvestimentos="/demo/investimentos"
      hrefDividas="/demo/dividas"
      aoCriarCarteira={async (dados) => criarCarteira(dados.nome, dados.saldoInicial)}
      aoExcluirCarteira={async (carteira) => {
        // Mesma regra do app: carteira com lançamentos ou investimentos não pode ser excluída.
        const temLancamentos = lancamentos.some((item) => item.carteira === carteira.nome || item.carteiraDestino === carteira.nome);
        const temInvestimentos = (investimentos ?? []).some((item) => item.carteira === carteira.nome);
        if (temLancamentos || temInvestimentos) {
          throw new Error('Não é possível excluir uma carteira com transações ou investimentos vinculados.');
        }
        excluirCarteira(carteira.id);
      }}
      aoSalvarLancamento={async (dados) => salvarLancamento(dados)}
      aoImportarExtrato={aoImportarExtrato}
      abrirImportar={pronto && parametroImportar === '1'}
      avisoTopo={<AvisoDemo />}
      bancosConectados={<OpenFinanceDemo />}
    />
  );
}

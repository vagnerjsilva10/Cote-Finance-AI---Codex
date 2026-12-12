'use client';

import * as React from 'react';
import { TelaCarteiras } from '@/components/telas/carteiras/tela-carteiras';
import type { InvestimentoTela } from '@/components/telas/investimentos/regras';
import { saldosDasCarteiras } from '@/lib/demo/dados';
import { criarDividasDemo, type EstadoDividasDemo } from '@/lib/demo/dados-dividas';
import { criarInvestimentosDemo } from '@/lib/demo/dados-investimentos';
import { useDemo, useFatiaDemo } from './provedor-demo';
import { AvisoDemo } from './aviso-demo';

/* Carteiras do /demo: o saldo de cada carteira sai dos lançamentos de exemplo, então transferir e ajustar saldo
   aparecem aqui e em Lançamentos. Investimentos e dívidas são os mesmos das telas deles na demonstração. */

export function CarteirasDemo() {
  const { pronto, carteiras, lancamentos, salvarLancamento, criarCarteira, excluirCarteira } = useDemo();
  const [estadoDividas] = useFatiaDemo<EstadoDividasDemo>('dividas', criarDividasDemo);
  const [investimentos] = useFatiaDemo<InvestimentoTela[]>('investimentos', criarInvestimentosDemo);
  const saldos = React.useMemo(() => saldosDasCarteiras(carteiras, lancamentos), [carteiras, lancamentos]);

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
      avisoTopo={<AvisoDemo />}
    />
  );
}

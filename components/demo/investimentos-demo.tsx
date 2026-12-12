'use client';

import * as React from 'react';
import { TelaInvestimentos } from '@/components/telas/investimentos/tela-investimentos';
import type { InvestimentoTela } from '@/components/telas/investimentos/regras';
import { criarInvestimentosDemo } from '@/lib/demo/dados-investimentos';
import { useDemo, useFatiaDemo } from './provedor-demo';
import { AvisoDemo } from './aviso-demo';

/* Investimentos do /demo: os mesmos investimentos de exemplo que entram no patrimônio de Carteiras. Nada sai da aba. */

let contador = 0;

export function InvestimentosDemo() {
  const { pronto, carteiras } = useDemo();
  const [investimentos, atualizar] = useFatiaDemo<InvestimentoTela[]>('investimentos', criarInvestimentosDemo);
  const opcoes = React.useMemo(() => carteiras.map((carteira) => ({ id: carteira.id, nome: carteira.nome })), [carteiras]);

  return (
    <TelaInvestimentos
      investimentos={investimentos ?? []}
      carteiras={opcoes}
      carregando={!pronto || !investimentos}
      hrefCarteiras="/demo/carteiras"
      aoSalvar={async (dados, editando) => {
        contador += 1;
        const carteira = opcoes.find((opcao) => opcao.id === dados.carteiraId)?.nome ?? editando?.carteira ?? '';
        const item: InvestimentoTela = {
          id: editando?.id || `demo-i-${Date.now().toString(36)}-${contador}`,
          nome: dados.nome,
          tipo: dados.tipo,
          carteira,
          investido: dados.investido,
          atual: dados.atual,
          rendimentoAnual: dados.rendimentoAnual,
        };
        atualizar((atual) => (editando ? atual.map((existente) => (existente.id === editando.id ? item : existente)) : [item, ...atual]));
      }}
      aoExcluir={async (investimento) => atualizar((atual) => atual.filter((item) => item.id !== investimento.id))}
      avisoTopo={<AvisoDemo />}
    />
  );
}

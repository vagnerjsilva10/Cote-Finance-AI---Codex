'use client';

import * as React from 'react';
import { TelaDividas } from '@/components/telas/dividas/tela-dividas';
import { useParametroInicial } from '@/lib/use-parametro-inicial';
import {
  lerDataLocal,
  statusDerivado,
  type ContaFixaTela,
  type DadosFormContaFixa,
  type DadosFormDivida,
  type DividaTela,
} from '@/components/telas/dividas/regras';
import { criarDividasDemo, proximaCobranca, type EstadoDividasDemo } from '@/lib/demo/dados-dividas';
import { useDemo, useFatiaDemo } from './provedor-demo';
import { AvisoDemo } from './aviso-demo';

/* Dívidas do /demo: mesma tela do app, com dívidas e contas fixas de exemplo. Nada sai da aba. O pagamento também
   aparece em Lançamentos da demonstração, como no app. */

let contador = 0;
function novoId(prefixo: string) {
  contador += 1;
  return `${prefixo}-${Date.now().toString(36)}-${contador}`;
}

export function DividasDemo() {
  const { salvarLancamento } = useDemo();
  const [estado, atualizar] = useFatiaDemo<EstadoDividasDemo>('dividas', criarDividasDemo);
  const parametroNovo = useParametroInicial('novo');

  const aoSalvarDivida = async (dados: DadosFormDivida, editando: DividaTela | null) => {
    const restante = Math.max(0, dados.valorOriginal - dados.valorPago);
    const item: DividaTela = {
      id: editando?.id || novoId('demo-d'),
      credor: dados.credor,
      valorOriginal: dados.valorOriginal,
      valorRestante: restante,
      jurosMensal: dados.temJuros ? dados.jurosMensal : 0,
      diaVencimento: lerDataLocal(dados.vencimento)?.getDate() ?? 10,
      vencimento: dados.vencimento,
      categoria: dados.categoria,
      status: statusDerivado(restante, dados.vencimento),
    };
    atualizar((atual) => ({
      ...atual,
      dividas: editando ? atual.dividas.map((divida) => (divida.id === editando.id ? item : divida)) : [item, ...atual.dividas],
    }));
  };

  const aoRegistrarPagamento = async (divida: DividaTela, valor: number, data: string) => {
    const restante = Math.max(0, divida.valorRestante - valor);
    atualizar((atual) => ({
      ...atual,
      dividas: atual.dividas.map((item) =>
        item.id === divida.id ? { ...item, valorRestante: restante, status: statusDerivado(restante, item.vencimento ?? data) } : item
      ),
      pagamentos: [
        { id: novoId('demo-pd'), dividaId: divida.id, valor, data, descricao: `Pagamento de dívida: ${divida.credor}` },
        ...atual.pagamentos,
      ],
    }));
    salvarLancamento({
      tipo: 'expense',
      valor,
      descricao: `Pagamento de dívida: ${divida.credor}`,
      categoria: 'Pagamento de dívida',
      data,
      carteira: 'Conta corrente',
      carteiraDestino: '',
      formaPagamento: 'Outro',
      comprovanteUrl: null,
      recorrente: false,
      frequencia: 'MONTHLY',
      fimRecorrencia: '',
    });
  };

  const mudarDivida = (id: string, mudanca: (divida: DividaTela) => DividaTela) =>
    atualizar((atual) => ({ ...atual, dividas: atual.dividas.map((divida) => (divida.id === id ? mudanca(divida) : divida)) }));

  const aoSalvarContaFixa = async (dados: DadosFormContaFixa, editando: ContaFixaTela | null) => {
    const base = {
      id: editando?.id || novoId('demo-cf'),
      credor: dados.credor,
      valor: dados.valor,
      categoria: dados.categoria,
      frequencia: dados.frequencia,
      intervalo: dados.frequencia === 'MONTHLY' ? 1 : dados.intervalo,
      inicio: dados.inicio,
      fim: dados.fim || null,
      diaVencimento: dados.frequencia === 'MONTHLY' ? lerDataLocal(dados.inicio)?.getDate() ?? null : null,
      status: editando?.status ?? ('Ativa' as const),
      observacoes: dados.observacoes || null,
      origem: 'recurring_debt' as const,
      dividaLegadaId: null,
    };
    const item: ContaFixaTela = { ...base, proximoVencimento: proximaCobranca(base) };
    atualizar((atual) => ({
      ...atual,
      contasFixas: editando ? atual.contasFixas.map((conta) => (conta.id === editando.id ? item : conta)) : [...atual.contasFixas, item],
    }));
  };

  return (
    <TelaDividas
      abrirNovaFixa={Boolean(estado) && parametroNovo === 'conta-fixa'}
      dividas={estado?.dividas ?? []}
      contasFixas={estado?.contasFixas ?? []}
      pagamentos={estado?.pagamentos ?? []}
      carregando={!estado}
      carteiraPagamento="Conta corrente"
      aoSalvarDivida={aoSalvarDivida}
      aoExcluirDivida={async (divida) =>
        atualizar((atual) => ({ ...atual, dividas: atual.dividas.filter((item) => item.id !== divida.id) }))
      }
      aoRegistrarPagamento={aoRegistrarPagamento}
      aoQuitar={async (divida) => mudarDivida(divida.id, (item) => ({ ...item, valorRestante: 0, status: 'Quitada' }))}
      aoReabrir={async (divida) =>
        mudarDivida(divida.id, (item) => ({
          ...item,
          valorRestante: item.valorOriginal,
          status: statusDerivado(item.valorOriginal, item.vencimento),
        }))
      }
      aoSalvarContaFixa={aoSalvarContaFixa}
      aoExcluirContaFixa={async (conta) =>
        atualizar((atual) => ({ ...atual, contasFixas: atual.contasFixas.filter((item) => item.id !== conta.id) }))
      }
      aoAlternarContaFixa={async (conta) =>
        atualizar((atual) => ({
          ...atual,
          contasFixas: atual.contasFixas.map((item) =>
            item.id === conta.id ? { ...item, status: item.status === 'Ativa' ? 'Pausada' : 'Ativa' } : item
          ),
        }))
      }
      avisoTopo={<AvisoDemo />}
    />
  );
}

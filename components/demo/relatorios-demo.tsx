'use client';

import * as React from 'react';
import { TelaRelatorios, rotuloDoPeriodo } from '@/components/telas/relatorios/tela-relatorios';
import { exportarCsv, exportarPdf } from '@/components/telas/relatorios/exportar';
import type { PeriodoLancamentos } from '@/components/telas/lancamentos/tela-lancamentos';
import { filtrarPorPeriodo, saldosDasCarteiras } from '@/lib/demo/dados';
import { analiseDemo, montarRelatorioDemo } from '@/lib/demo/dados-relatorios';
import { useDemo } from './provedor-demo';
import { AvisoDemo } from './aviso-demo';

/* Relatórios do /demo: os números saem dos lançamentos de exemplo (o que o visitante lança aparece aqui). A análise é
   montada com regras simples, sem chamar a IA. Os arquivos CSV e PDF são gerados no próprio navegador. */

export function RelatoriosDemo() {
  const { pronto, lancamentos, carteiras } = useDemo();
  const [periodo, setPeriodo] = React.useState<PeriodoLancamentos>('this_month');
  const resumo = React.useMemo(() => {
    if (!pronto) return null;
    const saldo = saldosDasCarteiras(carteiras, lancamentos).reduce((total, carteira) => total + carteira.saldo, 0);
    return montarRelatorioDemo(lancamentos, periodo, saldo);
  }, [carteiras, lancamentos, periodo, pronto]);

  return (
    <TelaRelatorios
      resumo={resumo}
      carregando={!pronto}
      periodo={periodo}
      aoMudarPeriodo={setPeriodo}
      nivel="completo"
      premium={false}
      hrefAssinatura="/demo/assinatura"
      hrefMetas="/demo/metas"
      aoBaixarCsv={async () => exportarCsv(filtrarPorPeriodo(lancamentos, periodo))}
      aoBaixarPdf={async () =>
        exportarPdf(filtrarPorPeriodo(lancamentos, periodo), {
          entradas: resumo?.summary.totalIncome ?? 0,
          saidas: resumo?.summary.totalExpenses ?? 0,
          resultado: resumo?.summary.balance ?? 0,
          periodo: rotuloDoPeriodo(periodo),
        })
      }
      aoGerarAnalise={async () => (resumo ? analiseDemo(resumo) : '')}
      notaAnalise="Na demonstração, este texto é montado com regras simples, sem IA. Na sua conta, quem escreve é a IA."
      avisoTopo={<AvisoDemo />}
    />
  );
}

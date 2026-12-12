/* Baixar os lançamentos do período em CSV ou PDF, tudo no navegador. O CSV usa ponto e vírgula e vírgula decimal,
   que é o que as planilhas em português abrem direto. */

import type { LancamentoTela } from '@/components/telas/tipos';
import { formatarData, formatarMoeda } from '@/components/telas/formatos';

const ROTULO_TIPO: Record<LancamentoTela['tipo'], string> = {
  income: 'Entrada',
  expense: 'Saída',
  transfer: 'Transferência',
};

function dataDoLancamento(item: LancamentoTela) {
  return formatarData(item.data, 'curta');
}

function campoCsv(valor: string) {
  return /[";\r\n]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor;
}

function baixar(conteudo: Blob, nome: string) {
  const url = URL.createObjectURL(conteudo);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportarCsv(lancamentos: LancamentoTela[]) {
  const cabecalho = ['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor', 'Carteira'];
  const linhas = lancamentos.map((item) => [
    dataDoLancamento(item),
    item.descricao,
    item.categoria,
    ROTULO_TIPO[item.tipo],
    (item.tipo === 'expense' ? -item.valor : item.valor).toFixed(2).replace('.', ','),
    item.tipo === 'transfer' && item.carteiraDestino ? `${item.carteira} > ${item.carteiraDestino}` : item.carteira,
  ]);
  const texto = [cabecalho, ...linhas].map((linha) => linha.map(campoCsv).join(';')).join('\r\n');
  baixar(new Blob(['﻿', texto], { type: 'text/csv;charset=utf-8' }), 'transacoes-cote.csv');
}

/** As fontes padrão do PDF não têm o sinal de menos tipográfico. */
function paraPdf(texto: string) {
  return texto.replace(/−/g, '-');
}

export async function exportarPdf(
  lancamentos: LancamentoTela[],
  resumo: { entradas: number; saidas: number; resultado: number; periodo: string }
) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.text('Relatório financeiro', 14, 20);
  doc.setFontSize(11);
  doc.text(`Período: ${resumo.periodo}`, 14, 29);
  doc.text(`Gerado em ${new Date().toLocaleDateString('pt-BR')}`, 14, 36);
  doc.text(paraPdf(`Entradas: ${formatarMoeda(resumo.entradas)}`), 14, 47);
  doc.text(paraPdf(`Saídas: ${formatarMoeda(resumo.saidas)}`), 14, 54);
  doc.text(paraPdf(`Resultado: ${formatarMoeda(resumo.resultado)}`), 14, 61);

  autoTable(doc, {
    startY: 70,
    head: [['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor', 'Carteira']],
    body: lancamentos.map((item) => [
      dataDoLancamento(item),
      item.descricao,
      item.categoria,
      ROTULO_TIPO[item.tipo],
      paraPdf(formatarMoeda(item.tipo === 'expense' ? -item.valor : item.valor)),
      item.carteira,
    ]),
    styles: { fontSize: 9 },
  });

  doc.save('relatorio-financeiro-cote.pdf');
}

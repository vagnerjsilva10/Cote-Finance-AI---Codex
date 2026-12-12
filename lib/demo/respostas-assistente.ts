/* Respostas do assistente no /demo. Não há IA: cada pergunta sugerida tem uma resposta montada com regras simples a
   partir dos dados de exemplo (o que o visitante lança, cria ou exclui na demonstração também entra aqui). */

import {
  dividasAtivas,
  gastosPorCategoria,
  montarResumoFinanceiro,
  type DadosContextoAssistente,
} from '@/components/telas/assistente/contexto';
import { formatarMoeda, formatarPercentual } from '@/components/telas/formatos';

export const RESPOSTA_FORA_DA_DEMO =
  'Na demonstração eu respondo só às perguntas sugeridas. Na sua conta, a IA responde a qualquer pergunta sobre as suas finanças.';

function normalizar(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

function parte(valor: number, total: number) {
  return total > 0 ? formatarPercentual((valor / total) * 100) : formatarPercentual(0);
}

function ondeGasto(dados: DadosContextoAssistente) {
  const categorias = gastosPorCategoria(dados.lancamentos);
  if (!categorias.length) {
    return 'Ainda não há saídas lançadas neste mês. Quando você lançar seus gastos, eu mostro para onde o dinheiro está indo.';
  }
  const total = categorias.reduce((soma, item) => soma + item.valor, 0);
  const linhas = categorias
    .slice(0, 3)
    .map((item, indice) => `${indice + 1}. **${item.categoria}**: ${formatarMoeda(item.valor)} (${parte(item.valor, total)} das saídas)`);
  return [
    `Neste mês, suas saídas somam ${formatarMoeda(total)}. As categorias que mais pesam são:`,
    ...linhas,
    '',
    `Só **${categorias[0].categoria}** leva ${parte(categorias[0].valor, total)} do que saiu.`,
  ].join('\n');
}

function maioresGastos(dados: DadosContextoAssistente) {
  const saidas = dados.lancamentos
    .filter((item) => item.tipo === 'expense' && item.status === 'CONFIRMED')
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 3);
  if (!saidas.length) {
    return 'Ainda não há saídas lançadas neste mês. Lance seus gastos para eu mostrar os maiores.';
  }
  return [
    'Os maiores gastos deste mês foram:',
    ...saidas.map((item, indice) => `${indice + 1}. **${item.descricao}**: ${formatarMoeda(item.valor)} (${item.categoria})`),
    '',
    'Se algum deles se repete todo mês, vale ver se dá para renegociar ou trocar por uma opção mais barata.',
  ].join('\n');
}

function saldo(dados: DadosContextoAssistente) {
  const resumo = montarResumoFinanceiro(dados);
  const fecho =
    resumo.monthIncome <= 0
      ? 'Ainda não há entradas lançadas neste mês.'
      : resumo.monthBalance >= 0
        ? `Até agora sobrou ${formatarPercentual(resumo.monthSavingsRate)} do que entrou.`
        : `Até agora você gastou ${formatarMoeda(Math.abs(resumo.monthBalance))} a mais do que recebeu.`;
  return [
    `O saldo somado das suas carteiras hoje é **${formatarMoeda(resumo.balance)}**.`,
    '',
    'Neste mês:',
    `- Entradas: ${formatarMoeda(resumo.monthIncome)}`,
    `- Saídas: ${formatarMoeda(resumo.monthExpenses)}`,
    `- Resultado: ${formatarMoeda(resumo.monthBalance, { sinal: resumo.monthBalance !== 0 })}`,
    '',
    fecho,
  ].join('\n');
}

function dicas(dados: DadosContextoAssistente) {
  const resumo = montarResumoFinanceiro(dados);
  const itens: string[] = [];
  if (resumo.monthIncome > 0 && resumo.monthSavingsRate < 10) {
    itens.push(
      `Separe ao menos 10% do que entra assim que o dinheiro cair na conta. Hoje sobra ${formatarPercentual(Math.max(0, resumo.monthSavingsRate))}.`
    );
  } else if (resumo.monthIncome > 0) {
    itens.push(
      `Até agora sobrou ${formatarPercentual(resumo.monthSavingsRate)} do que entrou. Leve parte dessa sobra para a reserva ou para uma meta antes que ela vire gasto.`
    );
  }
  const [primeira, segunda] = gastosPorCategoria(dados.lancamentos);
  if (primeira) {
    const seguinte = segunda ? `, seguida de **${segunda.categoria}** (${formatarMoeda(segunda.valor)})` : '';
    itens.push(
      `**${primeira.categoria}** é a categoria com mais saídas (${formatarMoeda(primeira.valor)})${seguinte}. Escolha uma, defina um teto para o mês e acompanhe em Lançamentos.`
    );
  }
  const { dividas, contas } = dividasAtivas(dados);
  if (contas.length) {
    itens.push(
      `Você tem ${contas.length} ${contas.length === 1 ? 'conta fixa ativa' : 'contas fixas ativas'}. Veja se todas ainda fazem sentido, como assinaturas que você quase não usa.`
    );
  }
  const maisCara = [...dividas].filter((item) => item.jurosMensal > 0).sort((a, b) => b.jurosMensal - a.jurosMensal)[0];
  if (maisCara) {
    itens.push(
      `A dívida **${maisCara.credor}** cobra ${formatarPercentual(maisCara.jurosMensal)} ao mês. Adiantar parcelas dela reduz o que você paga de juros.`
    );
  }
  if (!itens.length) {
    return 'Ainda há poucos dados neste mês para eu sugerir algo. Lance entradas e saídas para receber dicas.';
  }
  return ['Algumas ideias a partir dos seus números:', ...itens.map((item, indice) => `${indice + 1}. ${item}`)].join('\n');
}

function investimentos(dados: DadosContextoAssistente) {
  const resumo = montarResumoFinanceiro(dados).investments;
  if (!dados.investimentos.length) {
    return 'Você ainda não tem investimentos cadastrados. Cadastre em Investimentos para eu acompanhar o resultado.';
  }
  const maiores = resumo.topInvestments
    .slice(0, 3)
    .map((item, indice) => `${indice + 1}. **${item.name}**: ${formatarMoeda(item.currentValue)} (${item.type})`);
  return [
    `Seus investimentos valem **${formatarMoeda(resumo.totalCurrent)}** hoje, para ${formatarMoeda(resumo.totalInvested)} aplicados.`,
    `O resultado até aqui é ${formatarMoeda(resumo.profit, { sinal: true })} (${formatarPercentual(resumo.profitability, { sinal: true })}).`,
    '',
    'Os maiores são:',
    ...maiores,
  ].join('\n');
}

function prioridadeDividas(dados: DadosContextoAssistente) {
  const { dividas } = dividasAtivas(dados);
  if (!dividas.length) {
    return 'Você não tem dívidas em aberto. Continue pagando as contas fixas em dia para manter assim.';
  }
  const ordem = [...dividas].sort((a, b) => b.jurosMensal - a.jurosMensal || b.valorRestante - a.valorRestante);
  const total = dividas.reduce((soma, item) => soma + item.valorRestante, 0);
  return [
    'Uma regra simples: pague primeiro a dívida com os juros mais altos, sem deixar de pagar as outras. Pela taxa de juros, a ordem fica assim:',
    ...ordem.map(
      (item, indice) =>
        `${indice + 1}. **${item.credor}**: faltam ${formatarMoeda(item.valorRestante)}, ${
          item.jurosMensal > 0 ? `${formatarPercentual(item.jurosMensal)} ao mês` : 'sem juros'
        }`
    ),
    '',
    `Somando tudo, faltam ${formatarMoeda(total)} para quitar as dívidas.`,
  ].join('\n');
}

export function responderDemo(pergunta: string, dados: DadosContextoAssistente) {
  const texto = normalizar(pergunta);
  if (texto.includes('maiores gastos')) return maioresGastos(dados);
  if (texto.includes('mais gasto')) return ondeGasto(dados);
  if (texto.includes('saldo')) return saldo(dados);
  if (texto.includes('economizar') || texto.includes('dica')) return dicas(dados);
  if (texto.includes('investiment')) return investimentos(dados);
  if (texto.includes('divida') || texto.includes('priorizar')) return prioridadeDividas(dados);
  return RESPOSTA_FORA_DA_DEMO;
}

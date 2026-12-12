/* Contas da tela de Carteiras: patrimônio, divisão e a análise por regras. Mesmos critérios do app antigo
   (PortfolioView e buildPortfolioInsights). */

import { CreditCard, Landmark, PiggyBank, Wallet } from 'lucide-react';
import type { Icone } from '@/components/ui/tipos';
import type { ContaFixaTela, DividaTela } from '@/components/telas/dividas/regras';
import type { InvestimentoTela } from '@/components/telas/investimentos/regras';
import { formatarMoeda } from '@/components/telas/formatos';

export type CarteiraTela = { id: string; nome: string; saldo: number };

export type DadosFormCarteira = {
  nome: string;
  /** Pode ser negativo (fatura do cartão, cheque especial). */
  saldoInicial: number;
};

/** Atalhos de nome para a carteira nova. São tipos de conta, não nomes de banco. */
export const ATALHOS_CARTEIRA = ['Conta corrente', 'Poupança', 'Cartão de crédito', 'Dinheiro', 'Reserva'];

export type ResumoPatrimonio = {
  saldoContas: number;
  investido: number;
  /** Saldo das dívidas em aberto mais um mês das contas fixas ativas (como no app antigo). */
  dividas: number;
  patrimonio: number;
  dividasAbertas: DividaTela[];
};

export function resumirPatrimonio({
  carteiras,
  investimentos,
  dividas,
  contasFixas,
}: {
  carteiras: CarteiraTela[];
  investimentos: InvestimentoTela[];
  dividas: DividaTela[];
  contasFixas: ContaFixaTela[];
}): ResumoPatrimonio {
  const saldoContas = carteiras.reduce((total, carteira) => total + carteira.saldo, 0);
  const investido = investimentos.reduce((total, investimento) => total + investimento.atual, 0);
  const dividasAbertas = dividas.filter((divida) => divida.status !== 'Quitada');
  const totalDividas =
    dividasAbertas.reduce((total, divida) => total + divida.valorRestante, 0) +
    contasFixas.filter((conta) => conta.status === 'Ativa').reduce((total, conta) => total + conta.valor, 0);
  return {
    saldoContas,
    investido,
    dividas: totalDividas,
    patrimonio: saldoContas + investido - totalDividas,
    dividasAbertas,
  };
}

/** Carteiras da maior para a menor, com a parte de cada uma no saldo positivo das contas. */
export function distribuirCarteiras(carteiras: CarteiraTela[]) {
  const positivo = carteiras.reduce((total, carteira) => total + Math.max(0, carteira.saldo), 0);
  return [...carteiras]
    .sort((a, b) => b.saldo - a.saldo || a.nome.localeCompare(b.nome, 'pt-BR'))
    .map((carteira) => ({
      ...carteira,
      parte: positivo > 0 && carteira.saldo > 0 ? (carteira.saldo / positivo) * 100 : 0,
    }));
}

/** Ícone pelo nome da carteira, só para ajudar a reconhecer na lista. */
export function iconeDaCarteira(nome: string): Icone {
  const texto = nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
  if (/cartao|credito/.test(texto)) return CreditCard;
  if (/reserva|poupanca|cofrinho|cofre|investimento/.test(texto)) return PiggyBank;
  if (/carteira|dinheiro|especie/.test(texto)) return Wallet;
  return Landmark;
}

const NUMERO_PERCENTUAL = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** "29,3%", com o mesmo sinal de menos que formatarMoeda usa. */
export function formatarPercentual(valor: number, opcoes?: { sinal?: boolean }) {
  const texto = `${NUMERO_PERCENTUAL.format(Math.abs(valor))}%`;
  if (valor < 0) return `−${texto}`;
  return opcoes?.sinal && valor > 0 ? `+${texto}` : texto;
}

/** Até três observações sobre o patrimônio, pelas mesmas regras do app antigo. */
export function analisarPatrimonio(carteiras: CarteiraTela[], resumo: ResumoPatrimonio) {
  const observacoes: string[] = [];
  const ativos = resumo.saldoContas + resumo.investido;
  const maior = distribuirCarteiras(carteiras)[0] ?? null;

  if (ativos <= 0 && resumo.dividas <= 0) {
    return ['Cadastre suas carteiras, investimentos e dívidas para ver a análise do seu patrimônio.'];
  }

  if (ativos > 0 && resumo.investido === 0) {
    observacoes.push('Todo o seu patrimônio está em contas. Se você tem investimentos, registre para acompanhar tudo junto.');
  }

  if (maior && maior.parte >= 70) {
    observacoes.push(`${maior.nome} concentra ${formatarPercentual(maior.parte)} do saldo em contas.`);
  }

  if (resumo.dividas > 0 && ativos > 0) {
    observacoes.push(
      `Suas dívidas somam ${formatarMoeda(resumo.dividas)}, o equivalente a ${formatarPercentual((resumo.dividas / ativos) * 100)} do que você tem em contas e investimentos.`
    );
  }

  if (resumo.patrimonio < 0) {
    observacoes.push('Seu patrimônio está negativo. Priorize reduzir as dívidas e reforçar o saldo das contas.');
  }

  if (observacoes.length === 0 && ativos > 0) {
    observacoes.push('A divisão entre contas, investimentos e dívidas está equilibrada. Continue acompanhando todo mês.');
  }

  return observacoes.slice(0, 3);
}

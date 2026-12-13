// Categoria e forma de pagamento a partir da descrição do extrato, sem IA (rápido e previsível).
// Usado na importação de extrato e na sincronização do Open Finance. Os nomes são os mesmos que o app grava
// (components/telas/categorias.ts).

export const normalizarDescricao = (valor: string) =>
  String(valor || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

type Regra = { padrao: RegExp; categoria: string };

const REGRAS_SAIDA: Regra[] = [
  { padrao: /\b(ifood|rappi|mercado|supermercado|atacad|assai|carrefour|pao de acucar|padaria|acougue|hortifruti|feira|restaurante|lanchonete|lanche|pizzaria|burger|mc ?donald|bk |subway|cafe|confeitaria|sacolao|extra hiper|dia brasil|oxxo)/, categoria: 'Alimentação' },
  { padrao: /\b(uber|99 ?app|99 ?pop|99 ?taxi|cabify|taxi|onibus|metro|bilhete unico|sptrans|recarga transporte|combustivel|gasolina|posto|shell|ipiranga|petrobras|br mania|estacionamento|estapar|sem parar|veloe|conectcar|pedagio|ipva|detran|licenciamento)/, categoria: 'Transporte' },
  { padrao: /\b(farmacia|drogaria|droga raia|drogasil|pague menos|panvel|medico|clinica|consulta|dentista|odonto|hospital|laboratorio|exame|unimed|amil|hapvida|sulamerica saude|bradesco saude|academia|smart ?fit|bluefit|gympass|wellhub)/, categoria: 'Saúde' },
  { padrao: /\b(escola|colegio|faculdade|universidade|curso|udemy|alura|hotmart|livraria|livro|mensalidade escolar|material escolar)/, categoria: 'Educação' },
  { padrao: /\b(aluguel|condominio|iptu|energia|eletrica|enel|light|cemig|copel|celesc|coelba|cpfl|equatorial|neoenergia|sabesp|cedae|copasa|sanepar|embasa|agua e esgoto|saneamento|comgas|naturgy|gas |internet|vivo fibra|claro net|net servicos|oi fibra|tim live|telefonica|vivo|claro|tim )/, categoria: 'Moradia' },
  { padrao: /\b(netflix|spotify|disney|prime video|amazon prime|hbo|max |globoplay|youtube premium|deezer|apple com bill|cinema|ingresso|sympla|eventim|steam|playstation|xbox|nintendo|bar |show|viagem|hotel|airbnb|booking|decolar|latam|gol linhas|azul linhas)/, categoria: 'Lazer' },
  { padrao: /\b(google ads|facebook ads|meta ads|meta platforms|tiktok ads|marketing)/, categoria: 'Marketing' },
];

const REGRAS_ENTRADA: Regra[] = [
  { padrao: /\b(salario|folha|pagto salario|pagamento de salario|holerite|prolabore|pro labore|vencimentos)/, categoria: 'Salário' },
  { padrao: /\b(estorno|reembolso|devolucao|cashback)/, categoria: 'Reembolso' },
  { padrao: /\b(rendimento|resgate|dividendo|juros sobre capital|jcp|cdb|tesouro)/, categoria: 'Investimentos' },
  { padrao: /\b(venda|vendas|mercado pago|pagseguro|stone|cielo|getnet|sumup|infinitepay|ton )/, categoria: 'Vendas' },
  { padrao: /\b(comissao)/, categoria: 'Comissão' },
  { padrao: /\b(pix)/, categoria: 'PIX' },
];

/** Categoria pelo texto; null quando nenhuma regra bate (quem chama decide o padrão). */
export function categoriaPorRegra(descricao: string, fluxo: 'entrada' | 'saida'): string | null {
  const texto = ` ${normalizarDescricao(descricao)} `;
  const regras = fluxo === 'entrada' ? REGRAS_ENTRADA : REGRAS_SAIDA;
  return regras.find((regra) => regra.padrao.test(texto))?.categoria ?? null;
}

/** Forma de pagamento que o app grava (PIX, CARD, BOLETO, BANK_TRANSFER, DEBIT, CASH, OTHER). */
export function formaPorDescricao(descricao: string, cartao = false) {
  if (cartao) return 'CARD';
  const texto = ` ${normalizarDescricao(descricao)} `;
  if (/\bpix\b/.test(texto)) return 'PIX';
  if (/\b(boleto|pagto cobranca|pagamento de titulo|titulo)\b/.test(texto)) return 'BOLETO';
  if (/\b(ted|doc|transf|transferencia)\b/.test(texto)) return 'BANK_TRANSFER';
  if (/\b(compra|cartao|debito visa|debito master|elo)\b/.test(texto)) return 'DEBIT';
  if (/\b(saque)\b/.test(texto)) return 'CASH';
  return 'OTHER';
}

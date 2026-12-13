// Tipos de carteira que o banco guarda (Wallet.type) e o tipo provável pelo nome que a pessoa digitou.

export const TIPOS_CARTEIRA = [
  { valor: 'BANK', rotulo: 'Conta no banco' },
  { valor: 'CASH', rotulo: 'Dinheiro em espécie' },
  { valor: 'CREDIT_CARD', rotulo: 'Cartão de crédito' },
  { valor: 'INVESTMENT', rotulo: 'Reserva ou investimento' },
] as const;

export type TipoCarteira = (typeof TIPOS_CARTEIRA)[number]['valor'];

export function ehTipoCarteira(valor: unknown): valor is TipoCarteira {
  return TIPOS_CARTEIRA.some((tipo) => tipo.valor === valor);
}

/** "Cartão Nubank" → cartão; "Reserva", "Poupança" → reserva; "Carteira", "Dinheiro" → espécie; o resto → banco. */
export function tipoCarteiraPeloNome(nome: string): TipoCarteira {
  const n = String(nome || '').toLowerCase();
  if (/cart[aã]o|cr[eé]dito|fatura/.test(n)) return 'CREDIT_CARD';
  if (/reserva|invest|poupan|cofrinho|caixinha|tesouro|cdb/.test(n)) return 'INVESTMENT';
  if (/carteira|dinheiro|esp[eé]cie/.test(n)) return 'CASH';
  return 'BANK';
}

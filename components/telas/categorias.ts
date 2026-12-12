import {
  ArrowLeftRight,
  Briefcase,
  Car,
  GraduationCap,
  HeartPulse,
  Home,
  Megaphone,
  PiggyBank,
  ShoppingCart,
  Sparkles,
  Store,
  Tag,
  Ticket,
  Undo2,
} from 'lucide-react';
import type { Icone } from '@/components/ui/tipos';

/* Categorias usadas pelo app antigo (mesmos nomes gravados no banco) e um ícone para cada uma. */

export const CATEGORIAS_SAIDA = ['Alimentação', 'Transporte', 'Saúde', 'Educação', 'Lazer', 'Moradia', 'Marketing', 'Outros'];
export const CATEGORIAS_ENTRADA = ['Salário', 'Freelance', 'Comissão', 'Reembolso', 'Vendas', 'Investimentos', 'PIX', 'Outros'];
export const CATEGORIAS_TRANSFERENCIA = ['Outros'];

export const FORMAS_PAGAMENTO = ['PIX', 'Cartão', 'Dinheiro', 'Transferência bancária', 'Boleto', 'Débito', 'Outro'] as const;
export type FormaPagamento = (typeof FORMAS_PAGAMENTO)[number];

const ICONES: Record<string, Icone> = {
  alimentacao: ShoppingCart,
  transporte: Car,
  saude: HeartPulse,
  educacao: GraduationCap,
  lazer: Ticket,
  moradia: Home,
  marketing: Megaphone,
  salario: Briefcase,
  freelance: Sparkles,
  comissao: Briefcase,
  reembolso: Undo2,
  vendas: Store,
  investimentos: PiggyBank,
  transferencia: ArrowLeftRight,
};

export function normalizarTexto(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function iconeDaCategoria(categoria: string): Icone {
  return ICONES[normalizarTexto(categoria)] ?? Tag;
}

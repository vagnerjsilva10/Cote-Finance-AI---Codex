import {
  BadgeCheck,
  CalendarDays,
  CreditCard,
  Home,
  MessageCircle,
  PieChart,
  ReceiptText,
  Settings,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { Icone as LucideIcon } from '@/components/ui/tipos';

export type ItemMenu = {
  /** Trecho da rota depois de /app (vazio = Início). */
  slug: string;
  rotulo: string;
  /** Rótulo curto para o menu inferior do celular. */
  curto?: string;
  icone: LucideIcon;
  grupo: 'principal' | 'conta';
  /** Mostra o selo "Pro" no plano Free. */
  pro?: boolean;
};

export const ITENS_MENU: ItemMenu[] = [
  { slug: '', rotulo: 'Início', icone: Home, grupo: 'principal' },
  { slug: 'lancamentos', rotulo: 'Lançamentos', icone: ReceiptText, grupo: 'principal' },
  { slug: 'contas', rotulo: 'Contas e calendário', curto: 'Contas', icone: CalendarDays, grupo: 'principal' },
  { slug: 'dividas', rotulo: 'Dívidas', icone: CreditCard, grupo: 'principal' },
  { slug: 'metas', rotulo: 'Metas', icone: Target, grupo: 'principal' },
  { slug: 'investimentos', rotulo: 'Investimentos', icone: TrendingUp, grupo: 'principal' },
  { slug: 'carteiras', rotulo: 'Carteiras', icone: Wallet, grupo: 'principal' },
  { slug: 'relatorios', rotulo: 'Relatórios', icone: PieChart, grupo: 'principal' },
  { slug: 'assistente', rotulo: 'Assistente', icone: Sparkles, grupo: 'conta' },
  { slug: 'whatsapp', rotulo: 'WhatsApp', icone: MessageCircle, grupo: 'conta', pro: true },
  { slug: 'assinatura', rotulo: 'Assinatura', icone: BadgeCheck, grupo: 'conta' },
  { slug: 'configuracoes', rotulo: 'Configurações', icone: Settings, grupo: 'conta' },
];

/** Os quatro atalhos do menu inferior no celular (o quinto botão é "Mais"). */
export const SLUGS_MENU_INFERIOR = ['', 'lancamentos', 'contas', 'metas'];

export function hrefItem(base: string, slug: string) {
  return slug ? `${base}/${slug}` : base;
}

export function itemAtivo(pathname: string, base: string, slug: string) {
  if (!slug) return pathname === base || pathname === `${base}/`;
  const alvo = `${base}/${slug}`;
  return pathname === alvo || pathname.startsWith(`${alvo}/`);
}

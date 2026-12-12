import type { Tab } from '@/app/app/_legado/app-legado';

/* Abas do app antigo (?tab=...) e as rotas novas equivalentes. */
export const ROTA_DA_ABA: Record<Tab, string> = {
  dashboard: '/app',
  transactions: '/app/lancamentos',
  agenda: '/app/contas',
  debts: '/app/dividas',
  goals: '/app/metas',
  investments: '/app/investimentos',
  portfolio: '/app/carteiras',
  reports: '/app/relatorios',
  assistant: '/app/assistente',
  integrations: '/app/whatsapp',
  subscription: '/app/assinatura',
  settings: '/app/configuracoes',
};

export function rotaDaAba(aba: string | null | undefined) {
  if (!aba) return null;
  return (ROTA_DA_ABA as Record<string, string>)[aba] ?? null;
}

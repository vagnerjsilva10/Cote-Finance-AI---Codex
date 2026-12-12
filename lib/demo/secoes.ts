/* Itens do menu que ainda não têm tela nova. No /demo eles mostram um convite para criar a conta.
   Fica fora do arquivo 'use client' porque a página do servidor lê a lista para gerar as rotas. */

import type { FotoEstadoVazio } from '@/components/ui/estado-vazio';

export type SecaoDemo = 'dividas' | 'metas' | 'investimentos' | 'carteiras' | 'relatorios' | 'assistente' | 'whatsapp' | 'configuracoes';

export const SECOES_DEMO: Record<SecaoDemo, { titulo: string; eyebrow: string; texto: string; foto: FotoEstadoVazio }> = {
  dividas: {
    titulo: 'Dívidas',
    eyebrow: 'Empréstimos, cartões e acordos',
    texto: 'Cadastre o que você deve e veja quanto falta, quanto os juros custam e qual dívida quitar primeiro.',
    foto: 'seguranca',
  },
  metas: {
    titulo: 'Metas',
    eyebrow: 'Reserva, viagem, compra planejada',
    texto: 'Crie metas com valor e prazo e acompanhe quanto já guardou. As metas do exemplo aparecem no Início.',
    foto: 'familia',
  },
  investimentos: {
    titulo: 'Investimentos',
    eyebrow: 'Patrimônio',
    texto: 'Registre aplicações e acompanhe quanto o seu patrimônio cresce mês a mês.',
    foto: 'servidor',
  },
  carteiras: {
    titulo: 'Carteiras',
    eyebrow: 'Bancos, cartões e dinheiro',
    texto: 'Separe o dinheiro por banco, cartão ou cofrinho e veja o saldo de cada um.',
    foto: 'clt',
  },
  relatorios: {
    titulo: 'Relatórios',
    eyebrow: 'Mês a mês',
    texto: 'Compare meses, veja as categorias que mais pesam e baixe os relatórios em PDF ou CSV.',
    foto: 'autonomo',
  },
  assistente: {
    titulo: 'Assistente',
    eyebrow: 'IA financeira',
    texto: 'Pergunte para a IA sobre os seus gastos e receba sugestões do que fazer com o que sobra no mês.',
    foto: 'aposentados',
  },
  whatsapp: {
    titulo: 'WhatsApp',
    eyebrow: 'Recurso do plano Pro',
    texto: 'Anote um gasto mandando uma mensagem, como “mercado 120 no cartão”, e receba o resumo da semana.',
    foto: 'familia',
  },
  configuracoes: {
    titulo: 'Configurações',
    eyebrow: 'Sua conta',
    texto: 'Perfil, contas financeiras e preferências do app.',
    foto: 'seguranca',
  },
};

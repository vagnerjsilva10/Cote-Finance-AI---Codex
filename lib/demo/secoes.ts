/* Itens do menu que ainda não têm tela nova. No /demo eles mostram um convite para criar a conta.
   Fica fora do arquivo 'use client' porque a página do servidor lê a lista para gerar as rotas. */

import type { FotoEstadoVazio } from '@/components/ui/estado-vazio';

export type SecaoDemo = 'assistente' | 'configuracoes';

export const SECOES_DEMO: Record<SecaoDemo, { titulo: string; eyebrow: string; texto: string; foto: FotoEstadoVazio }> = {
  assistente: {
    titulo: 'Assistente',
    eyebrow: 'IA financeira',
    texto: 'Pergunte para a IA sobre os seus gastos e receba sugestões do que fazer com o que sobra no mês.',
    foto: 'aposentados',
  },
  configuracoes: {
    titulo: 'Configurações',
    eyebrow: 'Sua conta',
    texto: 'Perfil, contas financeiras e preferências do app.',
    foto: 'seguranca',
  },
};

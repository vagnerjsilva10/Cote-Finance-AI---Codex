/* Estado de exemplo da tela de Configurações no /demo. Fica na memória da aba, como o resto da demonstração. */

import type {
  ContaFinanceiraConfig,
  PerfilConfig,
  PreferenciasConfig,
} from '@/components/telas/configuracoes/regras';
import { USUARIO_DEMO, WORKSPACE_DEMO } from './dados';

export type EstadoConfiguracoesDemo = {
  perfil: PerfilConfig;
  contas: ContaFinanceiraConfig[];
  contaAtivaId: string;
  preferencias: PreferenciasConfig;
  /** Quando a conta de exemplo foi criada (primeiro item da atividade). */
  criadaEm: string;
};

export function criarConfiguracoesDemo(agora = new Date()): EstadoConfiguracoesDemo {
  const criadaEm = new Date(agora.getFullYear(), agora.getMonth() - 3, 1, 9, 12);
  return {
    perfil: { nome: USUARIO_DEMO.nome, email: USUARIO_DEMO.email, avatarUrl: null },
    contas: [{ id: WORKSPACE_DEMO.id, nome: WORKSPACE_DEMO.name, papel: 'OWNER' }],
    contaAtivaId: WORKSPACE_DEMO.id,
    preferencias: {
      nomeConta: WORKSPACE_DEMO.name,
      objetivo: 'Organizar meus gastos',
      volume: '20 a 50 lançamentos',
      sugestoesIa: true,
    },
    criadaEm: criadaEm.toISOString(),
  };
}

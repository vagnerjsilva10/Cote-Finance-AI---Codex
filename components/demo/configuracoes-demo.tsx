'use client';

import * as React from 'react';
import { TelaConfiguracoes } from '@/components/telas/configuracoes/tela-configuracoes';
import type { EventoConfig } from '@/components/telas/configuracoes/regras';
import { paraData } from '@/components/telas/formatos';
import { criarConfiguracoesDemo, type EstadoConfiguracoesDemo } from '@/lib/demo/dados-configuracoes';
import { useDemo, useFatiaDemo } from './provedor-demo';
import { AvisoDemo } from './aviso-demo';

/* Configurações do /demo: a mesma tela do app. Perfil e preferências mudam só nesta aba (o nome e a foto também
   aparecem no topo). Dá para criar outra conta financeira, mas os dados de exemplo continuam na conta de exemplo,
   que não pode ser excluída. Nenhuma chamada de API. */

let contador = 0;

export function ConfiguracoesDemo() {
  const { pronto, lancamentos } = useDemo();
  const [estado, atualizar] = useFatiaDemo<EstadoConfiguracoesDemo>('configuracoes', criarConfiguracoesDemo);

  // A atividade sai dos lançamentos de exemplo (os mais recentes primeiro) e da criação da conta.
  const eventos = React.useMemo<EventoConfig[]>(() => {
    if (!estado) return [];
    const agora = Date.now();
    const recentes = lancamentos
      .filter((item) => (paraData(item.data)?.getTime() ?? 0) <= agora)
      .slice(0, 7)
      .map<EventoConfig>((item) => ({ id: `ev-${item.id}`, tipo: 'transaction.created', criadoEm: item.data, autor: 'voce' }));
    return [...recentes, { id: 'ev-conta', tipo: 'workspace.created', criadoEm: estado.criadaEm, autor: 'voce' }];
  }, [estado, lancamentos]);

  return (
    <TelaConfiguracoes
      carregando={!pronto || !estado}
      perfil={estado?.perfil ?? { nome: '', email: '', avatarUrl: null }}
      plano="PRO"
      hrefAssinatura="/demo/assinatura"
      hrefLancamentos="/demo/lancamentos"
      contas={estado?.contas ?? []}
      contaAtivaId={estado?.contaAtivaId ?? null}
      preferencias={estado?.preferencias ?? null}
      eventos={eventos}
      aoSalvarPerfil={async (dados) => {
        const trocouEmail = Boolean(estado && dados.email !== estado.perfil.email);
        atualizar((atual) => ({ ...atual, perfil: dados }));
        return trocouEmail ? 'Na sua conta, enviamos um link de confirmação para o e-mail novo antes de trocar o acesso.' : null;
      }}
      aoSalvarPreferencias={async (dados) => {
        atualizar((atual) => ({
          ...atual,
          preferencias: dados,
          contas: atual.contas.map((conta) => (conta.id === atual.contaAtivaId ? { ...conta, nome: dados.nomeConta } : conta)),
        }));
      }}
      aoCriarConta={async (nome) => {
        // Mesma regra do servidor: cada pessoa pode ter só uma conta no plano Free (a de exemplo é Pro).
        if (estado && estado.contas.length > 1) {
          throw new Error('Você já tem uma conta no plano gratuito. Assine um plano nela (ou exclua-a) antes de criar outra conta.');
        }
        contador += 1;
        atualizar((atual) => ({ ...atual, contas: [...atual.contas, { id: `demo-conta-${contador}`, nome, papel: 'OWNER' }] }));
        return 'Na demonstração, os dados de exemplo continuam na conta que está aberta. Na sua conta, a conta nova abre em seguida.';
      }}
      aoExcluirConta={async () => {
        throw new Error('Na demonstração, a conta de exemplo não pode ser excluída. Na sua conta, este passo apaga tudo o que está nela.');
      }}
      avisoTopo={<AvisoDemo />}
    />
  );
}

'use client';

import * as React from 'react';
import { TelaMetas } from '@/components/telas/metas/tela-metas';
import { useParametroInicial } from '@/lib/use-parametro-inicial';
import { useDemo } from './provedor-demo';
import { AvisoDemo } from './aviso-demo';

/* Metas do /demo: as mesmas metas de exemplo do Início. O que o visitante muda aqui aparece no Início da demonstração. */

let contador = 0;

export function MetasDemo() {
  const { pronto, metas, salvarMeta, excluirMeta } = useDemo();
  const parametroNova = useParametroInicial('nova');
  return (
    <TelaMetas
      metas={metas}
      carregando={!pronto}
      aoSalvar={async (dados, editando) => {
        contador += 1;
        salvarMeta({
          id: editando?.id || `demo-m-${Date.now().toString(36)}-${contador}`,
          nome: dados.nome,
          alvo: dados.alvo,
          atual: dados.atual,
          prazo: dados.prazo || null,
        });
      }}
      aoExcluir={async (meta) => excluirMeta(meta.id)}
      avisoTopo={<AvisoDemo />}
      abrirNova={pronto && parametroNova === '1'}
    />
  );
}

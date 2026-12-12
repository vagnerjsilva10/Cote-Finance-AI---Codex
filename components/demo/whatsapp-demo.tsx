'use client';

import * as React from 'react';
import { TelaWhatsApp, type StatusWhatsApp } from '@/components/telas/whatsapp/tela-whatsapp';
import { useDemo, useFatiaDemo } from './provedor-demo';
import { AvisoDemo } from './aviso-demo';

/* WhatsApp do /demo: o fluxo de conexão por código, sem mandar mensagem nenhuma. O código é sorteado na própria aba e
   "Simular confirmação" faz o papel da mensagem enviada pelo WhatsApp. */

const DESCONECTADO: StatusWhatsApp = { estado: 'desconectado', numero: null, ultimoTeste: null, ultimoErro: null };

function sortearCodigo() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function WhatsAppDemo() {
  const { pronto } = useDemo();
  const [status, atualizar] = useFatiaDemo<StatusWhatsApp>('whatsapp', () => DESCONECTADO);

  return (
    <TelaWhatsApp
      temAcesso
      hrefAssinatura="/demo/assinatura"
      status={status}
      carregando={!pronto || !status}
      aoConectar={async (numero) => {
        const digitos = numero.replace(/\D/g, '');
        const completo = digitos.startsWith('55') ? digitos : `55${digitos}`;
        atualizar(() => ({ estado: 'aguardando', numero: completo, ultimoTeste: null, ultimoErro: null }));
        return { codigo: sortearCodigo(), expiraEm: new Date(Date.now() + 15 * 60_000).toISOString(), numeroEmpresa: null };
      }}
      aoDesconectar={async () => atualizar(() => DESCONECTADO)}
      aoTestar={async () => {
        atualizar((atual) => ({ ...atual, ultimoTeste: new Date().toISOString() }));
        return 'Na demonstração nenhuma mensagem é enviada. Na sua conta, o teste chega no seu WhatsApp em instantes.';
      }}
      aoSimularConfirmacao={() => atualizar((atual) => ({ ...atual, estado: 'conectado' }))}
      avisoTopo={<AvisoDemo />}
    />
  );
}

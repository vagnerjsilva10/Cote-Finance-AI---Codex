'use client';

import * as React from 'react';
import {
  ErroWhatsApp,
  TelaWhatsApp,
  type CodigoWhatsApp,
  type EstadoWhatsApp,
  type StatusWhatsApp,
} from '@/components/telas/whatsapp/tela-whatsapp';
import { useSessao } from '@/components/app/sessao/provedor-sessao';

/* WhatsApp do app: POST /api/workspace/whatsapp com as ações do app antigo (connect, send_test, disconnect). O status
   salvo vem do resumo da conta (whatsapp_status e whatsapp_phone_number). Pedir o código não muda esse status, então
   a tela guarda o "aguardando" até a confirmação chegar pelo WhatsApp. */

function estadoDoServidor(status: string | null | undefined): EstadoWhatsApp {
  const valor = String(status || '').toUpperCase();
  if (valor === 'CONNECTED') return 'conectado';
  if (valor === 'CONNECTING') return 'aguardando';
  if (valor === 'FAILED') return 'falhou';
  return 'desconectado';
}

export function ConteudoWhatsApp() {
  const { obterCabecalhos, shell, carregandoShell, plano, recarregarShell } = useSessao();
  const [local, setLocal] = React.useState<StatusWhatsApp | null>(null);
  const [ultimoTeste, setUltimoTeste] = React.useState<string | null>(null);

  const doServidor = React.useMemo<StatusWhatsApp | null>(() => {
    if (!shell) return null;
    return {
      estado: estadoDoServidor(shell.workspace?.whatsapp_status),
      numero: shell.workspace?.whatsapp_phone_number ?? null,
      ultimoTeste: shell.workspace?.whatsapp_last_test_sent_at ?? null,
      ultimoErro: shell.workspace?.whatsapp_last_error_message ?? null,
    };
  }, [shell]);

  // A confirmação chega pelo WhatsApp e aparece no resumo da conta: aí o status salvo vale mais que o local.
  React.useEffect(() => {
    if (doServidor?.estado === 'conectado') setLocal(null);
  }, [doServidor?.estado, doServidor?.numero]);

  const status = React.useMemo<StatusWhatsApp | null>(() => {
    const base = local ?? doServidor;
    return base ? { ...base, ultimoTeste: ultimoTeste ?? base.ultimoTeste } : null;
  }, [doServidor, local, ultimoTeste]);

  const enviar = async (corpo: Record<string, unknown>, padrao: string) => {
    const resposta = await fetch('/api/workspace/whatsapp', {
      method: 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify(corpo),
    });
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      throw new ErroWhatsApp(typeof dados?.error === 'string' && dados.error ? dados.error : padrao, resposta.status === 429);
    }
    return dados;
  };

  const aoConectar = async (numero: string): Promise<CodigoWhatsApp | null> => {
    const dados = await enviar({ action: 'connect', phoneNumber: numero }, 'Não foi possível conectar o WhatsApp.');
    const conectado = String(dados?.status || '').toUpperCase() === 'CONNECTED';
    const telefone = typeof dados?.phoneNumber === 'string' ? dados.phoneNumber : numero.replace(/\D/g, '');
    if (conectado) {
      await recarregarShell();
      setLocal(null);
      return null;
    }
    setLocal({ estado: 'aguardando', numero: telefone, ultimoTeste: null, ultimoErro: null });
    return {
      codigo: typeof dados?.verificationCode === 'string' ? dados.verificationCode : '',
      expiraEm: typeof dados?.codeExpiresAt === 'string' ? dados.codeExpiresAt : null,
      numeroEmpresa: typeof dados?.businessPhoneNumber === 'string' ? dados.businessPhoneNumber : null,
    };
  };

  const aoDesconectar = async () => {
    await enviar({ action: 'disconnect' }, 'Não foi possível desconectar o WhatsApp.');
    await recarregarShell();
    setLocal(null);
    setUltimoTeste(null);
  };

  const aoTestar = async () => {
    const dados = await enviar(
      { action: 'send_test', phoneNumber: status?.numero ?? '' },
      'Não foi possível enviar o teste do WhatsApp.'
    );
    const quando = dados?.diagnostic?.lastTestSentAt;
    setUltimoTeste(typeof quando === 'string' ? quando : new Date().toISOString());
    return typeof dados?.message === 'string' ? dados.message : null;
  };

  return (
    <TelaWhatsApp
      temAcesso={plano === 'PRO' || plano === 'PREMIUM'}
      hrefAssinatura="/app/assinatura"
      status={status}
      carregando={!shell && carregandoShell}
      aoConectar={aoConectar}
      aoDesconectar={aoDesconectar}
      aoTestar={aoTestar}
      aoVerificar={recarregarShell}
    />
  );
}

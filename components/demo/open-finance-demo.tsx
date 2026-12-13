'use client';

import * as React from 'react';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Modal } from '@/components/ui/modal';
import { CartaoOpenFinance } from '@/components/telas/carteiras/conectar-banco';

/* Open Finance no /demo: a demonstração não conecta banco de verdade. O botão explica, passo a passo, o que acontece
   na conta real e leva ao cadastro. */

const PASSOS = [
  'Você escolhe o seu banco numa lista e autoriza a conexão no app ou site dele.',
  'Cada conta e cartão vira uma carteira aqui, com o saldo que o banco informa.',
  'Os lançamentos dos últimos 90 dias entram com categoria, sem repetir o que você já anotou.',
  'Daí em diante, cada compra e cada Pix novos chegam sozinhos, todos os dias.',
];

export function OpenFinanceDemo() {
  const [aberto, setAberto] = React.useState(false);
  return (
    <>
      <CartaoOpenFinance
        estado={{ disponivel: true, liberado: true, conexoes: [] }}
        hrefAssinatura="/demo/assinatura"
        aoConectar={async () => setAberto(true)}
        aoSincronizar={async () => undefined}
        aoDesconectar={async () => undefined}
      />
      <Modal
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Como funciona na sua conta"
        descricao="Na demonstração não dá para conectar um banco de verdade."
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setAberto(false)}>
              Voltar
            </Botao>
            <BotaoLink href="/signup" seta>
              Criar conta grátis
            </BotaoLink>
          </>
        }
      >
        <ol className="space-y-3">
          {PASSOS.map((passo, indice) => (
            <li key={passo} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--primary-soft)] text-[0.86rem] font-bold text-[var(--primary-strong)]"
              >
                {indice + 1}
              </span>
              <span className="pt-0.5 text-[0.95rem]">{passo}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-[0.88rem] text-[var(--text-secondary)]">
          A conexão é só de leitura: o app vê saldo e lançamentos, mas não faz pagamentos nem transferências. Conectar o
          banco faz parte do plano Pro; no plano grátis você pode importar o extrato (OFX ou CSV).
        </p>
      </Modal>
    </>
  );
}

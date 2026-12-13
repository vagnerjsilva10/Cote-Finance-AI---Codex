'use client';

import * as React from 'react';
import { CheckCircle2, ExternalLink, MessageCircle, RefreshCcw, Send, Smartphone, Unplug } from 'lucide-react';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoLink, classesBotao } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { Campo, Entrada } from '@/components/ui/campo';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Modal } from '@/components/ui/modal';
import { Selo } from '@/components/ui/selo';
import { formatarData } from '@/components/telas/formatos';

/* WhatsApp: conectar o número por um código de 6 dígitos, ver o status, testar o envio e desconectar.
   Componente de apresentação: o app usa POST /api/workspace/whatsapp (connect, send_test, disconnect) e o /demo
   simula tudo na memória da aba. */

export type EstadoWhatsApp = 'conectado' | 'aguardando' | 'falhou' | 'desconectado';

export type StatusWhatsApp = {
  estado: EstadoWhatsApp;
  /** Só dígitos, com DDI (ex.: 5511999999999). */
  numero: string | null;
  ultimoTeste: string | null;
  ultimoErro: string | null;
};

export type CodigoWhatsApp = {
  codigo: string;
  expiraEm: string | null;
  /** Número do Cote Finance AI para onde mandar o código, quando a API informa. */
  numeroEmpresa: string | null;
};

/** Erro das ações. `aguardar` = a API pediu para esperar um minuto antes de outro código. */
export class ErroWhatsApp extends Error {
  aguardar: boolean;
  constructor(mensagem: string, aguardar = false) {
    super(mensagem);
    this.aguardar = aguardar;
  }
}

export type TelaWhatsAppProps = {
  /** Planos Pro e Premium. */
  temAcesso: boolean;
  hrefAssinatura: string;
  status: StatusWhatsApp | null;
  carregando?: boolean;
  /** Pede o código. Devolve null quando o número já ficou conectado direto. */
  aoConectar: (numero: string) => Promise<CodigoWhatsApp | null>;
  aoDesconectar: () => Promise<void>;
  aoTestar: () => Promise<string | null>;
  /** Atualiza o status (a página também chama sozinha enquanto espera o código). */
  aoVerificar?: () => Promise<void>;
  /** Só no /demo: confirma o código sem WhatsApp de verdade. */
  aoSimularConfirmacao?: () => void;
  avisoTopo?: React.ReactNode;
};

const INTERVALO_VERIFICACAO = 10_000;

/** 5511999999999 vira +55 (11) 99999-9999. */
export function formatarTelefone(numero: string | null | undefined) {
  const digitos = String(numero || '').replace(/\D/g, '');
  if (!digitos) return '';
  const m = /^(55)(\d{2})(\d{4,5})(\d{4})$/.exec(digitos);
  return m ? `+${m[1]} (${m[2]}) ${m[3]}-${m[4]}` : `+${digitos}`;
}

function horario(iso: string | null) {
  if (!iso) return null;
  const data = new Date(iso);
  return Number.isNaN(data.getTime())
    ? null
    : data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
}

const SELO: Record<EstadoWhatsApp, { tom: 'verde' | 'amarelo' | 'vermelho' | 'neutro'; texto: string }> = {
  conectado: { tom: 'verde', texto: 'Conectado' },
  aguardando: { tom: 'amarelo', texto: 'Aguardando o código' },
  falhou: { tom: 'vermelho', texto: 'Não conectou' },
  desconectado: { tom: 'neutro', texto: 'Desconectado' },
};

const EXEMPLOS = [
  { mensagem: 'mercado 120 no cartão', resultado: 'Vira uma saída de R$ 120,00.' },
  { mensagem: 'recebi 3500 de salário', resultado: 'Vira uma entrada de R$ 3.500,00.' },
];

export function TelaWhatsApp({
  temAcesso,
  hrefAssinatura,
  status,
  carregando,
  aoConectar,
  aoDesconectar,
  aoTestar,
  aoVerificar,
  aoSimularConfirmacao,
  avisoTopo,
}: TelaWhatsAppProps) {
  const [numero, setNumero] = React.useState('');
  const [codigo, setCodigo] = React.useState<CodigoWhatsApp | null>(null);
  const [trocando, setTrocando] = React.useState(false);
  const [acao, setAcao] = React.useState<'conectar' | 'testar' | 'desconectar' | 'verificar' | null>(null);
  const [aviso, setAviso] = React.useState<{ tom: 'sucesso' | 'erro' | 'info' | 'atencao'; texto: string } | null>(null);
  const [erroNumero, setErroNumero] = React.useState<string | null>(null);
  const [confirmarSaida, setConfirmarSaida] = React.useState(false);
  const estadoAnterior = React.useRef<EstadoWhatsApp | null>(null);
  const estado = status?.estado ?? 'desconectado';

  // Preenche o número salvo uma vez, quando o status chega.
  React.useEffect(() => {
    if (status?.numero && !numero) setNumero(formatarTelefone(status.numero));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status?.numero]);

  // Quando a confirmação chega (pelo WhatsApp), limpa o código e avisa.
  React.useEffect(() => {
    if (estadoAnterior.current && estadoAnterior.current !== 'conectado' && estado === 'conectado') {
      setCodigo(null);
      setTrocando(false);
      setAviso({ tom: 'sucesso', texto: 'Número confirmado. Agora é só mandar mensagens para o Cote Finance AI.' });
    }
    if (estado !== 'aguardando' && estado !== 'conectado') setCodigo(null);
    estadoAnterior.current = estado;
  }, [estado]);

  // Enquanto espera o código, confere o status de tempos em tempos (só com a aba visível e até o código vencer).
  React.useEffect(() => {
    if (estado !== 'aguardando' || !aoVerificar) return;
    const limite = codigo?.expiraEm ? new Date(codigo.expiraEm).getTime() : Date.now() + 15 * 60_000;
    const temporizador = window.setInterval(() => {
      if (Date.now() > limite) {
        window.clearInterval(temporizador);
        return;
      }
      if (document.visibilityState === 'visible') void aoVerificar().catch(() => undefined);
    }, INTERVALO_VERIFICACAO);
    return () => window.clearInterval(temporizador);
  }, [aoVerificar, codigo?.expiraEm, estado]);

  const executar = async (nome: NonNullable<typeof acao>, tarefa: () => Promise<void>) => {
    setAcao(nome);
    try {
      await tarefa();
    } catch (falha) {
      if (falha instanceof ErroWhatsApp && falha.aguardar) {
        setAviso({ tom: 'atencao', texto: falha.message });
      } else {
        setAviso({ tom: 'erro', texto: falha instanceof Error ? falha.message : 'Não deu certo agora. Tente de novo.' });
      }
    } finally {
      setAcao(null);
    }
  };

  const conectar = (evento?: React.FormEvent) => {
    evento?.preventDefault();
    const digitos = numero.replace(/\D/g, '');
    if (digitos.length < 10) {
      setErroNumero('Informe o número com DDD, por exemplo (11) 99999-9999.');
      return;
    }
    setErroNumero(null);
    setAviso(null);
    void executar('conectar', async () => {
      const resposta = await aoConectar(numero);
      setCodigo(resposta);
      setTrocando(false);
      if (!resposta) setAviso({ tom: 'sucesso', texto: 'WhatsApp conectado neste número.' });
    });
  };

  const testar = () => {
    setAviso(null);
    void executar('testar', async () => {
      const mensagem = await aoTestar();
      setAviso({ tom: 'info', texto: mensagem || 'Mensagem de teste enviada. Ela deve chegar em instantes.' });
    });
  };

  const desconectar = () => {
    setAviso(null);
    void executar('desconectar', async () => {
      await aoDesconectar();
      setConfirmarSaida(false);
      setCodigo(null);
      setNumero('');
      setAviso({ tom: 'info', texto: 'WhatsApp desconectado. As mensagens deste número não entram mais na sua conta.' });
    });
  };

  const verificar = () => {
    if (!aoVerificar) return;
    void executar('verificar', aoVerificar);
  };

  const ocupado = acao !== null;
  const mostrarFormulario = estado === 'desconectado' || estado === 'falhou' || trocando || (estado === 'aguardando' && !codigo);
  const linkWhatsApp =
    codigo?.numeroEmpresa && codigo.codigo
      ? `https://wa.me/${codigo.numeroEmpresa.replace(/\D/g, '')}?text=${encodeURIComponent(codigo.codigo)}`
      : null;

  if (!temAcesso && !(carregando && !status)) {
    return (
      <div className="space-y-6">
        <CabecalhoPagina eyebrow="Recurso do plano Pro" titulo="WhatsApp" descricao="Lance gastos e receba resumos por mensagem." />
        {avisoTopo}
        <Cartao espaco="lg">
          <EstadoVazio
            icone="whatsapp"
            titulo="O WhatsApp faz parte do plano Pro"
            texto="Com o Pro, você anota um gasto mandando uma mensagem, como “mercado 120 no cartão”, e recebe por mensagem um resumo das suas contas."
            acao={
              <BotaoLink href={hrefAssinatura} seta>
                Conhecer o Pro
              </BotaoLink>
            }
          />
        </Cartao>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow="Anote pelo celular"
        titulo="WhatsApp"
        descricao="Conecte seu número para lançar gastos e receber resumos por mensagem."
      />
      {avisoTopo}
      {aviso ? <Aviso tom={aviso.tom}>{aviso.texto}</Aviso> : null}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Cartao como="section" aria-labelledby="titulo-conexao">
          <CartaoCabecalho
            id="titulo-conexao"
            titulo="Conexão"
            acao={carregando && !status ? null : <Selo tom={SELO[estado].tom}>{SELO[estado].texto}</Selo>}
          />

          {carregando && !status ? (
            <div className="mt-5 h-40 animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-card-skeleton-bg)]" aria-hidden="true" />
          ) : (
            <div className="mt-5 space-y-5">
              {estado === 'conectado' && !trocando ? (
                <>
                  <div className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] p-4">
                    <span
                      aria-hidden="true"
                      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[var(--whatsapp-soft)] text-[var(--whatsapp)]"
                    >
                      <CheckCircle2 size={20} />
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold">{formatarTelefone(status?.numero) || 'Número conectado'}</p>
                      <p className="text-[0.9rem] text-[var(--text-secondary)]">As mensagens deste número entram na sua conta.</p>
                    </div>
                  </div>
                  {status?.ultimoTeste ? (
                    <p className="text-[0.9rem] text-[var(--text-secondary)]">Último teste enviado em {formatarData(status.ultimoTeste, 'longa')}.</p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <Botao variante="fantasma" tamanho="sm" icone={Send} carregando={acao === 'testar'} disabled={ocupado} onClick={testar}>
                      Enviar mensagem de teste
                    </Botao>
                    <Botao variante="fantasma" tamanho="sm" icone={Smartphone} disabled={ocupado} onClick={() => setTrocando(true)}>
                      Trocar de número
                    </Botao>
                    <Botao variante="texto" tamanho="sm" icone={Unplug} disabled={ocupado} onClick={() => setConfirmarSaida(true)}>
                      Desconectar
                    </Botao>
                  </div>
                </>
              ) : null}

              {estado === 'aguardando' && codigo && !trocando ? (
                <div className="space-y-4">
                  <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-tertiary)] p-5 text-center">
                    <p className="text-[0.88rem] font-semibold text-[var(--text-muted)]">Seu código</p>
                    <p className="num mt-1 text-[2.2rem] font-bold tracking-[0.3em] tabular-nums" aria-label={`Código ${codigo.codigo.split('').join(' ')}`}>
                      {codigo.codigo}
                    </p>
                    {horario(codigo.expiraEm) ? (
                      <p className="mt-1 text-[0.88rem] text-[var(--text-secondary)]">Vale até {horario(codigo.expiraEm)}.</p>
                    ) : null}
                  </div>
                  <ol className="list-decimal space-y-2 pl-5 text-[0.95rem] leading-relaxed">
                    <li>Abra o WhatsApp no número {formatarTelefone(status?.numero) || 'que você informou'}.</li>
                    <li>
                      Mande este código para o Cote Finance AI
                      {codigo.numeroEmpresa ? ` (${formatarTelefone(codigo.numeroEmpresa)})` : ''}, ou responda à mensagem que
                      acabamos de enviar.
                    </li>
                    <li>Esta página confere sozinha e avisa quando o número for confirmado.</li>
                  </ol>
                  <div className="flex flex-wrap gap-2">
                    {linkWhatsApp ? (
                      <a href={linkWhatsApp} target="_blank" rel="noopener noreferrer" className={classesBotao({ tamanho: 'sm' })}>
                        <MessageCircle size={16} aria-hidden="true" />
                        Abrir o WhatsApp
                        <ExternalLink size={14} aria-hidden="true" />
                      </a>
                    ) : null}
                    {aoSimularConfirmacao ? (
                      <Botao tamanho="sm" icone={CheckCircle2} onClick={aoSimularConfirmacao}>
                        Simular confirmação
                      </Botao>
                    ) : null}
                    {aoVerificar ? (
                      <Botao variante="fantasma" tamanho="sm" icone={RefreshCcw} carregando={acao === 'verificar'} disabled={ocupado} onClick={verificar}>
                        Já enviei, conferir
                      </Botao>
                    ) : null}
                    <Botao variante="fantasma" tamanho="sm" disabled={ocupado} onClick={() => conectar()}>
                      Pedir outro código
                    </Botao>
                    <Botao variante="texto" tamanho="sm" disabled={ocupado} onClick={() => setConfirmarSaida(true)}>
                      Cancelar
                    </Botao>
                  </div>
                </div>
              ) : null}

              {mostrarFormulario ? (
                <form onSubmit={conectar} className="space-y-4" noValidate>
                  {estado === 'aguardando' && !codigo && !trocando ? (
                    <Aviso tom="info">
                      Já enviamos um código para {formatarTelefone(status?.numero) || 'o seu número'}. Se você não tem mais o código,
                      peça outro.
                    </Aviso>
                  ) : null}
                  {estado === 'falhou' && status?.ultimoErro ? <Aviso tom="erro">{status.ultimoErro}</Aviso> : null}
                  <Campo rotulo="Seu número de WhatsApp" erro={erroNumero ?? undefined} ajuda="Com DDD. Vamos mandar uma mensagem para confirmar.">
                    <Entrada
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={numero}
                      onChange={(evento) => setNumero(evento.target.value)}
                      placeholder="+55 (11) 99999-9999"
                      maxLength={24}
                    />
                  </Campo>
                  <div className="flex flex-wrap gap-2">
                    <Botao type="submit" icone={Smartphone} carregando={acao === 'conectar'} disabled={ocupado}>
                      {estado === 'aguardando' ? 'Pedir outro código' : 'Conectar'}
                    </Botao>
                    {trocando ? (
                      <Botao variante="fantasma" disabled={ocupado} onClick={() => setTrocando(false)}>
                        Manter o número atual
                      </Botao>
                    ) : null}
                  </div>
                </form>
              ) : null}
            </div>
          )}
        </Cartao>

        <Cartao como="section" aria-labelledby="titulo-como-usar">
          <CartaoCabecalho id="titulo-como-usar" titulo="Como usar" descricao="Depois de conectar, mande mensagens como estas." />
          <ul className="mt-4 space-y-3">
            {EXEMPLOS.map((exemplo) => (
              <li key={exemplo.mensagem} className="rounded-[var(--radius-md)] border border-[var(--border-default)] p-3">
                <p className="w-fit rounded-[var(--radius-md)] bg-[var(--whatsapp-soft)] px-3 py-1.5 text-[0.92rem] font-semibold">
                  {exemplo.mensagem}
                </p>
                <p className="mt-1.5 text-[0.88rem] text-[var(--text-secondary)]">{exemplo.resultado}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[0.92rem] leading-relaxed text-[var(--text-secondary)]">
            O Cote Finance AI também manda por mensagem um resumo com o saldo, as entradas e saídas do mês e as próximas
            contas.
          </p>
        </Cartao>
      </div>

      <Modal
        aberto={confirmarSaida}
        aoFechar={() => (acao === 'desconectar' ? undefined : setConfirmarSaida(false))}
        titulo={estado === 'aguardando' ? 'Cancelar a conexão?' : 'Desconectar o WhatsApp?'}
        descricao="As mensagens deste número deixam de entrar na sua conta. Você pode conectar de novo quando quiser."
        largura="sm"
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setConfirmarSaida(false)} disabled={acao === 'desconectar'}>
              Voltar
            </Botao>
            <Botao variante="perigo" icone={Unplug} carregando={acao === 'desconectar'} onClick={desconectar}>
              {estado === 'aguardando' ? 'Cancelar conexão' : 'Desconectar'}
            </Botao>
          </>
        }
      >
        {status?.numero ? (
          <p className="rounded-[var(--radius-md)] border border-[var(--border-default)] p-4 font-semibold">
            {formatarTelefone(status.numero)}
          </p>
        ) : null}
      </Modal>
    </div>
  );
}

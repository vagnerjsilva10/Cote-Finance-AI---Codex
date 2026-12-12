'use client';

import * as React from 'react';
import { Info, Mic, RotateCcw, Send, Sparkles, Square } from 'lucide-react';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoIcone, BotaoLink } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { Entrada } from '@/components/ui/campo';
import { cn } from '@/lib/utils';
import { formatoDeGravacao, navegadorGravaAudio } from './audio';

/* Assistente: conversa com a IA sobre as finanças da conta, por texto ou áudio.
   Componente de apresentação: o app manda cada pergunta para POST /api/ai/chat e o /demo responde com regras
   simples a partir dos dados de exemplo. */

export const SUGESTOES_ASSISTENTE = [
  'Onde eu mais gasto',
  'Qual meu saldo este mês',
  'Me dê dicas para economizar',
  'Quais são meus maiores gastos',
  'Como estão meus investimentos',
  'Quais dívidas devo priorizar',
];

export type MensagemAssistente = {
  id: string;
  papel: 'usuario' | 'assistente';
  texto: string;
  hora: string;
  audioUrl?: string | null;
  /** Mensagem que não veio da IA (boas-vindas, falha, limite): fica fora do histórico enviado. */
  local?: boolean;
  limite?: boolean;
};

export type PerguntaAssistente = { tipo: 'texto'; texto: string } | { tipo: 'audio'; audio: Blob; formato: string };

export type RespostaAssistente = {
  texto: string;
  /** Endereço local (blob:) do áudio da resposta. A tela libera o endereço quando sai da conversa. */
  audioUrl?: string | null;
  /** O que a IA entendeu do áudio enviado. */
  transcricao?: string | null;
};

export type TurnoAssistente = { papel: 'usuario' | 'assistente'; texto: string };

/** Erro de uma pergunta. `limite` = o plano não tem mais usos da IA neste mês. */
export class ErroAssistente extends Error {
  limite: boolean;
  constructor(mensagem: string, limite = false) {
    super(mensagem);
    this.name = 'ErroAssistente';
    this.limite = limite;
  }
}

const BOAS_VINDAS =
  'Sou o assistente financeiro do Cote Finance AI. Pergunte sobre seus gastos, metas, investimentos e dívidas, ou escolha uma das sugestões.';

function horaAgora() {
  return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
}

function conversaInicial(): MensagemAssistente[] {
  return [{ id: 'boas-vindas', papel: 'assistente', texto: BOAS_VINDAS, hora: '', local: true }];
}

/** Negrito com **texto**, como o app antigo mostrava as respostas. */
function textoComNegrito(texto: string) {
  return texto
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((parte, indice) =>
      parte.startsWith('**') && parte.endsWith('**') ? (
        <strong key={indice} className="font-semibold">
          {parte.slice(2, -2)}
        </strong>
      ) : (
        <React.Fragment key={indice}>{parte}</React.Fragment>
      )
    );
}

/** Quebra a resposta em parágrafos e itens de lista (1. / - / *), sem interpretar o resto do markdown. */
function TextoResposta({ texto }: { texto: string }) {
  const linhas = texto.replace(/\r\n?/g, '\n').split('\n');
  return (
    <div className="space-y-1.5">
      {linhas.map((linha, indice) => {
        const limpa = linha.trim();
        if (!limpa) return <div key={indice} className="h-1" aria-hidden="true" />;
        const titulo = /^#{1,6}\s+(.*)$/.exec(limpa);
        if (titulo) {
          return (
            <p key={indice} className="font-semibold">
              {textoComNegrito(titulo[1])}
            </p>
          );
        }
        const numerado = /^(\d+)[.)]\s+(.*)$/.exec(limpa);
        const marcador = /^[-*•]\s+(.*)$/.exec(limpa);
        if (numerado || marcador) {
          return (
            <div key={indice} className="flex items-start gap-2">
              <span className="shrink-0 font-semibold text-[var(--text-secondary)]">{numerado ? `${numerado[1]}.` : '•'}</span>
              <p className="min-w-0 break-words">{textoComNegrito(numerado ? numerado[2] : marcador![1])}</p>
            </div>
          );
        }
        return (
          <p key={indice} className="whitespace-pre-wrap break-words">
            {textoComNegrito(limpa)}
          </p>
        );
      })}
    </div>
  );
}

function BotaoSugestao({ texto, aoEscolher, desativado }: { texto: string; aoEscolher: (texto: string) => void; desativado: boolean }) {
  return (
    <button
      type="button"
      onClick={() => aoEscolher(texto)}
      disabled={desativado}
      className="min-h-9 rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-left text-[0.88rem] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary-strong)] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {texto}
    </button>
  );
}

export type TelaAssistenteProps = {
  /** Dados da conta carregados (as respostas usam o resumo deles). */
  pronto: boolean;
  aoPerguntar: (pergunta: PerguntaAssistente, historico: TurnoAssistente[]) => Promise<RespostaAssistente>;
  permiteAudio: boolean;
  /** Só no plano Free: usos da IA no mês. */
  uso?: { usadas: number; limite: number } | null;
  hrefAssinatura: string;
  /** Aviso sobre os dados (ex.: falha ao carregar), mostrado acima da conversa. */
  aviso?: React.ReactNode;
  avisoTopo?: React.ReactNode;
  /** Texto extra no cartão "Como funciona". */
  nota?: React.ReactNode;
  sugestoes?: string[];
};

export function TelaAssistente({
  pronto,
  aoPerguntar,
  permiteAudio,
  uso,
  hrefAssinatura,
  aviso,
  avisoTopo,
  nota,
  sugestoes = SUGESTOES_ASSISTENTE,
}: TelaAssistenteProps) {
  const [mensagens, setMensagens] = React.useState<MensagemAssistente[]>(conversaInicial);
  const [texto, setTexto] = React.useState('');
  const [enviando, setEnviando] = React.useState<'texto' | 'audio' | null>(null);
  const [gravando, setGravando] = React.useState(false);
  const [erroMicrofone, setErroMicrofone] = React.useState<string | null>(null);
  const [temMicrofone, setTemMicrofone] = React.useState(false);

  const mensagensRef = React.useRef(mensagens);
  mensagensRef.current = mensagens;
  const contador = React.useRef(0);
  const listaRef = React.useRef<HTMLDivElement>(null);
  const campoRef = React.useRef<HTMLInputElement>(null);
  const gravadorRef = React.useRef<MediaRecorder | null>(null);
  const fluxoRef = React.useRef<MediaStream | null>(null);
  const pedacosRef = React.useRef<Blob[]>([]);
  const descartarGravacao = React.useRef(false);

  React.useEffect(() => {
    setTemMicrofone(permiteAudio && navegadorGravaAudio());
  }, [permiteAudio]);

  // Rola só a lista de mensagens (não a página) quando chega mensagem nova.
  React.useEffect(() => {
    const lista = listaRef.current;
    if (lista) lista.scrollTop = lista.scrollHeight;
  }, [mensagens, enviando]);

  const liberarAudios = React.useCallback((lista: MensagemAssistente[]) => {
    for (const mensagem of lista) {
      if (mensagem.audioUrl) URL.revokeObjectURL(mensagem.audioUrl);
    }
  }, []);

  const encerrarMicrofone = React.useCallback(() => {
    fluxoRef.current?.getTracks().forEach((faixa) => faixa.stop());
    fluxoRef.current = null;
    gravadorRef.current = null;
  }, []);

  React.useEffect(
    () => () => {
      descartarGravacao.current = true;
      if (gravadorRef.current && gravadorRef.current.state !== 'inactive') gravadorRef.current.stop();
      encerrarMicrofone();
      liberarAudios(mensagensRef.current);
    },
    [encerrarMicrofone, liberarAudios]
  );

  const novoId = (prefixo: string) => {
    contador.current += 1;
    return `${prefixo}-${contador.current}`;
  };

  const ocupado = enviando !== null || gravando;
  const limiteAtingido = Boolean(uso && uso.usadas >= uso.limite);
  const temPerguntas = mensagens.some((mensagem) => mensagem.papel === 'usuario');

  const enviar = async (pergunta: PerguntaAssistente, textoUsuario: string) => {
    const historico: TurnoAssistente[] = mensagensRef.current
      .filter((mensagem) => !mensagem.local)
      .map((mensagem) => ({ papel: mensagem.papel, texto: mensagem.texto }));
    const idPergunta = novoId('pergunta');
    setMensagens((atual) => [...atual, { id: idPergunta, papel: 'usuario', texto: textoUsuario, hora: horaAgora() }]);
    setEnviando(pergunta.tipo);
    try {
      const resposta = await aoPerguntar(pergunta, historico);
      const transcricao = resposta.transcricao?.trim();
      setMensagens((atual) => [
        ...atual.map((mensagem) => (transcricao && mensagem.id === idPergunta ? { ...mensagem, texto: transcricao } : mensagem)),
        {
          id: novoId('resposta'),
          papel: 'assistente',
          texto: resposta.texto.trim() || 'Resposta em áudio.',
          hora: horaAgora(),
          audioUrl: resposta.audioUrl || null,
        },
      ]);
    } catch (falha) {
      const limite = falha instanceof ErroAssistente && falha.limite;
      const motivo = falha instanceof Error && falha.message ? falha.message : 'Tente de novo em alguns instantes.';
      setMensagens((atual) => [
        ...atual,
        {
          id: novoId('falha'),
          papel: 'assistente',
          texto: limite ? motivo : `Não consegui responder agora. ${motivo}`,
          hora: horaAgora(),
          local: true,
          limite,
        },
      ]);
    } finally {
      setEnviando(null);
    }
  };

  const perguntar = (conteudo: string) => {
    const pergunta = conteudo.trim();
    if (!pergunta || ocupado || !pronto) return;
    setTexto('');
    void enviar({ tipo: 'texto', texto: pergunta }, pergunta);
  };

  const iniciarGravacao = async () => {
    setErroMicrofone(null);
    try {
      const fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
      const formato = formatoDeGravacao();
      const gravador = formato ? new MediaRecorder(fluxo, { mimeType: formato }) : new MediaRecorder(fluxo);
      fluxoRef.current = fluxo;
      gravadorRef.current = gravador;
      pedacosRef.current = [];
      descartarGravacao.current = false;

      gravador.ondataavailable = (evento) => {
        if (evento.data && evento.data.size > 0) pedacosRef.current.push(evento.data);
      };
      gravador.onstop = () => {
        setGravando(false);
        const pedacos = pedacosRef.current;
        pedacosRef.current = [];
        const tipo = gravador.mimeType || formato || 'audio/webm';
        encerrarMicrofone();
        if (descartarGravacao.current || !pedacos.length) return;
        void enviar({ tipo: 'audio', audio: new Blob(pedacos, { type: tipo }), formato: tipo }, 'Mensagem de voz');
      };
      gravador.onerror = () => {
        setGravando(false);
        encerrarMicrofone();
        setErroMicrofone('A gravação falhou. Tente de novo.');
      };

      gravador.start();
      setGravando(true);
    } catch {
      encerrarMicrofone();
      setGravando(false);
      setErroMicrofone('Não consegui usar o microfone. Confira se o navegador tem permissão para isso.');
    }
  };

  const alternarGravacao = () => {
    if (gravando) {
      gravadorRef.current?.stop();
      return;
    }
    void iniciarGravacao();
  };

  const novaConversa = () => {
    liberarAudios(mensagens);
    setMensagens(conversaInicial());
    setTexto('');
    campoRef.current?.focus();
  };

  const desativado = ocupado || !pronto;

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow="IA financeira"
        titulo="Assistente"
        descricao="Pergunte sobre seus gastos, metas, investimentos e dívidas. As respostas usam os números da sua conta."
        acoes={
          temPerguntas ? (
            <Botao variante="fantasma" icone={RotateCcw} onClick={novaConversa} disabled={ocupado}>
              Nova conversa
            </Botao>
          ) : null
        }
      />

      {avisoTopo}
      {aviso}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Cartao como="section" espaco="nenhum" aria-labelledby="titulo-conversa" className="flex flex-col overflow-hidden">
          <h2 id="titulo-conversa" className="sr-only">
            Conversa com o assistente
          </h2>
          <div
            ref={listaRef}
            role="log"
            aria-live="polite"
            aria-busy={enviando !== null}
            className="h-[min(62vh,560px)] min-h-[320px] space-y-4 overflow-y-auto p-4 sm:p-5"
          >
            {mensagens.map((mensagem) =>
              mensagem.papel === 'usuario' ? (
                <div key={mensagem.id} className="flex flex-col items-end gap-1">
                  <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-[var(--radius-lg)] rounded-tr-[var(--radius-sm)] bg-[var(--primary)] px-4 py-2.5 text-[0.95rem] leading-relaxed text-[var(--text-on-primary)]">
                    {mensagem.texto}
                  </p>
                  <span className="mr-1 text-[0.78rem] text-[var(--text-muted)]">{mensagem.hora}</span>
                </div>
              ) : (
                <div key={mensagem.id} className="flex flex-col items-start gap-1">
                  <div
                    className={cn(
                      'max-w-[92%] rounded-[var(--radius-lg)] rounded-tl-[var(--radius-sm)] border px-4 py-3 text-[0.95rem] leading-relaxed',
                      mensagem.limite
                        ? 'border-[var(--border-default)] bg-[color:var(--primary-soft)]'
                        : 'border-[var(--border-default)] bg-[var(--bg-tertiary)]'
                    )}
                  >
                    <TextoResposta texto={mensagem.texto} />
                    {mensagem.limite ? (
                      <BotaoLink href={hrefAssinatura} tamanho="sm" className="mt-3" seta>
                        Conhecer o Pro
                      </BotaoLink>
                    ) : null}
                    {mensagem.audioUrl ? (
                      <audio controls preload="none" src={mensagem.audioUrl} className="mt-3 h-9 w-full">
                        Seu navegador não toca o áudio da resposta.
                      </audio>
                    ) : null}
                  </div>
                  {mensagem.hora ? <span className="ml-1 text-[0.78rem] text-[var(--text-muted)]">{mensagem.hora}</span> : null}
                </div>
              )
            )}

            {!temPerguntas ? (
              <div className="flex flex-wrap gap-2 lg:hidden">
                {sugestoes.map((sugestao) => (
                  <BotaoSugestao key={sugestao} texto={sugestao} aoEscolher={perguntar} desativado={desativado} />
                ))}
              </div>
            ) : null}

            {enviando ? (
              <p className="flex items-center gap-2 text-[0.9rem] font-semibold text-[var(--primary-strong)]">
                <Sparkles size={16} aria-hidden="true" className="animate-pulse" />
                {enviando === 'audio' ? 'Ouvindo o seu áudio e preparando a resposta...' : 'Preparando a resposta...'}
              </p>
            ) : null}
          </div>

          <div className="border-t border-[var(--border-default)] p-4 sm:p-5">
            {limiteAtingido && uso ? (
              <Aviso
                tom="atencao"
                className="mb-3"
                titulo={`Você já usou os ${uso.limite} usos da IA do plano Free neste mês`}
                acao={
                  <BotaoLink href={hrefAssinatura} tamanho="sm" variante="branco">
                    Conhecer o Pro
                  </BotaoLink>
                }
              >
                No Pro, você conversa com o assistente sem se preocupar com esse limite.
              </Aviso>
            ) : null}

            <form
              className="flex items-center gap-2"
              onSubmit={(evento) => {
                evento.preventDefault();
                perguntar(texto);
              }}
            >
              <label htmlFor="pergunta-assistente" className="sr-only">
                Sua pergunta
              </label>
              <Entrada
                ref={campoRef}
                id="pergunta-assistente"
                value={texto}
                onChange={(evento) => setTexto(evento.target.value)}
                placeholder={pronto ? 'Escreva sua pergunta' : 'Carregando seus dados...'}
                disabled={desativado}
                autoComplete="off"
                maxLength={2000}
                className="min-w-0 flex-1"
              />
              {temMicrofone ? (
                <BotaoIcone
                  icone={gravando ? Square : Mic}
                  rotulo={gravando ? 'Parar e enviar o áudio' : 'Gravar uma pergunta'}
                  onClick={alternarGravacao}
                  disabled={!pronto || enviando !== null}
                  aria-pressed={gravando}
                  className={cn(gravando && 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]')}
                />
              ) : null}
              <Botao type="submit" icone={Send} disabled={desativado || !texto.trim()} carregando={enviando === 'texto'}>
                Enviar
              </Botao>
            </form>

            {gravando ? (
              <p className="mt-2 text-[0.88rem] font-semibold text-[var(--danger)]" role="status">
                Gravando. Toque no quadrado para enviar.
              </p>
            ) : null}
            {erroMicrofone ? (
              <p className="mt-2 text-[0.88rem] text-[var(--danger)]" role="alert">
                {erroMicrofone}
              </p>
            ) : null}
            {uso && !limiteAtingido ? (
              <p className="mt-2 text-[0.85rem] text-[var(--text-secondary)]">
                Plano Free: {uso.usadas} de {uso.limite} usos da IA neste mês.
              </p>
            ) : null}
          </div>
        </Cartao>

        <div className="space-y-4">
          <Cartao como="aside" aria-labelledby="titulo-sugestoes" className="hidden lg:block">
            <CartaoCabecalho id="titulo-sugestoes" titulo="Perguntas para começar" descricao="Toque em uma para enviar." />
            <div className="mt-4 flex flex-col items-start gap-2">
              {sugestoes.map((sugestao) => (
                <BotaoSugestao key={sugestao} texto={sugestao} aoEscolher={perguntar} desativado={desativado} />
              ))}
            </div>
          </Cartao>

          <Cartao como="aside" aria-labelledby="titulo-como-funciona">
            <CartaoCabecalho id="titulo-como-funciona" titulo="Como funciona" />
            <ul className="mt-3 space-y-2.5 text-[0.92rem] leading-relaxed text-[var(--text-secondary)]">
              <li>
                O assistente lê o saldo das carteiras, os lançamentos do mês, as metas, os investimentos e as dívidas da conta.
              </li>
              {temMicrofone ? <li>Você pode escrever ou gravar a pergunta. A resposta também vem em áudio.</li> : null}
              <li>A IA pode errar. Confira os números antes de tomar uma decisão.</li>
            </ul>
            {nota ? (
              <p className="mt-3 flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--border-default)] p-3 text-[0.88rem] leading-relaxed text-[var(--text-secondary)]">
                <Info size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                <span>{nota}</span>
              </p>
            ) : null}
          </Cartao>
        </div>
      </div>
    </div>
  );
}

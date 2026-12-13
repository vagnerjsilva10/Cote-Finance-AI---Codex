'use client';

import * as React from 'react';
import { Landmark, Link2, Lock, RefreshCcw, ShieldCheck, Unlink, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { Modal } from '@/components/ui/modal';
import { Selo, type TomSelo } from '@/components/ui/selo';

/* Open Finance na tela de Carteiras: conectar o banco (o widget da Pluggy abre por cima), ver cada conexão com o status
   e a última atualização, sincronizar, reconectar quando o banco pede login de novo e desconectar. Componente de
   apresentação: o app chama as rotas /api/open-finance e o /demo só explica como funciona. */

export type ConexaoBancoTela = {
  id: string;
  banco: string;
  logo: string | null;
  status: string;
  erro: string | null;
  ultimaSincronizacao: string | null;
  /** Uma sincronização está rodando agora no servidor. */
  sincronizando?: boolean;
  contas: { nome: string; tipo: string }[];
};

export type AvisoOpenFinance = { tom: 'sucesso' | 'erro' | 'info'; texto: string };

export type EstadoOpenFinance = {
  /** Credenciais da Pluggy no servidor e tabela criada. */
  disponivel: boolean;
  /** O plano permite conectar banco (Pro e Premium). */
  liberado: boolean;
  conexoes: ConexaoBancoTela[];
};

const STATUS: Record<string, { rotulo: string; tom: TomSelo }> = {
  UPDATED: { rotulo: 'Em dia', tom: 'verde' },
  UPDATING: { rotulo: 'Atualizando', tom: 'azul' },
  LOGIN_ERROR: { rotulo: 'Precisa reconectar', tom: 'vermelho' },
  OUTDATED: { rotulo: 'Desatualizado', tom: 'amarelo' },
  WAITING_USER_INPUT: { rotulo: 'Aguardando você', tom: 'amarelo' },
};

const PRECISA_RECONECTAR = new Set(['LOGIN_ERROR', 'OUTDATED', 'WAITING_USER_INPUT']);

function quandoAtualizou(iso: string | null) {
  if (!iso) return 'Ainda não atualizado';
  const minutos = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutos < 1) return 'Atualizado agora';
  if (minutos < 60) return `Atualizado há ${minutos} min`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `Atualizado há ${horas} h`;
  return `Atualizado em ${new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })}`;
}

const GARANTIAS = [
  { icone: Zap, texto: 'Saldo e lançamentos entram sozinhos, já com categoria.' },
  { icone: Lock, texto: 'Só leitura: o Cote Finance não faz pagamentos nem transferências.' },
  { icone: ShieldCheck, texto: 'Você autoriza no seu banco e pode desconectar quando quiser.' },
];

function LogoBanco({ conexao }: { conexao: ConexaoBancoTela }) {
  const [falhou, setFalhou] = React.useState(false);
  if (conexao.logo && !falhou) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={conexao.logo}
        alt=""
        width={44}
        height={44}
        onError={() => setFalhou(true)}
        className="size-11 shrink-0 rounded-full border border-[var(--border-default)] bg-white object-contain p-1"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--primary-soft)] text-[var(--primary-strong)]"
    >
      <Landmark size={20} />
    </span>
  );
}

export function CartaoOpenFinance({
  estado,
  hrefAssinatura,
  aoConectar,
  aoSincronizar,
  aoDesconectar,
  aviso,
}: {
  estado: EstadoOpenFinance | null;
  hrefAssinatura: string;
  /** Abre o widget. Com conexaoId, abre no modo de reconectar aquela conexão. */
  aoConectar: (conexaoId?: string) => Promise<void>;
  aoSincronizar: (conexaoId: string) => Promise<void>;
  aoDesconectar: (conexaoId: string) => Promise<void>;
  /** Aviso vindo de fora (ex.: banco conectado, importando os lançamentos). */
  aviso?: AvisoOpenFinance | null;
}) {
  const [ocupado, setOcupado] = React.useState<string | null>(null);
  const [erro, setErro] = React.useState<string | null>(null);
  const [paraDesconectar, setParaDesconectar] = React.useState<ConexaoBancoTela | null>(null);

  if (!estado || !estado.disponivel) return null;

  const executar = async (chave: string, acao: () => Promise<void>) => {
    setOcupado(chave);
    setErro(null);
    try {
      await acao();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível concluir agora.');
    } finally {
      setOcupado(null);
    }
  };

  const conexoes = estado.conexoes;
  const semConexao = conexoes.length === 0;

  return (
    <Cartao como="section" aria-labelledby="titulo-open-finance" className={cn(semConexao && 'cj-cartao-destaque')}>
      <CartaoCabecalho
        id="titulo-open-finance"
        titulo={semConexao ? 'Conecte seu banco' : 'Bancos conectados'}
        descricao={
          semConexao
            ? 'Pelo Open Finance, o saldo e os lançamentos do banco aparecem aqui sem digitar nada.'
            : 'Os lançamentos novos entram sozinhos. Confira as categorias em Lançamentos quando quiser.'
        }
        acao={
          !semConexao && estado.liberado ? (
            <Botao
              variante="fantasma"
              tamanho="sm"
              icone={Link2}
              carregando={ocupado === 'novo'}
              onClick={() => void executar('novo', () => aoConectar())}
            >
              Conectar outro banco
            </Botao>
          ) : null
        }
      />

      {aviso ? (
        <Aviso tom={aviso.tom} className="mt-4">
          {aviso.texto}
        </Aviso>
      ) : null}
      {erro ? (
        <Aviso tom="erro" className="mt-4">
          {erro}
        </Aviso>
      ) : null}

      {semConexao ? (
        <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <ul className="space-y-2.5">
            {GARANTIAS.map(({ icone: Icone, texto }) => (
              <li key={texto} className="flex items-start gap-2.5 text-[0.95rem]">
                <Icone size={18} className="mt-0.5 shrink-0 text-[var(--primary)]" aria-hidden="true" />
                <span>{texto}</span>
              </li>
            ))}
          </ul>
          {estado.liberado ? (
            <Botao icone={Link2} carregando={ocupado === 'novo'} onClick={() => void executar('novo', () => aoConectar())}>
              Conectar banco
            </Botao>
          ) : (
            <div className="space-y-2 md:text-right">
              <BotaoLink href={hrefAssinatura} seta>
                Conectar com o plano Pro
              </BotaoLink>
              <p className="text-[0.86rem] text-[var(--text-secondary)]">No plano grátis, use Importar extrato (OFX ou CSV).</p>
            </div>
          )}
        </div>
      ) : (
        <ul className="mt-5 divide-y divide-[var(--border-default)]">
          {conexoes.map((conexao) => {
            const status = conexao.sincronizando
              ? STATUS.UPDATING
              : STATUS[conexao.status] ?? { rotulo: conexao.status, tom: 'neutro' as TomSelo };
            const reconectar = PRECISA_RECONECTAR.has(conexao.status);
            return (
              <li key={conexao.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-start gap-3">
                  <LogoBanco conexao={conexao} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="min-w-0 truncate font-bold">{conexao.banco}</h3>
                      <Selo tom={status.tom}>{status.rotulo}</Selo>
                    </div>
                    <p className="mt-0.5 text-[0.9rem] text-[var(--text-secondary)]">
                      {quandoAtualizou(conexao.ultimaSincronizacao)}
                      {conexao.contas.length > 0
                        ? ` · ${conexao.contas.length} ${conexao.contas.length === 1 ? 'conta' : 'contas'}: ${conexao.contas
                            .map((conta) => conta.nome)
                            .join(', ')}`
                        : ''}
                    </p>
                    {conexao.erro && reconectar ? (
                      <p className="mt-1 text-[0.9rem] text-[var(--danger)]">{conexao.erro}</p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {reconectar && estado.liberado ? (
                        <Botao
                          tamanho="sm"
                          icone={Link2}
                          carregando={ocupado === `re:${conexao.id}`}
                          onClick={() => void executar(`re:${conexao.id}`, () => aoConectar(conexao.id))}
                        >
                          Reconectar
                        </Botao>
                      ) : (
                        <Botao
                          variante="fantasma"
                          tamanho="sm"
                          icone={RefreshCcw}
                          carregando={ocupado === `sinc:${conexao.id}`}
                          onClick={() => void executar(`sinc:${conexao.id}`, () => aoSincronizar(conexao.id))}
                        >
                          Sincronizar agora
                        </Botao>
                      )}
                      <Botao
                        variante="texto"
                        tamanho="sm"
                        icone={Unlink}
                        onClick={() => setParaDesconectar(conexao)}
                        className="ml-auto hover:text-[var(--danger)]"
                      >
                        Desconectar
                      </Botao>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        aberto={Boolean(paraDesconectar)}
        aoFechar={() => setParaDesconectar(null)}
        titulo={`Desconectar ${paraDesconectar?.banco ?? 'banco'}?`}
        descricao="Os lançamentos que já vieram do banco continuam no app. Só param de chegar os novos."
        largura="sm"
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setParaDesconectar(null)}>
              Cancelar
            </Botao>
            <Botao
              variante="perigo"
              carregando={ocupado === 'desconectar'}
              onClick={() => {
                const alvo = paraDesconectar;
                if (!alvo) return;
                void executar('desconectar', async () => {
                  await aoDesconectar(alvo.id);
                  setParaDesconectar(null);
                });
              }}
            >
              Desconectar
            </Botao>
          </>
        }
      >
        <p className="text-[0.95rem] text-[var(--text-secondary)]">Você pode conectar de novo quando quiser.</p>
      </Modal>
    </Cartao>
  );
}

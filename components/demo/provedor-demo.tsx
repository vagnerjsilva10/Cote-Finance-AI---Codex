'use client';

import * as React from 'react';
import Link from 'next/link';
import { CascaApp } from '@/components/app/casca/casca-app';
import type { LancamentoTela, MetaTela } from '@/components/telas/tipos';
import type { DadosFormLancamento } from '@/components/telas/lancamentos/form-lancamento';
import type { ResumoAssinatura } from '@/components/telas/assinatura/tela-assinatura';
import type { FinancialCalendarOccurrence, FinancialEventStatus } from '@/lib/financial-calendar/types';
import {
  USUARIO_DEMO,
  WORKSPACE_DEMO,
  criarAssinaturaDemo,
  criarCarteirasDemo,
  criarEventosDoMes,
  criarLancamentosDemo,
  criarMetasDemo,
  criarOcorrenciaDemo,
  type CarteiraDemo,
} from '@/lib/demo/dados';
import type { EstadoConfiguracoesDemo } from '@/lib/demo/dados-configuracoes';

/* Estado da demonstração. Tudo fica só na memória da aba: o que o visitante cria, edita ou exclui some ao recarregar.
   Nenhuma função aqui chama API, Supabase ou banco. Os dados são montados depois de montar na tela, porque as datas de
   exemplo dependem do dia de hoje no aparelho de quem visita. */

export type EventoDemoNovo = {
  titulo: string;
  descricao: string | null;
  tipo: string;
  valor: number | null;
  categoria: string | null;
  data: string;
  recorrencia: string;
  status: string;
};

type EstadoDemo = {
  pronto: boolean;
  lancamentos: LancamentoTela[];
  metas: MetaTela[];
  /** Carteiras de exemplo (as que o visitante cria entram aqui e aparecem em Lançamentos). */
  carteiras: CarteiraDemo[];
  assinatura: ResumoAssinatura | null;
  eventosDoMes: (mes: Date) => FinancialCalendarOccurrence[];
  salvarLancamento: (dados: DadosFormLancamento, id?: string) => void;
  excluirLancamento: (id: string) => void;
  salvarMeta: (meta: MetaTela) => void;
  excluirMeta: (id: string) => void;
  criarCarteira: (nome: string, saldoInicial: number) => void;
  excluirCarteira: (id: string) => void;
  marcarEvento: (evento: FinancialCalendarOccurrence, acao: 'paid' | 'received') => void;
  excluirEvento: (evento: FinancialCalendarOccurrence) => void;
  salvarEvento: (dados: EventoDemoNovo, editando?: FinancialCalendarOccurrence | null) => void;
  /** Estado das outras telas do /demo (dívidas, carteiras...), guardado por chave. */
  fatias: Record<string, unknown>;
  definirFatia: (chave: string, atualizar: (atual: unknown) => unknown) => void;
};

const ContextoDemo = React.createContext<EstadoDemo | null>(null);

export function useDemo() {
  const contexto = React.useContext(ContextoDemo);
  if (!contexto) throw new Error('useDemo precisa estar dentro de ProvedorDemo.');
  return contexto;
}

let contador = 0;
function novoId(prefixo: string) {
  contador += 1;
  return `${prefixo}-${Date.now().toString(36)}-${contador}`;
}

export function ProvedorDemo({ children }: { children: React.ReactNode }) {
  const [pronto, setPronto] = React.useState(false);
  const [lancamentos, setLancamentos] = React.useState<LancamentoTela[]>([]);
  const [metas, setMetas] = React.useState<MetaTela[]>([]);
  const [carteiras, setCarteiras] = React.useState<CarteiraDemo[]>([]);
  const [assinatura, setAssinatura] = React.useState<ResumoAssinatura | null>(null);
  /** Mudanças nas contas de exemplo: null = excluída. */
  const [alteracoes, setAlteracoes] = React.useState<Record<string, Partial<FinancialCalendarOccurrence> | null>>({});
  const [extras, setExtras] = React.useState<FinancialCalendarOccurrence[]>([]);
  const [fatias, setFatias] = React.useState<Record<string, unknown>>({});

  const definirFatia = React.useCallback((chave: string, atualizar: (atual: unknown) => unknown) => {
    setFatias((atual) => {
      const proximo = atualizar(atual[chave]);
      return proximo === undefined ? atual : { ...atual, [chave]: proximo };
    });
  }, []);

  React.useEffect(() => {
    const agora = new Date();
    setLancamentos(criarLancamentosDemo(agora));
    setMetas(criarMetasDemo(agora));
    setCarteiras(criarCarteirasDemo());
    setAssinatura(criarAssinaturaDemo(agora));
    setPronto(true);
  }, []);

  const eventosDoMes = React.useCallback(
    (mes: Date) => {
      const base = criarEventosDoMes(mes)
        .filter((evento) => alteracoes[evento.id] !== null)
        .map((evento) => (alteracoes[evento.id] ? { ...evento, ...alteracoes[evento.id] } : evento));
      const prefixo = `${mes.getFullYear()}-${String(mes.getMonth() + 1).padStart(2, '0')}`;
      const criados = extras
        .filter((evento) => alteracoes[evento.id] !== null)
        .map((evento) => (alteracoes[evento.id] ? { ...evento, ...alteracoes[evento.id] } : evento))
        .filter((evento) => evento.date.startsWith(prefixo));
      return [...base, ...criados];
    },
    [alteracoes, extras]
  );

  const salvarLancamento = React.useCallback((dados: DadosFormLancamento, id?: string) => {
    const item: LancamentoTela = {
      id: id || novoId('demo-l'),
      descricao: dados.descricao,
      categoria: dados.categoria,
      data: `${dados.data}T12:00:00-03:00`,
      valor: dados.valor,
      tipo: dados.tipo,
      carteira: dados.carteira,
      carteiraDestino: dados.tipo === 'transfer' ? dados.carteiraDestino : null,
      formaPagamento: dados.formaPagamento,
      status: 'CONFIRMED',
    };
    setLancamentos((atual) => {
      const lista = id ? atual.map((existente) => (existente.id === id ? item : existente)) : [item, ...atual];
      return [...lista].sort((a, b) => b.data.localeCompare(a.data));
    });
  }, []);

  const excluirLancamento = React.useCallback((id: string) => {
    setLancamentos((atual) => atual.filter((item) => item.id !== id));
  }, []);

  const salvarMeta = React.useCallback((meta: MetaTela) => {
    setMetas((atual) => (atual.some((item) => item.id === meta.id) ? atual.map((item) => (item.id === meta.id ? meta : item)) : [meta, ...atual]));
  }, []);

  const excluirMeta = React.useCallback((id: string) => {
    setMetas((atual) => atual.filter((item) => item.id !== id));
  }, []);

  const criarCarteira = React.useCallback((nome: string, saldoInicial: number) => {
    setCarteiras((atual) => [...atual, { id: novoId('demo-c'), nome, saldoInicial }]);
  }, []);

  const excluirCarteira = React.useCallback((id: string) => {
    setCarteiras((atual) => atual.filter((carteira) => carteira.id !== id));
  }, []);

  const marcarEvento = React.useCallback((evento: FinancialCalendarOccurrence, acao: 'paid' | 'received') => {
    const status: FinancialEventStatus = acao === 'paid' ? 'PAID' : 'RECEIVED';
    setAlteracoes((atual) => ({ ...atual, [evento.id]: { ...(atual[evento.id] || {}), status, isOverdue: false } }));
  }, []);

  const excluirEvento = React.useCallback((evento: FinancialCalendarOccurrence) => {
    setAlteracoes((atual) => ({ ...atual, [evento.id]: null }));
  }, []);

  const salvarEvento = React.useCallback((dados: EventoDemoNovo, editando?: FinancialCalendarOccurrence | null) => {
    const status = (['PENDING', 'PAID', 'RECEIVED', 'OVERDUE', 'CANCELED'].includes(dados.status)
      ? dados.status
      : 'PENDING') as FinancialEventStatus;
    const ocorrencia = criarOcorrenciaDemo({
      id: editando?.id || novoId('demo-e'),
      titulo: dados.titulo,
      tipo: dados.tipo,
      valor: dados.valor,
      categoria: dados.categoria,
      data: dados.data,
      status,
      descricao: dados.descricao,
      manual: true,
      recorrencia: dados.recorrencia,
    });
    if (editando) {
      const { id: _id, eventId: _eventId, occurrenceKey: _chave, ...resto } = ocorrencia;
      setAlteracoes((atual) => ({ ...atual, [editando.id]: resto }));
    } else {
      setExtras((atual) => [...atual, ocorrencia]);
    }
  }, []);

  const valor = React.useMemo<EstadoDemo>(
    () => ({
      pronto,
      lancamentos,
      metas,
      carteiras,
      assinatura,
      eventosDoMes,
      salvarLancamento,
      excluirLancamento,
      salvarMeta,
      excluirMeta,
      criarCarteira,
      excluirCarteira,
      marcarEvento,
      excluirEvento,
      salvarEvento,
      fatias,
      definirFatia,
    }),
    [
      assinatura,
      carteiras,
      criarCarteira,
      definirFatia,
      eventosDoMes,
      excluirCarteira,
      excluirEvento,
      excluirLancamento,
      excluirMeta,
      fatias,
      lancamentos,
      marcarEvento,
      metas,
      pronto,
      salvarEvento,
      salvarLancamento,
      salvarMeta,
    ]
  );

  return <ContextoDemo.Provider value={valor}>{children}</ContextoDemo.Provider>;
}

/** Estado de uma tela do /demo, criado na primeira visita e mantido enquanto a aba estiver aberta. Fica null até a
    página montar (as datas de exemplo dependem do relógio do aparelho). */
export function useFatiaDemo<T>(chave: string, criar: (agora: Date) => T) {
  const { pronto, fatias, definirFatia } = useDemo();
  const criarRef = React.useRef(criar);
  criarRef.current = criar;
  const existe = Object.prototype.hasOwnProperty.call(fatias, chave);

  React.useEffect(() => {
    if (!pronto || existe) return;
    definirFatia(chave, (atual) => (atual === undefined ? criarRef.current(new Date()) : atual));
  }, [chave, definirFatia, existe, pronto]);

  const atualizar = React.useCallback(
    (funcao: (atual: T) => T) => definirFatia(chave, (atual) => (atual === undefined ? atual : funcao(atual as T))),
    [chave, definirFatia]
  );

  return [pronto && existe ? (fatias[chave] as T) : null, atualizar] as const;
}

/** Casca do /demo: a mesma do app, com a faixa de demonstração no topo e sem sair da conta. O nome, a foto e o nome
    da conta seguem o que o visitante muda em Configurações. */
function CascaDemo({ children }: { children: React.ReactNode }) {
  const { fatias } = useDemo();
  const configuracoes = fatias.configuracoes as EstadoConfiguracoesDemo | undefined;
  const usuario = configuracoes
    ? { nome: configuracoes.perfil.nome || USUARIO_DEMO.nome, email: configuracoes.perfil.email, avatarUrl: configuracoes.perfil.avatarUrl }
    : USUARIO_DEMO;
  const conta = configuracoes
    ? { id: WORKSPACE_DEMO.id, name: configuracoes.preferencias.nomeConta || WORKSPACE_DEMO.name }
    : WORKSPACE_DEMO;
  return (
    <CascaApp
      base="/demo"
      usuario={usuario}
      plano="PRO"
      workspaces={[conta]}
      workspaceAtivoId={WORKSPACE_DEMO.id}
      faixa={
        <p className="flex items-center gap-2">
          <span className="sm:hidden">Dados de exemplo</span>
          <span className="hidden sm:inline">Demonstração com dados de exemplo</span>
          <span aria-hidden="true">·</span>
          <Link href="/signup">Criar conta grátis</Link>
        </p>
      }
    >
      {children}
    </CascaApp>
  );
}

export function RaizDemo({ children }: { children: React.ReactNode }) {
  return (
    <ProvedorDemo>
      <CascaDemo>{children}</CascaDemo>
    </ProvedorDemo>
  );
}

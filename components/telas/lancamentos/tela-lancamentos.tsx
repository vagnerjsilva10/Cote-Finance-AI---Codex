'use client';

import * as React from 'react';
import { Pencil, Plus, RefreshCcw, Search, Trash2 } from 'lucide-react';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoIcone, BotaoLink } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Campo, Entrada, Selecao } from '@/components/ui/campo';
import { Cartao } from '@/components/ui/cartao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Modal } from '@/components/ui/modal';
import { Selo } from '@/components/ui/selo';
import type { LancamentoTela, TipoLancamento } from '@/components/telas/tipos';
import { chaveDia, formatarMoeda, paraData } from '@/components/telas/formatos';
import { normalizarTexto } from '@/components/telas/categorias';
import { IconeLancamento, ValorLancamento } from './valor-lancamento';
import { FormLancamento, type DadosFormLancamento, type LeituraComprovante } from './form-lancamento';

/* Lançamentos: filtros, lista agrupada por dia, novo, editar e excluir. Componente de apresentação: quem usa decide de
   onde vêm os dados e como salvar (o app chama /api/transactions; o /demo só mexe na lista local). */

export type PeriodoLancamentos = 'this_month' | 'last_month' | 'last_30_days' | 'last_90_days' | 'this_year';

export const PERIODOS_LANCAMENTOS: Array<{ valor: PeriodoLancamentos; rotulo: string }> = [
  { valor: 'this_month', rotulo: 'Este mês' },
  { valor: 'last_month', rotulo: 'Mês passado' },
  { valor: 'last_30_days', rotulo: 'Últimos 30 dias' },
  { valor: 'last_90_days', rotulo: 'Últimos 90 dias' },
  { valor: 'this_year', rotulo: 'Este ano' },
];

type FiltroTipo = 'todos' | TipoLancamento;

export type TelaLancamentosProps = {
  lancamentos: LancamentoTela[];
  carregando?: boolean;
  erro?: string | null;
  aoTentarDeNovo?: () => void;
  periodo: PeriodoLancamentos;
  aoMudarPeriodo: (periodo: PeriodoLancamentos) => void;
  carteiras: string[];
  /** Abre o formulário de novo lançamento ao entrar (link "Novo lançamento" do topo). */
  abrirNovo?: boolean;
  aoConsumirAbrirNovo?: () => void;
  /** Valores que já entram no formulário de um lançamento novo (ex.: salário que se repete, vindo do Início). */
  rascunhoNovo?: Partial<DadosFormLancamento> | null;
  /** Texto que já entra na busca (Carteiras manda o nome da carteira em "Ver lançamentos"). */
  buscaInicial?: string;
  /** Plano Free sem lançamentos sobrando no mês. */
  limiteAtingido?: boolean;
  textoLimite?: string;
  hrefAssinatura: string;
  aoSalvar: (dados: DadosFormLancamento, id?: string) => Promise<void>;
  aoExcluir: (id: string) => Promise<void>;
  aoSugerirCategoria?: (descricao: string) => Promise<string | null>;
  aoLerComprovante?: (arquivo: File) => Promise<LeituraComprovante>;
  /** Faixa extra no topo da tela (o /demo avisa que nada é salvo). */
  avisoTopo?: React.ReactNode;
};

function rotuloDoDia(chave: string) {
  const hoje = chaveDia(new Date());
  const ontem = chaveDia(new Date(Date.now() - 86400000));
  if (chave === hoje) return 'Hoje';
  if (chave === ontem) return 'Ontem';
  const data = paraData(chave);
  if (!data) return chave;
  const texto = data.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Sao_Paulo',
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function TelaLancamentos({
  lancamentos,
  carregando,
  erro,
  aoTentarDeNovo,
  periodo,
  aoMudarPeriodo,
  carteiras,
  abrirNovo,
  aoConsumirAbrirNovo,
  rascunhoNovo,
  buscaInicial,
  limiteAtingido,
  textoLimite,
  hrefAssinatura,
  aoSalvar,
  aoExcluir,
  aoSugerirCategoria,
  aoLerComprovante,
  avisoTopo,
}: TelaLancamentosProps) {
  const [filtroTipo, setFiltroTipo] = React.useState<FiltroTipo>('todos');
  const [filtroCategoria, setFiltroCategoria] = React.useState('');
  const [busca, setBusca] = React.useState(buscaInicial ?? '');
  const [formAberto, setFormAberto] = React.useState(false);
  const [editando, setEditando] = React.useState<LancamentoTela | null>(null);
  const [paraExcluir, setParaExcluir] = React.useState<LancamentoTela | null>(null);
  const [excluindo, setExcluindo] = React.useState(false);
  const [erroExclusao, setErroExclusao] = React.useState<string | null>(null);
  const [mensagem, setMensagem] = React.useState<string | null>(null);

  const [rascunhoAtual, setRascunhoAtual] = React.useState<Partial<DadosFormLancamento> | null>(null);
  const abrirNovoLancamento = React.useCallback(() => {
    setEditando(null);
    setRascunhoAtual(null);
    setFormAberto(true);
  }, []);

  React.useEffect(() => {
    if (!abrirNovo) return;
    if (!limiteAtingido) {
      setEditando(null);
      setRascunhoAtual(rascunhoNovo ?? null);
      setFormAberto(true);
    }
    aoConsumirAbrirNovo?.();
  }, [abrirNovo, aoConsumirAbrirNovo, limiteAtingido, rascunhoNovo]);

  React.useEffect(() => {
    if (buscaInicial) setBusca(buscaInicial);
  }, [buscaInicial]);

  React.useEffect(() => {
    if (!mensagem) return;
    const temporizador = window.setTimeout(() => setMensagem(null), 4000);
    return () => window.clearTimeout(temporizador);
  }, [mensagem]);

  const categorias = React.useMemo(
    () => Array.from(new Set(lancamentos.map((item) => item.categoria))).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [lancamentos]
  );

  const filtrados = React.useMemo(() => {
    const termo = normalizarTexto(busca);
    return lancamentos
      .filter((item) => filtroTipo === 'todos' || item.tipo === filtroTipo)
      .filter((item) => !filtroCategoria || item.categoria === filtroCategoria)
      .filter(
        (item) =>
          !termo ||
          normalizarTexto(item.descricao).includes(termo) ||
          normalizarTexto(item.categoria).includes(termo) ||
          normalizarTexto(item.carteira).includes(termo)
      )
      .sort((a, b) => (paraData(b.data)?.getTime() ?? 0) - (paraData(a.data)?.getTime() ?? 0));
  }, [busca, filtroCategoria, filtroTipo, lancamentos]);

  const totais = React.useMemo(() => {
    let entradas = 0;
    let saidas = 0;
    for (const item of filtrados) {
      if (item.status === 'CANCELED' || item.status === 'CANCELLED') continue;
      if (item.tipo === 'income') entradas += item.valor;
      if (item.tipo === 'expense') saidas += item.valor;
    }
    return { entradas, saidas, saldo: entradas - saidas };
  }, [filtrados]);

  const grupos = React.useMemo(() => {
    const mapa = new Map<string, LancamentoTela[]>();
    for (const item of filtrados) {
      const data = paraData(item.data);
      const chave = data ? chaveDia(data) : 'sem-data';
      mapa.set(chave, [...(mapa.get(chave) || []), item]);
    }
    return Array.from(mapa.entries());
  }, [filtrados]);

  const filtrosAtivos = filtroTipo !== 'todos' || Boolean(filtroCategoria) || Boolean(busca);

  const salvar = async (dados: DadosFormLancamento) => {
    await aoSalvar(dados, editando?.id);
    setMensagem(editando ? 'Lançamento atualizado.' : dados.recorrente ? 'Entrada recorrente criada.' : 'Lançamento salvo.');
  };

  const confirmarExclusao = async () => {
    if (!paraExcluir) return;
    setExcluindo(true);
    setErroExclusao(null);
    try {
      await aoExcluir(paraExcluir.id);
      setParaExcluir(null);
      setMensagem('Lançamento excluído.');
    } catch (falha) {
      setErroExclusao(falha instanceof Error ? falha.message : 'Não foi possível excluir agora.');
    } finally {
      setExcluindo(false);
    }
  };

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow="Entradas, saídas e transferências"
        titulo="Lançamentos"
        descricao="Tudo o que entrou e saiu, organizado por dia."
        acoes={
          limiteAtingido ? (
            <BotaoLink href={hrefAssinatura} tamanho="sm">
              Conhecer o Pro
            </BotaoLink>
          ) : (
            <Botao tamanho="sm" icone={Plus} onClick={abrirNovoLancamento}>
              Novo lançamento
            </Botao>
          )
        }
      />

      {avisoTopo}

      {limiteAtingido ? (
        <Aviso tom="atencao" titulo="Você usou todos os lançamentos do plano Free neste mês">
          {textoLimite || 'No Pro os lançamentos são ilimitados. Os que você já fez continuam aqui.'}
        </Aviso>
      ) : null}

      {mensagem ? <Aviso tom="sucesso">{mensagem}</Aviso> : null}

      <section aria-label="Totais do período" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="cj-cartao p-4 sm:p-5">
          <p className="text-[0.85rem] font-semibold text-[var(--text-muted)]">Entradas</p>
          <p className="cj-kpi-valor mt-1 text-[1.5rem] text-[var(--success)]">{formatarMoeda(totais.entradas)}</p>
        </div>
        <div className="cj-cartao p-4 sm:p-5">
          <p className="text-[0.85rem] font-semibold text-[var(--text-muted)]">Saídas</p>
          <p className="cj-kpi-valor mt-1 text-[1.5rem] text-[var(--danger)]">{formatarMoeda(totais.saidas)}</p>
        </div>
        <div className="cj-cartao p-4 sm:p-5">
          <p className="text-[0.85rem] font-semibold text-[var(--text-muted)]">Saldo do período</p>
          <p className={`cj-kpi-valor mt-1 text-[1.5rem] ${totais.saldo >= 0 ? 'text-[var(--text-primary)]' : 'text-[var(--danger)]'}`}>
            {formatarMoeda(totais.saldo)}
          </p>
        </div>
      </section>

      <Cartao espaco="nenhum">
        <form
          role="search"
          aria-label="Filtrar lançamentos"
          onSubmit={(evento) => evento.preventDefault()}
          className="grid grid-cols-1 gap-3 border-b border-[var(--border-default)] p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]"
        >
          <Campo rotulo="Buscar">
            <div className="relative">
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
              <Entrada
                type="search"
                value={busca}
                onChange={(evento) => setBusca(evento.target.value)}
                placeholder="Descrição, categoria ou carteira"
                className="pl-11"
              />
            </div>
          </Campo>
          <Campo rotulo="Período">
            <Selecao value={periodo} onChange={(evento) => aoMudarPeriodo(evento.target.value as PeriodoLancamentos)}>
              {PERIODOS_LANCAMENTOS.map((opcao) => (
                <option key={opcao.valor} value={opcao.valor}>
                  {opcao.rotulo}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo rotulo="Tipo">
            <Selecao value={filtroTipo} onChange={(evento) => setFiltroTipo(evento.target.value as FiltroTipo)}>
              <option value="todos">Todos</option>
              <option value="expense">Saídas</option>
              <option value="income">Entradas</option>
              <option value="transfer">Transferências</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Categoria">
            <Selecao value={filtroCategoria} onChange={(evento) => setFiltroCategoria(evento.target.value)}>
              <option value="">Todas</option>
              {categorias.map((categoria) => (
                <option key={categoria} value={categoria}>
                  {categoria}
                </option>
              ))}
            </Selecao>
          </Campo>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[0.92rem] text-[var(--text-secondary)] sm:px-5">
          <p role="status" aria-live="polite">
            {carregando
              ? 'Carregando lançamentos...'
              : `${filtrados.length} ${filtrados.length === 1 ? 'lançamento' : 'lançamentos'}${filtrosAtivos ? ' com esses filtros' : ''}`}
          </p>
          {filtrosAtivos ? (
            <Botao
              variante="texto"
              tamanho="sm"
              onClick={() => {
                setFiltroTipo('todos');
                setFiltroCategoria('');
                setBusca('');
              }}
            >
              Limpar filtros
            </Botao>
          ) : null}
        </div>

        {erro ? (
          <div className="px-4 pb-5 sm:px-5">
            <Aviso
              tom="erro"
              titulo="Não foi possível carregar os lançamentos"
              acao={
                aoTentarDeNovo ? (
                  <Botao variante="fantasma" tamanho="sm" icone={RefreshCcw} onClick={aoTentarDeNovo}>
                    Tentar de novo
                  </Botao>
                ) : null
              }
            >
              {erro}
            </Aviso>
          </div>
        ) : carregando && lancamentos.length === 0 ? (
          <div className="space-y-3 px-4 pb-5 sm:px-5" aria-hidden="true">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-16 animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-card-skeleton-bg)]" />
            ))}
          </div>
        ) : filtrados.length === 0 ? (
          <EstadoVazio
            icone={filtrosAtivos ? 'busca' : 'lancamento'}
            titulo={filtrosAtivos ? 'Nada encontrado com esses filtros' : 'Nenhum lançamento neste período'}
            texto={
              filtrosAtivos
                ? 'Tente outra busca ou limpe os filtros.'
                : 'Comece anotando um gasto ou um recebimento. Leva poucos segundos.'
            }
            acao={
              !filtrosAtivos && !limiteAtingido ? (
                <Botao icone={Plus} onClick={abrirNovoLancamento}>
                  Novo lançamento
                </Botao>
              ) : null
            }
          />
        ) : (
          <div className="pb-2">
            {grupos.map(([chave, itens]) => (
              <section key={chave} aria-label={rotuloDoDia(chave)}>
                <h2 className="sticky top-[calc(var(--cf-faixa)+var(--cf-topo))] z-[1] border-y border-[var(--border-default)] bg-[var(--bg-tertiary)] px-4 py-2 text-[0.85rem] font-semibold text-[var(--text-secondary)] sm:px-5">
                  {rotuloDoDia(chave)}
                </h2>
                <ul className="divide-y divide-[var(--border-default)]">
                  {itens.map((item) => {
                    const cancelado = item.status === 'CANCELED' || item.status === 'CANCELLED';
                    return (
                      <li key={item.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                        <IconeLancamento lancamento={item} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{item.descricao || item.categoria}</p>
                          <p className="truncate text-[0.88rem] text-[var(--text-secondary)]">
                            {item.categoria}
                            {item.tipo === 'transfer' && item.carteiraDestino
                              ? ` · ${item.carteira} → ${item.carteiraDestino}`
                              : item.carteira
                                ? ` · ${item.carteira}`
                                : ''}
                            {item.formaPagamento ? ` · ${item.formaPagamento}` : ''}
                          </p>
                          {item.status === 'PENDING' ? (
                            <Selo tom="amarelo" className="mt-1">
                              Pendente
                            </Selo>
                          ) : cancelado ? (
                            <Selo tom="neutro" className="mt-1">
                              Cancelado
                            </Selo>
                          ) : null}
                        </div>
                        <ValorLancamento tipo={item.tipo} valor={item.valor} className={cancelado ? 'line-through opacity-60' : undefined} />
                        <div className="flex shrink-0 items-center">
                          <BotaoIcone
                            icone={Pencil}
                            rotulo={`Editar ${item.descricao || item.categoria}`}
                            onClick={() => {
                              setEditando(item);
                              setFormAberto(true);
                            }}
                          />
                          <BotaoIcone
                            icone={Trash2}
                            rotulo={`Excluir ${item.descricao || item.categoria}`}
                            onClick={() => {
                              setErroExclusao(null);
                              setParaExcluir(item);
                            }}
                            className="hover:text-[var(--danger)]"
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Cartao>

      <FormLancamento
        aberto={formAberto}
        aoFechar={() => {
          setFormAberto(false);
          setEditando(null);
        }}
        inicial={editando}
        rascunho={editando ? undefined : rascunhoAtual || undefined}
        carteiras={carteiras}
        aoSalvar={salvar}
        aoSugerirCategoria={aoSugerirCategoria}
        aoLerComprovante={aoLerComprovante}
      />

      <Modal
        aberto={Boolean(paraExcluir)}
        aoFechar={() => setParaExcluir(null)}
        titulo="Excluir este lançamento?"
        descricao="Ele sai da lista e dos cálculos de saldo. Não dá para desfazer."
        largura="sm"
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setParaExcluir(null)} disabled={excluindo}>
              Cancelar
            </Botao>
            <Botao variante="perigo" icone={Trash2} carregando={excluindo} onClick={() => void confirmarExclusao()}>
              Excluir lançamento
            </Botao>
          </>
        }
      >
        {paraExcluir ? (
          <div className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] p-4">
            <IconeLancamento lancamento={paraExcluir} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{paraExcluir.descricao || paraExcluir.categoria}</p>
              <p className="text-[0.88rem] text-[var(--text-secondary)]">{paraExcluir.categoria}</p>
            </div>
            <ValorLancamento tipo={paraExcluir.tipo} valor={paraExcluir.valor} />
          </div>
        ) : null}
        {erroExclusao ? <Aviso tom="erro" className="mt-4">{erroExclusao}</Aviso> : null}
      </Modal>
    </div>
  );
}

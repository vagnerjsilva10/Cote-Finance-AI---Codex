'use client';

import * as React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Copy,
  CreditCard,
  HandCoins,
  History,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCcw,
  Repeat,
  RotateCcw,
  Trash2,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoIcone } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Campo, Entrada } from '@/components/ui/campo';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { KPI } from '@/components/ui/kpi';
import { Modal } from '@/components/ui/modal';
import { Segmentos } from '@/components/ui/segmentos';
import { Selo, type TomSelo } from '@/components/ui/selo';
import { EntradaValor, lerValor, textoDoValor } from '@/components/telas/campo-valor';
import { formatarData, formatarMoeda } from '@/components/telas/formatos';
import { FormDivida } from './form-divida';
import { FormContaFixa, type RascunhoContaFixa } from './form-conta-fixa';
import {
  ATALHOS_CONTA_FIXA,
  ORDEM_GRUPOS,
  ROTULO_GRUPO,
  descricaoPadraoContaFixa,
  diasEntre,
  grupoDaDivida,
  impactoEm30Dias,
  impactoMensal,
  lerDataLocal,
  paraChaveLocal,
  textoFrequencia,
  vencimentoDaDivida,
  type ContaFixaTela,
  type DadosFormContaFixa,
  type DadosFormDivida,
  type DividaTela,
  type GrupoDivida,
  type PagamentoDivida,
} from './regras';

/* Dívidas: as com valor total (empréstimo, cartão, acordo) e as contas fixas que se repetem. Componente de
   apresentação: o app grava em /api/debts e /api/recurring-debts; o /demo só mexe na memória da aba. */

export type TelaDividasProps = {
  dividas: DividaTela[];
  contasFixas: ContaFixaTela[];
  /** Pagamentos registrados nesta tela (lançamentos ligados às dívidas). */
  pagamentos: PagamentoDivida[];
  carregando?: boolean;
  erro?: string | null;
  aoTentarDeNovo?: () => void;
  /** Carteira de onde sai o pagamento registrado. */
  carteiraPagamento?: string | null;
  aoSalvarDivida: (dados: DadosFormDivida, editando: DividaTela | null) => Promise<void>;
  aoExcluirDivida: (divida: DividaTela) => Promise<void>;
  aoRegistrarPagamento: (divida: DividaTela, valor: number, data: string) => Promise<void>;
  aoQuitar: (divida: DividaTela) => Promise<void>;
  aoReabrir: (divida: DividaTela) => Promise<void>;
  aoSalvarContaFixa: (dados: DadosFormContaFixa, editando: ContaFixaTela | null) => Promise<void>;
  aoExcluirContaFixa: (conta: ContaFixaTela) => Promise<void>;
  aoAlternarContaFixa: (conta: ContaFixaTela) => Promise<void>;
  /** Faixa extra no topo (o /demo avisa que nada é salvo). */
  avisoTopo?: React.ReactNode;
  /** Aba aberta ao entrar. Sem ela, abre em Contas fixas só quando não há dívidas. */
  abaInicial?: 'dividas' | 'fixas';
  /** Abre o formulário de nova conta fixa ao entrar (link "Cadastrar contas" do Início). */
  abrirNovaFixa?: boolean;
};

type Aba = 'dividas' | 'fixas';
type FiltroDivida = 'todas' | GrupoDivida;
type FiltroFixa = 'todas' | 'ativas' | 'semana' | 'mes' | 'pausadas';
type Exclusao = { tipo: 'divida'; item: DividaTela } | { tipo: 'fixa'; item: ContaFixaTela };

function dataCurta(data: Date) {
  return formatarData(paraChaveLocal(data));
}

/** "Venceu em 09/12/2026 (há 3 dias)", "Vence hoje", "Vence em 15/12/2026 (em 3 dias)". */
function textoVencimento(data: Date, hoje: Date) {
  const dias = diasEntre(data, hoje);
  if (dias === 0) return 'Vence hoje';
  if (dias === 1) return 'Vence amanhã';
  if (dias < 0) return `Venceu em ${dataCurta(data)} (há ${Math.abs(dias)} ${Math.abs(dias) === 1 ? 'dia' : 'dias'})`;
  return dias <= 30 ? `Vence em ${dataCurta(data)} (em ${dias} dias)` : `Vence em ${dataCurta(data)}`;
}

function situacaoDaDivida(divida: DividaTela, hoje: Date): { rotulo: string; tom: TomSelo } {
  if (divida.valorRestante <= 0) return { rotulo: 'Quitada', tom: 'verde' };
  const dias = diasEntre(vencimentoDaDivida(divida, hoje), hoje);
  if (dias < 0) return { rotulo: 'Vencida', tom: 'vermelho' };
  if (dias <= 3) return { rotulo: 'Vence em breve', tom: 'amarelo' };
  return { rotulo: 'Em dia', tom: 'azul' };
}

function textoUltimoPagamento(lista: PagamentoDivida[], hoje: Date) {
  const datas = lista
    .map((pagamento) => lerDataLocal(pagamento.data))
    .filter((data): data is Date => Boolean(data))
    .sort((a, b) => b.getTime() - a.getTime());
  if (datas.length === 0) return 'Nenhum pagamento registrado aqui ainda.';
  const dias = Math.max(0, -diasEntre(datas[0], hoje));
  if (dias === 0) return 'Último pagamento hoje.';
  if (dias === 1) return 'Último pagamento ontem.';
  return `Último pagamento há ${dias} dias.`;
}

function Esqueleto() {
  return (
    <div className="space-y-3" aria-hidden="true">
      {[0, 1, 2].map((item) => (
        <div key={item} className="h-28 animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-card-skeleton-bg)]" />
      ))}
    </div>
  );
}

export function TelaDividas({
  dividas,
  contasFixas,
  pagamentos,
  carregando,
  erro,
  aoTentarDeNovo,
  carteiraPagamento,
  aoSalvarDivida,
  aoExcluirDivida,
  aoRegistrarPagamento,
  aoQuitar,
  aoReabrir,
  aoSalvarContaFixa,
  aoExcluirContaFixa,
  aoAlternarContaFixa,
  avisoTopo,
  abaInicial,
  abrirNovaFixa: abrirFixaAoEntrar,
}: TelaDividasProps) {
  const [aba, setAba] = React.useState<Aba>(abaInicial ?? 'dividas');
  const abaEscolhidaRef = React.useRef(Boolean(abaInicial));
  const [filtroDivida, setFiltroDivida] = React.useState<FiltroDivida>('todas');
  const [filtroFixa, setFiltroFixa] = React.useState<FiltroFixa>('todas');
  const [escolhaAberta, setEscolhaAberta] = React.useState(false);
  const [formDividaAberto, setFormDividaAberto] = React.useState(false);
  const [dividaEditando, setDividaEditando] = React.useState<DividaTela | null>(null);
  const [formFixaAberto, setFormFixaAberto] = React.useState(false);
  const [fixaEditando, setFixaEditando] = React.useState<ContaFixaTela | null>(null);
  const [rascunhoFixa, setRascunhoFixa] = React.useState<RascunhoContaFixa | null>(null);
  const [paraPagar, setParaPagar] = React.useState<DividaTela | null>(null);
  const [valorPagamento, setValorPagamento] = React.useState('');
  const [dataPagamento, setDataPagamento] = React.useState('');
  const [erroPagamento, setErroPagamento] = React.useState<string | null>(null);
  const [pagando, setPagando] = React.useState(false);
  const [historico, setHistorico] = React.useState<DividaTela | null>(null);
  const [paraExcluir, setParaExcluir] = React.useState<Exclusao | null>(null);
  const [excluindo, setExcluindo] = React.useState(false);
  const [erroExclusao, setErroExclusao] = React.useState<string | null>(null);
  const [pendenteId, setPendenteId] = React.useState<string | null>(null);
  const [mensagem, setMensagem] = React.useState<string | null>(null);
  const [erroAcao, setErroAcao] = React.useState<string | null>(null);

  // Abre direto nas contas fixas quando só há contas fixas (como no app antigo).
  React.useEffect(() => {
    if (carregando || abaEscolhidaRef.current) return;
    abaEscolhidaRef.current = true;
    if (dividas.length === 0 && contasFixas.length > 0) setAba('fixas');
  }, [carregando, contasFixas.length, dividas.length]);

  React.useEffect(() => {
    if (!mensagem) return;
    const temporizador = window.setTimeout(() => setMensagem(null), 4000);
    return () => window.clearTimeout(temporizador);
  }, [mensagem]);

  const hoje = React.useMemo(() => new Date(), []);

  const pagamentosPorDivida = React.useMemo(() => {
    const mapa = new Map<string, PagamentoDivida[]>();
    for (const pagamento of pagamentos) mapa.set(pagamento.dividaId, [...(mapa.get(pagamento.dividaId) || []), pagamento]);
    return mapa;
  }, [pagamentos]);

  /* ---------------------------------------------------------------------------------------- resumo dívidas */
  const resumoDividas = React.useMemo(() => {
    const abertas = dividas.filter((divida) => divida.valorRestante > 0);
    const vencidas = abertas.filter((divida) => diasEntre(vencimentoDaDivida(divida, hoje), hoje) < 0);
    const proxima = [...abertas].sort((a, b) => vencimentoDaDivida(a, hoje).getTime() - vencimentoDaDivida(b, hoje).getTime())[0] ?? null;
    const inicioMes = paraChaveLocal(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
    const fimMes = paraChaveLocal(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0));
    const pagoNoMes = pagamentos
      .filter((pagamento) => pagamento.data.slice(0, 10) >= inicioMes && pagamento.data.slice(0, 10) <= fimMes)
      .reduce((total, pagamento) => total + pagamento.valor, 0);
    return {
      abertas: abertas.length,
      restante: abertas.reduce((total, divida) => total + divida.valorRestante, 0),
      vencidas: vencidas.length,
      totalVencido: vencidas.reduce((total, divida) => total + divida.valorRestante, 0),
      proxima,
      pagoNoMes,
    };
  }, [dividas, hoje, pagamentos]);

  const grupos = React.useMemo(() => {
    const mapa: Record<GrupoDivida, DividaTela[]> = { atrasadas: [], hoje: [], semana: [], mes: [], futuras: [], quitadas: [] };
    [...dividas]
      .sort((a, b) => vencimentoDaDivida(a, hoje).getTime() - vencimentoDaDivida(b, hoje).getTime())
      .forEach((divida) => mapa[grupoDaDivida(divida, hoje)].push(divida));
    return mapa;
  }, [dividas, hoje]);

  const gruposVisiveis = (filtroDivida === 'todas' ? ORDEM_GRUPOS : [filtroDivida]).filter((grupo) => grupos[grupo].length > 0);

  /* --------------------------------------------------------------------------------------- resumo contas fixas */
  const fixasOrdenadas = React.useMemo(
    () =>
      [...contasFixas].sort(
        (a, b) => (lerDataLocal(a.proximoVencimento)?.getTime() ?? 0) - (lerDataLocal(b.proximoVencimento)?.getTime() ?? 0)
      ),
    [contasFixas]
  );

  const resumoFixas = React.useMemo(() => {
    const ativas = fixasOrdenadas.filter((conta) => conta.status === 'Ativa');
    return {
      ativas: ativas.length,
      pausadas: fixasOrdenadas.filter((conta) => conta.status === 'Pausada').length,
      porMes: ativas.reduce((total, conta) => total + impactoMensal(conta), 0),
      proxima: ativas[0] ?? null,
      em30Dias: impactoEm30Dias(ativas, hoje),
    };
  }, [fixasOrdenadas, hoje]);

  const diasAteFixa = (conta: ContaFixaTela) => {
    const data = lerDataLocal(conta.proximoVencimento);
    return data ? diasEntre(data, hoje) : Number.POSITIVE_INFINITY;
  };

  const filtrosFixa: Array<{ valor: FiltroFixa; rotulo: string; teste: (conta: ContaFixaTela) => boolean }> = [
    { valor: 'todas', rotulo: 'Todas', teste: () => true },
    { valor: 'ativas', rotulo: 'Ativas', teste: (conta) => conta.status === 'Ativa' },
    { valor: 'semana', rotulo: 'Próximos 7 dias', teste: (conta) => conta.status === 'Ativa' && diasAteFixa(conta) <= 7 },
    { valor: 'mes', rotulo: 'Próximos 30 dias', teste: (conta) => conta.status === 'Ativa' && diasAteFixa(conta) <= 30 },
    { valor: 'pausadas', rotulo: 'Pausadas', teste: (conta) => conta.status === 'Pausada' },
  ];
  const fixasFiltradas = fixasOrdenadas.filter(filtrosFixa.find((filtro) => filtro.valor === filtroFixa)?.teste ?? (() => true));

  /* ------------------------------------------------------------------------------------------------ ações */
  const abrirNovaDivida = () => {
    setEscolhaAberta(false);
    setDividaEditando(null);
    setFormDividaAberto(true);
  };

  const abrirNovaFixa = (rascunho: RascunhoContaFixa | null = null) => {
    setEscolhaAberta(false);
    setFixaEditando(null);
    setRascunhoFixa(rascunho);
    setFormFixaAberto(true);
  };

  React.useEffect(() => {
    if (!abrirFixaAoEntrar) return;
    abaEscolhidaRef.current = true;
    setAba('fixas');
    setFixaEditando(null);
    setRascunhoFixa(null);
    setFormFixaAberto(true);
  }, [abrirFixaAoEntrar]);

  const abrirPagamento = (divida: DividaTela) => {
    setParaPagar(divida);
    setValorPagamento(textoDoValor(Math.max(0, divida.valorRestante)));
    setDataPagamento(paraChaveLocal(new Date()));
    setErroPagamento(null);
  };

  const executar = async (id: string, acao: () => Promise<void>, sucesso: string) => {
    setPendenteId(id);
    setErroAcao(null);
    try {
      await acao();
      setMensagem(sucesso);
    } catch (falha) {
      setErroAcao(falha instanceof Error ? falha.message : 'Não foi possível concluir agora. Tente de novo.');
    } finally {
      setPendenteId(null);
    }
  };

  const confirmarPagamento = async (evento: React.FormEvent) => {
    evento.preventDefault();
    if (!paraPagar) return;
    const valor = lerValor(valorPagamento);
    if (valor <= 0 || valor > Math.max(0, paraPagar.valorRestante) + 0.001) {
      setErroPagamento(`Informe um valor maior que zero e até ${formatarMoeda(paraPagar.valorRestante)}.`);
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataPagamento)) {
      setErroPagamento('Escolha a data do pagamento.');
      return;
    }
    setPagando(true);
    setErroPagamento(null);
    try {
      await aoRegistrarPagamento(paraPagar, valor, dataPagamento);
      setParaPagar(null);
      setMensagem(valor >= paraPagar.valorRestante ? 'Pagamento registrado. Esta dívida está quitada.' : 'Pagamento registrado.');
    } catch (falha) {
      setErroPagamento(falha instanceof Error ? falha.message : 'Não foi possível registrar o pagamento.');
    } finally {
      setPagando(false);
    }
  };

  const confirmarExclusao = async () => {
    if (!paraExcluir) return;
    setExcluindo(true);
    setErroExclusao(null);
    try {
      if (paraExcluir.tipo === 'divida') await aoExcluirDivida(paraExcluir.item);
      else await aoExcluirContaFixa(paraExcluir.item);
      setMensagem(paraExcluir.tipo === 'divida' ? 'Dívida excluída.' : 'Conta fixa excluída.');
      setParaExcluir(null);
    } catch (falha) {
      setErroExclusao(falha instanceof Error ? falha.message : 'Não foi possível excluir agora.');
    } finally {
      setExcluindo(false);
    }
  };

  /* ---------------------------------------------------------------------------------------------- partes */
  const itemDivida = (divida: DividaTela) => {
    const situacao = situacaoDaDivida(divida, hoje);
    const vencimento = vencimentoDaDivida(divida, hoje);
    const pago = Math.max(0, divida.valorOriginal - divida.valorRestante);
    const percentual = divida.valorOriginal > 0 ? Math.min(100, Math.round((pago / divida.valorOriginal) * 100)) : 0;
    const aberta = divida.valorRestante > 0;
    const pendente = pendenteId === divida.id;
    return (
      <li key={divida.id} className="py-4">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={cn(
              'mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full',
              aberta ? 'bg-[color:var(--primary-soft)] text-[var(--primary-strong)]' : 'bg-[color:var(--success-bg)] text-[var(--success)]'
            )}
          >
            {aberta ? <CreditCard size={18} /> : <CheckCircle2 size={18} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
              <p className="font-semibold leading-snug">{divida.credor}</p>
              <p className="num whitespace-nowrap font-bold tabular-nums">
                {aberta ? (
                  <>
                    <span className="mr-1 text-[0.85rem] font-semibold text-[var(--text-muted)]">Falta</span>
                    {formatarMoeda(divida.valorRestante)}
                  </>
                ) : (
                  <span className="text-[var(--success)]">{formatarMoeda(divida.valorOriginal)}</span>
                )}
              </p>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.88rem] text-[var(--text-secondary)]">
              <Selo tom={situacao.tom}>{situacao.rotulo}</Selo>
              <span>{divida.categoria}</span>
              {aberta ? <span>{textoVencimento(vencimento, hoje)}</span> : null}
              {divida.jurosMensal > 0 ? <span>Juros de {divida.jurosMensal.toLocaleString('pt-BR')}% ao mês</span> : null}
            </div>
            <div
              className="cj-barra mt-3"
              role="progressbar"
              aria-label={`Quanto já foi pago de ${divida.credor}`}
              aria-valuenow={percentual}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${percentual}%` }} className={aberta ? undefined : 'bg-[var(--success)]'} />
            </div>
            <p className="mt-1.5 text-[0.86rem] text-[var(--text-secondary)]">
              Pagou {formatarMoeda(pago)} de {formatarMoeda(divida.valorOriginal)} ({percentual}%).{' '}
              {aberta ? textoUltimoPagamento(pagamentosPorDivida.get(divida.id) || [], hoje) : null}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1">
              {aberta ? (
                <Botao tamanho="sm" icone={HandCoins} onClick={() => abrirPagamento(divida)} disabled={pendente}>
                  Registrar pagamento
                </Botao>
              ) : null}
              {aberta ? (
                <Botao
                  variante="texto"
                  tamanho="sm"
                  icone={CheckCircle2}
                  carregando={pendente}
                  onClick={() => void executar(divida.id, () => aoQuitar(divida), 'Dívida marcada como quitada.')}
                >
                  Marcar como quitada
                </Botao>
              ) : (
                <Botao
                  variante="texto"
                  tamanho="sm"
                  icone={RotateCcw}
                  carregando={pendente}
                  onClick={() => void executar(divida.id, () => aoReabrir(divida), 'Dívida reaberta com o valor total.')}
                >
                  Reabrir
                </Botao>
              )}
              <BotaoIcone icone={History} rotulo={`Pagamentos de ${divida.credor}`} onClick={() => setHistorico(divida)} />
              <BotaoIcone
                icone={Pencil}
                rotulo={`Editar ${divida.credor}`}
                disabled={pendente}
                onClick={() => {
                  setDividaEditando(divida);
                  setFormDividaAberto(true);
                }}
              />
              <BotaoIcone
                icone={Trash2}
                rotulo={`Excluir ${divida.credor}`}
                disabled={pendente}
                className="hover:text-[var(--danger)]"
                onClick={() => {
                  setErroExclusao(null);
                  setParaExcluir({ tipo: 'divida', item: divida });
                }}
              />
            </div>
          </div>
        </div>
      </li>
    );
  };

  const itemFixa = (conta: ContaFixaTela) => {
    const proximo = lerDataLocal(conta.proximoVencimento);
    const dias = proximo ? diasEntre(proximo, hoje) : null;
    const pendente = pendenteId === conta.id;
    const ativa = conta.status === 'Ativa';
    return (
      <li key={conta.id} className="py-4">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={cn(
              'mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full',
              ativa ? 'bg-[color:var(--primary-soft)] text-[var(--primary-strong)]' : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
            )}
          >
            <Repeat size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
              <p className="font-semibold leading-snug">{conta.credor}</p>
              <p className="num whitespace-nowrap font-bold tabular-nums">{formatarMoeda(conta.valor)}</p>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.88rem] text-[var(--text-secondary)]">
              <Selo tom={ativa ? 'azul' : conta.status === 'Pausada' ? 'amarelo' : 'neutro'}>{conta.status}</Selo>
              <span>{conta.categoria}</span>
              <span>{textoFrequencia(conta)}</span>
              {ativa && proximo ? (
                <span>
                  {dias === 0
                    ? 'Próxima cobrança hoje'
                    : `Próxima em ${dataCurta(proximo)}${dias !== null && dias > 0 && dias <= 30 ? ` (em ${dias} ${dias === 1 ? 'dia' : 'dias'})` : ''}`}
                </span>
              ) : null}
              {conta.fim ? <span>Até {formatarData(conta.fim.slice(0, 10))}</span> : null}
            </div>
            {conta.frequencia !== 'MONTHLY' ? (
              <p className="mt-1.5 text-[0.86rem] text-[var(--text-secondary)]">Pesa cerca de {formatarMoeda(impactoMensal(conta))} por mês.</p>
            ) : null}
            {conta.observacoes ? <p className="mt-1.5 text-[0.9rem] leading-relaxed text-[var(--text-secondary)]">{conta.observacoes}</p> : null}
            {conta.origem === 'legacy_debt' ? (
              <p className="mt-1.5 text-[0.86rem] text-[var(--text-muted)]">Registro antigo, mantido para guardar o histórico. Dá para editar normalmente.</p>
            ) : null}
            <div className="mt-2 flex flex-wrap items-center gap-1">
              {conta.origem === 'recurring_debt' && conta.status !== 'Encerrada' ? (
                <Botao
                  variante="fantasma"
                  tamanho="sm"
                  icone={ativa ? Pause : Play}
                  carregando={pendente}
                  onClick={() =>
                    void executar(conta.id, () => aoAlternarContaFixa(conta), ativa ? 'Conta fixa pausada.' : 'Conta fixa ativada de novo.')
                  }
                >
                  {ativa ? 'Pausar' : 'Ativar'}
                </Botao>
              ) : null}
              <BotaoIcone
                icone={Pencil}
                rotulo={`Editar ${conta.credor}`}
                disabled={pendente}
                onClick={() => {
                  setFixaEditando(conta);
                  setRascunhoFixa(null);
                  setFormFixaAberto(true);
                }}
              />
              <BotaoIcone
                icone={Copy}
                rotulo={`Duplicar ${conta.credor}`}
                disabled={pendente}
                onClick={() =>
                  abrirNovaFixa({
                    credor: conta.credor,
                    valor: conta.valor,
                    categoria: conta.categoria,
                    frequencia: conta.frequencia,
                    intervalo: conta.intervalo,
                    observacoes: conta.observacoes || '',
                  })
                }
              />
              <BotaoIcone
                icone={Trash2}
                rotulo={`Excluir ${conta.credor}`}
                disabled={pendente}
                className="hover:text-[var(--danger)]"
                onClick={() => {
                  setErroExclusao(null);
                  setParaExcluir({ tipo: 'fixa', item: conta });
                }}
              />
            </div>
          </div>
        </div>
      </li>
    );
  };

  const historicoLista = historico
    ? [...(pagamentosPorDivida.get(historico.id) || [])].sort((a, b) => b.data.localeCompare(a.data))
    : [];

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow="Empréstimos, cartões e contas fixas"
        titulo="Dívidas"
        descricao="Quanto falta pagar, o que vence primeiro e quanto as contas fixas pesam no mês."
        acoes={
          <Botao tamanho="sm" icone={Plus} onClick={() => setEscolhaAberta(true)}>
            Nova dívida
          </Botao>
        }
      />

      {avisoTopo}
      {mensagem ? <Aviso tom="sucesso">{mensagem}</Aviso> : null}
      {erroAcao ? <Aviso tom="erro">{erroAcao}</Aviso> : null}
      {erro ? (
        <Aviso
          tom="erro"
          titulo="Não foi possível carregar suas dívidas"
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
      ) : null}

      <Segmentos<Aba>
        rotulo="O que mostrar"
        valor={aba}
        aoMudar={setAba}
        opcoes={[
          { valor: 'dividas', rotulo: 'Dívidas', contagem: carregando ? undefined : dividas.length },
          { valor: 'fixas', rotulo: 'Contas fixas', contagem: carregando ? undefined : contasFixas.length },
        ]}
      />

      {aba === 'dividas' ? (
        <>
          <section aria-label="Resumo das dívidas" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KPI
              rotulo="Falta pagar"
              valor={formatarMoeda(resumoDividas.restante)}
              icone={Wallet}
              nota={`${resumoDividas.abertas} ${resumoDividas.abertas === 1 ? 'dívida em aberto' : 'dívidas em aberto'}`}
            />
            <KPI
              rotulo="Vencido"
              valor={formatarMoeda(resumoDividas.totalVencido)}
              tom={resumoDividas.vencidas > 0 ? 'negativo' : 'neutro'}
              icone={AlertTriangle}
              nota={resumoDividas.vencidas > 0 ? `${resumoDividas.vencidas} com vencimento passado` : 'Nada atrasado'}
            />
            <KPI
              rotulo="Próximo vencimento"
              valor={resumoDividas.proxima ? dataCurta(vencimentoDaDivida(resumoDividas.proxima, hoje)) : 'Nenhum'}
              tom="azul"
              icone={CalendarClock}
              nota={
                resumoDividas.proxima
                  ? `${resumoDividas.proxima.credor}, falta ${formatarMoeda(resumoDividas.proxima.valorRestante)}`
                  : 'Sem dívida em aberto'
              }
            />
            <KPI
              rotulo="Pago neste mês"
              valor={formatarMoeda(resumoDividas.pagoNoMes)}
              tom="positivo"
              icone={HandCoins}
              nota="Pagamentos registrados nesta tela"
            />
          </section>

          <Cartao como="section" aria-labelledby="titulo-lista-dividas">
            <CartaoCabecalho
              id="titulo-lista-dividas"
              titulo="Suas dívidas"
              descricao="Atrasadas primeiro, depois pela data de vencimento."
            />
            {carregando && dividas.length === 0 ? (
              <div className="mt-4">
                <Esqueleto />
              </div>
            ) : dividas.length === 0 ? (
              <EstadoVazio
                compacto
                icone="divida"
                titulo="Nenhuma dívida cadastrada"
                texto="Cadastre um empréstimo, cartão ou acordo para ver quanto falta e o que vence primeiro."
                acao={
                  <Botao icone={Plus} onClick={abrirNovaDivida}>
                    Cadastrar dívida
                  </Botao>
                }
              />
            ) : (
              <>
                <Segmentos<FiltroDivida>
                  className="mt-4"
                  rotulo="Filtrar dívidas por prazo"
                  valor={filtroDivida}
                  aoMudar={setFiltroDivida}
                  opcoes={[
                    { valor: 'todas', rotulo: 'Todas', contagem: dividas.length },
                    ...ORDEM_GRUPOS.filter((grupo) => grupos[grupo].length > 0 || grupo === filtroDivida).map((grupo) => ({
                      valor: grupo,
                      rotulo: ROTULO_GRUPO[grupo],
                      contagem: grupos[grupo].length,
                    })),
                  ]}
                />
                {gruposVisiveis.length === 0 ? (
                  <p className="mt-4 text-[0.95rem] text-[var(--text-secondary)]">Nenhuma dívida neste filtro.</p>
                ) : (
                  gruposVisiveis.map((grupo) => (
                    <section key={grupo} aria-label={ROTULO_GRUPO[grupo]} className="mt-4">
                      <h3 className="border-b border-[var(--border-default)] pb-2 text-[0.85rem] font-semibold text-[var(--text-secondary)]">
                        {ROTULO_GRUPO[grupo]}
                      </h3>
                      <ul className="divide-y divide-[var(--border-default)]">{grupos[grupo].map(itemDivida)}</ul>
                    </section>
                  ))
                )}
              </>
            )}
          </Cartao>
        </>
      ) : (
        <>
          <section aria-label="Resumo das contas fixas" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KPI
              rotulo="Por mês"
              valor={formatarMoeda(resumoFixas.porMes)}
              icone={Repeat}
              nota={`${resumoFixas.ativas} ${resumoFixas.ativas === 1 ? 'conta ativa' : 'contas ativas'}`}
            />
            <KPI
              rotulo="Próxima cobrança"
              valor={resumoFixas.proxima && lerDataLocal(resumoFixas.proxima.proximoVencimento) ? dataCurta(lerDataLocal(resumoFixas.proxima.proximoVencimento)!) : 'Nenhuma'}
              tom="azul"
              icone={CalendarClock}
              nota={resumoFixas.proxima ? `${resumoFixas.proxima.credor}, ${formatarMoeda(resumoFixas.proxima.valor)}` : 'Sem conta ativa'}
            />
            <KPI
              rotulo="Próximos 30 dias"
              valor={formatarMoeda(resumoFixas.em30Dias)}
              tom="negativo"
              icone={CalendarClock}
              nota="Cobranças previstas"
            />
            <KPI
              rotulo="Pausadas"
              valor={String(resumoFixas.pausadas)}
              icone={Pause}
              nota={resumoFixas.pausadas > 0 ? 'Não entram no mês enquanto pausadas' : 'Nenhuma pausada'}
            />
          </section>

          <Cartao como="section" aria-labelledby="titulo-lista-fixas">
            <CartaoCabecalho
              id="titulo-lista-fixas"
              titulo="Contas fixas"
              descricao="Elas entram sozinhas em Contas e calendário a cada cobrança."
            />
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-[0.88rem] font-semibold text-[var(--text-secondary)]">Adicionar rápido:</span>
              {ATALHOS_CONTA_FIXA.map((atalho) => (
                <Botao
                  key={atalho.categoria}
                  variante="fantasma"
                  tamanho="sm"
                  icone={Plus}
                  onClick={() => abrirNovaFixa({ categoria: atalho.categoria, credor: descricaoPadraoContaFixa(atalho.categoria) })}
                >
                  {atalho.categoria}
                </Botao>
              ))}
              <Botao variante="texto" tamanho="sm" icone={Plus} onClick={() => abrirNovaFixa({ categoria: 'Outros', credor: '' })}>
                Outra
              </Botao>
            </div>
            {carregando && contasFixas.length === 0 ? (
              <div className="mt-4">
                <Esqueleto />
              </div>
            ) : contasFixas.length === 0 ? (
              <EstadoVazio
                compacto
                icone="calendario"
                titulo="Nenhuma conta fixa cadastrada"
                texto="Cadastre aluguel, luz ou internet para saber quanto já está comprometido todo mês."
                acao={
                  <Botao icone={Plus} onClick={() => abrirNovaFixa()}>
                    Cadastrar conta fixa
                  </Botao>
                }
              />
            ) : (
              <>
                <Segmentos<FiltroFixa>
                  className="mt-4"
                  rotulo="Filtrar contas fixas"
                  valor={filtroFixa}
                  aoMudar={setFiltroFixa}
                  opcoes={filtrosFixa.map((filtro) => ({
                    valor: filtro.valor,
                    rotulo: filtro.rotulo,
                    contagem: fixasOrdenadas.filter(filtro.teste).length,
                  }))}
                />
                {fixasFiltradas.length === 0 ? (
                  <p className="mt-4 text-[0.95rem] text-[var(--text-secondary)]">Nenhuma conta fixa neste filtro.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-[var(--border-default)]">{fixasFiltradas.map(itemFixa)}</ul>
                )}
              </>
            )}
          </Cartao>
        </>
      )}

      {/* Escolha do tipo */}
      <Modal
        aberto={escolhaAberta}
        aoFechar={() => setEscolhaAberta(false)}
        titulo="O que você quer cadastrar?"
        descricao="Escolha o tipo para a conta ficar no lugar certo."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={abrirNovaDivida}
            className="flex flex-col items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border-strong)] p-5 text-left transition hover:border-[var(--primary)] hover:bg-[var(--bg-hover)]"
          >
            <span className="flex size-11 items-center justify-center rounded-full bg-[color:var(--primary-soft)] text-[var(--primary-strong)]" aria-hidden="true">
              <CreditCard size={20} />
            </span>
            <span className="text-[1.02rem] font-bold">Dívida com valor total</span>
            <span className="text-[0.92rem] leading-relaxed text-[var(--text-secondary)]">
              Empréstimo, cartão, financiamento ou acordo. Termina quando você quitar.
            </span>
          </button>
          <button
            type="button"
            onClick={() => abrirNovaFixa()}
            className="flex flex-col items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border-strong)] p-5 text-left transition hover:border-[var(--primary)] hover:bg-[var(--bg-hover)]"
          >
            <span className="flex size-11 items-center justify-center rounded-full bg-[color:var(--primary-soft)] text-[var(--primary-strong)]" aria-hidden="true">
              <Repeat size={20} />
            </span>
            <span className="text-[1.02rem] font-bold">Conta que se repete</span>
            <span className="text-[0.92rem] leading-relaxed text-[var(--text-secondary)]">
              Água, luz, internet, aluguel ou assinatura. Volta todo mês ou na frequência que você escolher.
            </span>
          </button>
        </div>
      </Modal>

      <FormDivida
        aberto={formDividaAberto}
        aoFechar={() => {
          setFormDividaAberto(false);
          setDividaEditando(null);
        }}
        inicial={dividaEditando}
        aoSalvar={async (dados) => {
          await aoSalvarDivida(dados, dividaEditando);
          setMensagem(dividaEditando ? 'Dívida atualizada.' : 'Dívida cadastrada.');
        }}
      />

      <FormContaFixa
        aberto={formFixaAberto}
        aoFechar={() => {
          setFormFixaAberto(false);
          setFixaEditando(null);
          setRascunhoFixa(null);
        }}
        inicial={fixaEditando}
        rascunho={rascunhoFixa}
        aoSalvar={async (dados) => {
          await aoSalvarContaFixa(dados, fixaEditando);
          setMensagem(fixaEditando ? 'Conta fixa atualizada.' : 'Conta fixa cadastrada.');
        }}
      />

      {/* Registrar pagamento */}
      <Modal
        aberto={Boolean(paraPagar)}
        aoFechar={() => (pagando ? undefined : setParaPagar(null))}
        titulo={paraPagar ? `Registrar pagamento de ${paraPagar.credor}` : 'Registrar pagamento'}
        descricao={
          paraPagar
            ? `Falta ${formatarMoeda(paraPagar.valorRestante)}. O pagamento entra como saída em Lançamentos${carteiraPagamento ? `, na carteira ${carteiraPagamento}` : ''}.`
            : undefined
        }
        largura="sm"
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setParaPagar(null)} disabled={pagando}>
              Cancelar
            </Botao>
            <Botao type="submit" form="form-pagamento-divida" carregando={pagando}>
              Registrar pagamento
            </Botao>
          </>
        }
      >
        <form id="form-pagamento-divida" onSubmit={confirmarPagamento} className="space-y-5" noValidate>
          <Campo rotulo="Valor pago">
            <EntradaValor valor={valorPagamento} aoMudar={setValorPagamento} destaque data-autofoco />
          </Campo>
          <Campo rotulo="Data do pagamento">
            <Entrada type="date" value={dataPagamento} onChange={(evento) => setDataPagamento(evento.target.value)} />
          </Campo>
          {erroPagamento ? <Aviso tom="erro">{erroPagamento}</Aviso> : null}
        </form>
      </Modal>

      {/* Histórico de pagamentos */}
      <Modal
        aberto={Boolean(historico)}
        aoFechar={() => setHistorico(null)}
        titulo={historico ? historico.credor : 'Pagamentos'}
        descricao={historico ? `${historico.categoria}${historico.jurosMensal > 0 ? `, juros de ${historico.jurosMensal.toLocaleString('pt-BR')}% ao mês` : ''}` : undefined}
        rodape={
          <Botao variante="fantasma" onClick={() => setHistorico(null)}>
            Fechar
          </Botao>
        }
      >
        {historico ? (
          <div className="space-y-5">
            <dl className="grid grid-cols-3 gap-3 text-center">
              {[
                { rotulo: 'Valor total', valor: historico.valorOriginal },
                { rotulo: 'Pago', valor: Math.max(0, historico.valorOriginal - historico.valorRestante) },
                { rotulo: 'Falta', valor: historico.valorRestante },
              ].map((item) => (
                <div key={item.rotulo} className="rounded-[var(--radius-md)] border border-[var(--border-default)] p-3">
                  <dt className="text-[0.82rem] font-semibold text-[var(--text-muted)]">{item.rotulo}</dt>
                  <dd className="mt-1 font-bold tabular-nums">{formatarMoeda(item.valor)}</dd>
                </div>
              ))}
            </dl>
            <div>
              <h3 className="text-[0.95rem] font-bold">Pagamentos registrados</h3>
              {historicoLista.length === 0 ? (
                <p className="mt-2 text-[0.95rem] text-[var(--text-secondary)]">
                  Nenhum pagamento registrado nesta tela. Use "Registrar pagamento" quando pagar uma parcela.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-[var(--border-default)]">
                  {historicoLista.map((pagamento) => (
                    <li key={pagamento.id} className="flex items-center justify-between gap-3 py-3">
                      <span className="text-[0.95rem]">{formatarData(pagamento.data.slice(0, 10), 'longa')}</span>
                      <span className="num font-bold tabular-nums">{formatarMoeda(pagamento.valor)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Confirmar exclusão */}
      <Modal
        aberto={Boolean(paraExcluir)}
        aoFechar={() => (excluindo ? undefined : setParaExcluir(null))}
        titulo={paraExcluir?.tipo === 'fixa' ? 'Excluir esta conta fixa?' : 'Excluir esta dívida?'}
        descricao={
          paraExcluir?.tipo === 'fixa'
            ? 'Ela para de aparecer no calendário. Os lançamentos que já existem continuam.'
            : 'Ela sai da lista e dos totais. Os pagamentos já lançados continuam em Lançamentos.'
        }
        largura="sm"
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setParaExcluir(null)} disabled={excluindo}>
              Cancelar
            </Botao>
            <Botao variante="perigo" icone={Trash2} carregando={excluindo} onClick={() => void confirmarExclusao()}>
              Excluir
            </Botao>
          </>
        }
      >
        {paraExcluir ? (
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] p-4">
            <p className="min-w-0 truncate font-semibold">{paraExcluir.item.credor}</p>
            <p className="num shrink-0 font-bold tabular-nums">
              {formatarMoeda(paraExcluir.tipo === 'fixa' ? paraExcluir.item.valor : paraExcluir.item.valorRestante)}
            </p>
          </div>
        ) : null}
        {erroExclusao ? (
          <Aviso tom="erro" className="mt-4">
            {erroExclusao}
          </Aviso>
        ) : null}
      </Modal>
    </div>
  );
}

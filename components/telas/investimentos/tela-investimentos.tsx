'use client';

import * as React from 'react';
import { Coins, Pencil, PiggyBank, Plus, RefreshCcw, Trash2, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoIcone, BotaoLink } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { KPI } from '@/components/ui/kpi';
import { Modal } from '@/components/ui/modal';
import { Segmentos } from '@/components/ui/segmentos';
import { Selo } from '@/components/ui/selo';
import { formatarMoeda, formatarPercentual } from '@/components/telas/formatos';
import { GraficoCategorias } from '@/components/telas/inicio/grafico-categorias';
import { FormInvestimento, type CarteiraOpcao } from './form-investimento';
import {
  lucroDoInvestimento,
  rendimentoPercentual,
  resumirInvestimentos,
  somarPorTipo,
  type DadosFormInvestimento,
  type InvestimentoTela,
} from './regras';

/* Investimentos: quanto foi aplicado, quanto vale hoje e quanto rendeu. Componente de apresentação: o app grava em
   /api/investments e o /demo só mexe na memória da aba. */

export type TelaInvestimentosProps = {
  investimentos: InvestimentoTela[];
  carteiras: CarteiraOpcao[];
  carregando?: boolean;
  erro?: string | null;
  aoTentarDeNovo?: () => void;
  hrefCarteiras: string;
  aoSalvar: (dados: DadosFormInvestimento, editando: InvestimentoTela | null) => Promise<void>;
  aoExcluir: (investimento: InvestimentoTela) => Promise<void>;
  avisoTopo?: React.ReactNode;
};

const TODOS = '__todos__';

function textoRendimento(valor: number) {
  return valor === 0 ? formatarMoeda(0) : formatarMoeda(valor, { sinal: true });
}

function corDoValor(valor: number) {
  if (valor > 0) return 'text-[var(--success)]';
  if (valor < 0) return 'text-[var(--danger)]';
  return 'text-[var(--text-secondary)]';
}

function LinhaInvestimento({
  investimento,
  aoEditar,
  aoExcluir,
}: {
  investimento: InvestimentoTela;
  aoEditar: () => void;
  aoExcluir: () => void;
}) {
  const lucro = lucroDoInvestimento(investimento);
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--primary-soft)] text-[var(--primary-strong)]"
        >
          <Coins size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-bold leading-snug">{investimento.nome}</h3>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.88rem] text-[var(--text-secondary)]">
                <Selo tom="neutro">{investimento.tipo}</Selo>
                <span className="inline-flex items-center gap-1">
                  <Wallet size={14} aria-hidden="true" />
                  {investimento.carteira}
                </span>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <p className="num font-bold tabular-nums">{formatarMoeda(investimento.atual)}</p>
              <p className={cn('num text-[0.88rem] tabular-nums', corDoValor(lucro))}>
                {textoRendimento(lucro)} ({formatarPercentual(rendimentoPercentual(investimento), { sinal: true })})
              </p>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[0.88rem] text-[var(--text-secondary)]">
              Aplicado {formatarMoeda(investimento.investido)}
              {investimento.rendimentoAnual > 0 ? ` · Espera render ${formatarPercentual(investimento.rendimentoAnual)} ao ano` : ''}
            </p>
            <div className="-mr-2 flex shrink-0">
              <BotaoIcone icone={Pencil} rotulo={`Editar ${investimento.nome}`} onClick={aoEditar} />
              <BotaoIcone
                icone={Trash2}
                rotulo={`Excluir ${investimento.nome}`}
                onClick={aoExcluir}
                className="hover:text-[var(--danger)]"
              />
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

export function TelaInvestimentos({
  investimentos,
  carteiras,
  carregando,
  erro,
  aoTentarDeNovo,
  hrefCarteiras,
  aoSalvar,
  aoExcluir,
  avisoTopo,
}: TelaInvestimentosProps) {
  const [formAberto, setFormAberto] = React.useState(false);
  const [editando, setEditando] = React.useState<InvestimentoTela | null>(null);
  const [paraExcluir, setParaExcluir] = React.useState<InvestimentoTela | null>(null);
  const [excluindo, setExcluindo] = React.useState(false);
  const [erroExclusao, setErroExclusao] = React.useState<string | null>(null);
  const [filtro, setFiltro] = React.useState(TODOS);
  const [mensagem, setMensagem] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!mensagem) return;
    const temporizador = window.setTimeout(() => setMensagem(null), 4000);
    return () => window.clearTimeout(temporizador);
  }, [mensagem]);

  const resumo = React.useMemo(() => resumirInvestimentos(investimentos), [investimentos]);
  const porTipo = React.useMemo(() => somarPorTipo(investimentos), [investimentos]);
  const tipos = React.useMemo(
    () =>
      Array.from(new Set(investimentos.map((item) => item.tipo))).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [investimentos]
  );
  const filtroValido = filtro === TODOS || tipos.includes(filtro) ? filtro : TODOS;
  const lista = React.useMemo(
    () =>
      investimentos
        .filter((item) => filtroValido === TODOS || item.tipo === filtroValido)
        .sort((a, b) => b.atual - a.atual || a.nome.localeCompare(b.nome, 'pt-BR')),
    [filtroValido, investimentos]
  );
  const semCarteira = carteiras.length === 0;

  const abrirNovo = () => {
    setEditando(null);
    setFormAberto(true);
  };

  const confirmarExclusao = async () => {
    if (!paraExcluir) return;
    setExcluindo(true);
    setErroExclusao(null);
    try {
      await aoExcluir(paraExcluir);
      setParaExcluir(null);
      setMensagem('Investimento excluído.');
    } catch (falha) {
      setErroExclusao(falha instanceof Error ? falha.message : 'Não foi possível excluir agora.');
    } finally {
      setExcluindo(false);
    }
  };

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow="Renda fixa, ações, fundos e outros"
        titulo="Investimentos"
        descricao="Quanto você aplicou, quanto vale hoje e quanto rendeu."
        acoes={
          <Botao tamanho="sm" icone={Plus} onClick={abrirNovo} disabled={semCarteira && !carregando}>
            Novo investimento
          </Botao>
        }
      />

      {avisoTopo}
      {mensagem ? <Aviso tom="sucesso">{mensagem}</Aviso> : null}
      {erro ? (
        <Aviso
          tom="erro"
          titulo="Não foi possível carregar seus investimentos"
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
      {semCarteira && !carregando ? (
        <Aviso
          tom="atencao"
          titulo="Crie uma carteira primeiro"
          acao={
            <BotaoLink variante="fantasma" tamanho="sm" href={hrefCarteiras}>
              Ir para Carteiras
            </BotaoLink>
          }
        >
          Todo investimento fica ligado a uma carteira, como a conta onde o dinheiro está aplicado.
        </Aviso>
      ) : null}

      <section aria-label="Resumo dos investimentos" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPI rotulo="Total aplicado" valor={formatarMoeda(resumo.investido)} icone={PiggyBank} nota="Soma do que você colocou" />
        <KPI rotulo="Valor de hoje" valor={formatarMoeda(resumo.atual)} tom="azul" icone={Coins} nota="Soma dos valores atuais" />
        <KPI
          rotulo="Rendimento"
          valor={textoRendimento(resumo.rendimento)}
          tom={resumo.rendimento < 0 ? 'negativo' : resumo.rendimento > 0 ? 'positivo' : 'neutro'}
          icone={resumo.rendimento < 0 ? TrendingDown : TrendingUp}
          nota="Valor de hoje menos o aplicado"
        />
        <KPI
          rotulo="Rentabilidade"
          valor={formatarPercentual(resumo.percentual, { sinal: true })}
          tom={resumo.percentual < 0 ? 'negativo' : resumo.percentual > 0 ? 'positivo' : 'neutro'}
          icone={TrendingUp}
          nota="Sobre o total aplicado"
        />
      </section>

      {carregando && investimentos.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" aria-hidden="true">
          {[0, 1].map((item) => (
            <div key={item} className="h-64 animate-pulse rounded-[var(--radius-lg)] bg-[var(--surface-card-skeleton-bg)]" />
          ))}
        </div>
      ) : investimentos.length === 0 ? (
        <Cartao espaco="lg">
          <EstadoVazio
            icone="investimento"
            titulo="Nenhum investimento ainda"
            texto="Registre quanto aplicou e quanto vale hoje para ver o rendimento de cada investimento."
            acao={
              semCarteira ? (
                <BotaoLink href={hrefCarteiras} icone={Wallet}>
                  Criar uma carteira
                </BotaoLink>
              ) : (
                <Botao icone={Plus} onClick={abrirNovo}>
                  Registrar investimento
                </Botao>
              )
            }
          />
        </Cartao>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Cartao como="section" aria-labelledby="titulo-lista-investimentos">
            <CartaoCabecalho
              id="titulo-lista-investimentos"
              titulo="Seus investimentos"
              descricao="Do maior para o menor valor de hoje."
            />
            {tipos.length > 1 ? (
              <Segmentos
                className="mt-4"
                rotulo="Filtrar por tipo"
                valor={filtroValido}
                aoMudar={setFiltro}
                opcoes={[
                  { valor: TODOS, rotulo: 'Todos', contagem: investimentos.length },
                  ...tipos.map((tipo) => ({
                    valor: tipo,
                    rotulo: tipo,
                    contagem: investimentos.filter((item) => item.tipo === tipo).length,
                  })),
                ]}
              />
            ) : null}
            <ul className="mt-5 divide-y divide-[var(--border-default)]">
              {lista.map((investimento) => (
                <LinhaInvestimento
                  key={investimento.id}
                  investimento={investimento}
                  aoEditar={() => {
                    setEditando(investimento);
                    setFormAberto(true);
                  }}
                  aoExcluir={() => {
                    setErroExclusao(null);
                    setParaExcluir(investimento);
                  }}
                />
              ))}
            </ul>
          </Cartao>

          <Cartao como="section" aria-labelledby="titulo-por-tipo">
            <CartaoCabecalho id="titulo-por-tipo" titulo="Por tipo" descricao="Quanto do valor de hoje está em cada tipo." />
            <div className="mt-5">
              <GraficoCategorias categorias={porTipo} />
            </div>
          </Cartao>
        </div>
      )}

      <FormInvestimento
        aberto={formAberto}
        aoFechar={() => {
          setFormAberto(false);
          setEditando(null);
        }}
        inicial={editando}
        carteiras={carteiras}
        aoSalvar={async (dados) => {
          await aoSalvar(dados, editando);
          setMensagem(editando ? 'Investimento atualizado.' : 'Investimento registrado.');
        }}
      />

      <Modal
        aberto={Boolean(paraExcluir)}
        aoFechar={() => (excluindo ? undefined : setParaExcluir(null))}
        titulo="Excluir este investimento?"
        descricao="Ele sai da lista e do patrimônio em Carteiras. Nenhum lançamento é mexido."
        largura="sm"
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setParaExcluir(null)} disabled={excluindo}>
              Cancelar
            </Botao>
            <Botao variante="perigo" icone={Trash2} carregando={excluindo} onClick={() => void confirmarExclusao()}>
              Excluir investimento
            </Botao>
          </>
        }
      >
        {paraExcluir ? (
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] p-4">
            <p className="min-w-0 truncate font-semibold">{paraExcluir.nome}</p>
            <p className="num shrink-0 text-[0.92rem] text-[var(--text-secondary)]">{formatarMoeda(paraExcluir.atual)}</p>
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

'use client';

import * as React from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileText,
  RefreshCcw,
  Scale,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { KPI } from '@/components/ui/kpi';
import { Segmentos } from '@/components/ui/segmentos';
import { Selo } from '@/components/ui/selo';
import type { ReportsOverviewAlert, ReportsOverviewPayload } from '@/domain/reports/report-overview';
import { formatarMoeda, formatarPercentual } from '@/components/telas/formatos';
import { GraficoCategorias } from '@/components/telas/inicio/grafico-categorias';
import { PERIODOS_LANCAMENTOS, type PeriodoLancamentos } from '@/components/telas/lancamentos/tela-lancamentos';
import { GraficoEconomia, GraficoEntradasSaidas } from './graficos';

/* Relatórios: entradas, saídas e categorias do período, com gráficos (Pro), previsão de saldo e análise das saídas
   (Premium), análise da IA e download em CSV e PDF. Componente de apresentação: os números vêm de
   /api/reports/overview no app e de contas locais no /demo. */

export type NivelRelatorio = 'basico' | 'completo';

export type TelaRelatoriosProps = {
  resumo: ReportsOverviewPayload | null;
  carregando?: boolean;
  erro?: string | null;
  aoTentarDeNovo?: () => void;
  periodo: PeriodoLancamentos;
  aoMudarPeriodo: (periodo: PeriodoLancamentos) => void;
  /** Free = básico; Pro e Premium = completo. */
  nivel: NivelRelatorio;
  /** Previsão de saldo, alertas e análise das saídas (plano Premium). */
  premium: boolean;
  hrefAssinatura: string;
  hrefMetas: string;
  aoBaixarCsv: () => Promise<void>;
  aoBaixarPdf: () => Promise<void>;
  /** Pede a análise da IA e devolve o texto. */
  aoGerarAnalise: () => Promise<string>;
  /** Nota embaixo da análise (o /demo explica que o texto é montado sem IA). */
  notaAnalise?: string;
  avisoTopo?: React.ReactNode;
};

const ROTULO_PERIODO = Object.fromEntries(PERIODOS_LANCAMENTOS.map((opcao) => [opcao.valor, opcao.rotulo])) as Record<
  PeriodoLancamentos,
  string
>;

export function rotuloDoPeriodo(periodo: PeriodoLancamentos) {
  return ROTULO_PERIODO[periodo];
}

/** Os alertas chegam prontos da API; reescrevemos o texto dos que dá para montar com os números do próprio resumo. */
function textoDoAlerta(alerta: ReportsOverviewAlert, resumo: ReportsOverviewPayload) {
  if (alerta.id === 'premium-balance-risk' && resumo.balanceForecast.projectedNegativeInDays !== null) {
    return {
      titulo: 'Risco de saldo negativo',
      mensagem: `No ritmo atual, seu saldo pode ficar negativo em cerca de ${resumo.balanceForecast.projectedNegativeInDays} dias.`,
    };
  }
  if (alerta.id === 'premium-expense-spike' && resumo.expenseDeepDive.monthOverMonthVariation !== null) {
    return {
      titulo: 'Saídas acima do período anterior',
      mensagem: `As saídas subiram ${formatarPercentual(resumo.expenseDeepDive.monthOverMonthVariation)} em relação ao período anterior.`,
    };
  }
  if (alerta.id.startsWith('premium-goal-risk-')) return { titulo: 'Meta perto do prazo', mensagem: alerta.message };
  if (alerta.id === 'premium-smart-alerts-ok') {
    return { titulo: 'Nada preocupante agora', mensagem: 'Nenhum sinal de aperto foi encontrado. Seu caixa está dentro do esperado.' };
  }
  return { titulo: alerta.title, mensagem: alerta.message };
}

const TOM_ALERTA = { error: 'erro', warning: 'atencao', success: 'sucesso', info: 'info' } as const;

function Esqueleto({ altura = 'h-64' }: { altura?: string }) {
  return <div className={cn('animate-pulse rounded-[var(--radius-lg)] bg-[var(--surface-card-skeleton-bg)]', altura)} aria-hidden="true" />;
}

function Previsao({ resumo }: { resumo: ReportsOverviewPayload }) {
  const { balanceForecast } = resumo;
  const tendencia =
    balanceForecast.trend === 'positive'
      ? 'O saldo tende a subir.'
      : balanceForecast.trend === 'negative'
        ? 'O saldo tende a cair. Vale revisar as saídas das próximas semanas.'
        : 'O saldo tende a ficar estável.';
  return (
    <Cartao como="section" aria-labelledby="titulo-previsao">
      <CartaoCabecalho
        id="titulo-previsao"
        titulo="Previsão de saldo"
        descricao="Saldo de hoje mais as contas a pagar e a receber já lançadas."
      />
      <ul className="mt-5 grid gap-3 sm:grid-cols-3">
        {balanceForecast.projections.map((item) => (
          <li key={item.days} className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-tertiary)] p-4">
            <p className="text-[0.86rem] font-semibold text-[var(--text-muted)]">Em {item.days} dias</p>
            <p className={cn('num mt-1 text-[1.3rem] font-bold tabular-nums', item.projectedBalance < 0 && 'text-[var(--danger)]')}>
              {formatarMoeda(item.projectedBalance)}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[0.95rem] text-[var(--text-secondary)]">
        {tendencia} Variação média de {formatarMoeda(balanceForecast.dailyNetFlow, { sinal: true })} por dia.
      </p>
    </Cartao>
  );
}

function AnaliseSaidas({ resumo }: { resumo: ReportsOverviewPayload }) {
  const analise = resumo.expenseDeepDive;
  const variacao = analise.monthOverMonthVariation;
  const blocos = [
    {
      rotulo: 'Saídas no período',
      valor: formatarMoeda(analise.currentMonthTotal),
      nota: analise.previousMonthTotal > 0 ? `Antes: ${formatarMoeda(analise.previousMonthTotal)}` : 'Sem saídas no período anterior',
    },
    {
      rotulo: 'Variação',
      valor: variacao === null ? 'Sem comparação' : formatarPercentual(variacao, { sinal: true }),
      nota: 'Em relação ao período anterior',
    },
    {
      rotulo: 'Categoria que mais pesou',
      valor: analise.topCurrentCategory?.name ?? 'Sem dados',
      nota: analise.topCurrentCategory ? formatarMoeda(analise.topCurrentCategory.value) : 'Registre saídas para ver',
    },
    {
      rotulo: 'Maior saída',
      valor: analise.largestExpense?.description ?? 'Sem dados',
      nota: analise.largestExpense ? `${formatarMoeda(analise.largestExpense.amount)} em ${analise.largestExpense.category}` : 'Registre saídas para ver',
    },
  ];
  return (
    <Cartao como="section" aria-labelledby="titulo-analise-saidas">
      <CartaoCabecalho id="titulo-analise-saidas" titulo="Saídas em detalhe" descricao="O que mudou nas saídas em relação ao período anterior." />
      <dl className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {blocos.map((bloco) => (
          <div key={bloco.rotulo} className="rounded-[var(--radius-md)] border border-[var(--border-default)] p-4">
            <dt className="text-[0.86rem] font-semibold text-[var(--text-muted)]">{bloco.rotulo}</dt>
            <dd className="mt-1 truncate text-[1.05rem] font-bold">{bloco.valor}</dd>
            <dd className="mt-1 text-[0.88rem] text-[var(--text-secondary)]">{bloco.nota}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <div>
          <h3 className="font-bold">Categorias que mais cresceram</h3>
          {analise.growingCategories.length === 0 ? (
            <p className="mt-2 text-[0.92rem] text-[var(--text-secondary)]">Nenhuma categoria cresceu em relação ao período anterior.</p>
          ) : (
            <ul className="mt-2 divide-y divide-[var(--border-default)]">
              {analise.growingCategories.map((item) => (
                <li key={item.name} className="flex items-start justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block font-semibold">{item.name}</span>
                    <span className="block text-[0.88rem] text-[var(--text-secondary)]">
                      Antes {formatarMoeda(item.previousValue)}, agora {formatarMoeda(item.currentValue)}
                    </span>
                  </span>
                  <span className="num shrink-0 font-bold tabular-nums">{formatarMoeda(item.diff, { sinal: true })}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="font-bold">Categorias com mais lançamentos</h3>
          {analise.recurringHeavyCategories.length === 0 ? (
            <p className="mt-2 text-[0.92rem] text-[var(--text-secondary)]">Nenhuma categoria se repetiu no período.</p>
          ) : (
            <ul className="mt-2 divide-y divide-[var(--border-default)]">
              {analise.recurringHeavyCategories.map((item) => (
                <li key={item.name} className="flex items-start justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block font-semibold">{item.name}</span>
                    <span className="block text-[0.88rem] text-[var(--text-secondary)]">{item.count} lançamentos</span>
                  </span>
                  <span className="num shrink-0 font-bold tabular-nums">{formatarMoeda(item.total)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Cartao>
  );
}

export function TelaRelatorios({
  resumo,
  carregando,
  erro,
  aoTentarDeNovo,
  periodo,
  aoMudarPeriodo,
  nivel,
  premium,
  hrefAssinatura,
  hrefMetas,
  aoBaixarCsv,
  aoBaixarPdf,
  aoGerarAnalise,
  notaAnalise,
  avisoTopo,
}: TelaRelatoriosProps) {
  const [baixando, setBaixando] = React.useState<'csv' | 'pdf' | null>(null);
  const [erroDownload, setErroDownload] = React.useState<string | null>(null);
  const [analise, setAnalise] = React.useState<string | null>(null);
  const [gerando, setGerando] = React.useState(false);
  const [erroAnalise, setErroAnalise] = React.useState<string | null>(null);
  const completo = nivel === 'completo';

  React.useEffect(() => {
    setAnalise(null);
    setErroAnalise(null);
  }, [periodo]);

  const baixar = async (formato: 'csv' | 'pdf') => {
    setBaixando(formato);
    setErroDownload(null);
    try {
      await (formato === 'csv' ? aoBaixarCsv() : aoBaixarPdf());
    } catch (falha) {
      setErroDownload(falha instanceof Error ? falha.message : 'Não foi possível gerar o arquivo. Tente de novo.');
    } finally {
      setBaixando(null);
    }
  };

  const gerarAnalise = async () => {
    setGerando(true);
    setErroAnalise(null);
    try {
      const texto = await aoGerarAnalise();
      setAnalise(texto.trim() || 'A IA não trouxe uma resposta agora. Tente de novo em instantes.');
    } catch (falha) {
      setErroAnalise(falha instanceof Error ? falha.message : 'Não foi possível gerar a análise agora.');
    } finally {
      setGerando(false);
    }
  };

  const entradas = resumo?.summary.totalIncome ?? 0;
  const saidas = resumo?.summary.totalExpenses ?? 0;
  const resultado = resumo?.summary.balance ?? 0;
  const sobrou = entradas > 0 ? (resultado / entradas) * 100 : null;
  const categorias = (resumo?.categoryData ?? []).map((item) => ({ nome: item.name, valor: item.value }));

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow="Para onde foi o dinheiro"
        titulo="Relatórios"
        descricao="Entradas, saídas e categorias do período que você escolher."
        acoes={
          completo ? (
            <>
              <Botao variante="fantasma" tamanho="sm" icone={Download} carregando={baixando === 'csv'} onClick={() => void baixar('csv')}>
                Baixar CSV
              </Botao>
              <Botao variante="fantasma" tamanho="sm" icone={FileText} carregando={baixando === 'pdf'} onClick={() => void baixar('pdf')}>
                Baixar PDF
              </Botao>
            </>
          ) : (
            <BotaoLink tamanho="sm" href={hrefAssinatura} seta>
              Ver relatórios completos
            </BotaoLink>
          )
        }
      />

      {avisoTopo}
      <Segmentos
        rotulo="Período"
        valor={periodo}
        aoMudar={aoMudarPeriodo}
        opcoes={PERIODOS_LANCAMENTOS.map((opcao) => ({ valor: opcao.valor, rotulo: opcao.rotulo }))}
      />
      {erroDownload ? <Aviso tom="erro">{erroDownload}</Aviso> : null}
      {erro ? (
        <Aviso
          tom="erro"
          titulo="Não foi possível carregar o relatório"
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

      <section aria-label="Resumo do período" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KPI rotulo="Entradas" valor={formatarMoeda(entradas)} tom="positivo" icone={ArrowUpRight} nota={rotuloDoPeriodo(periodo)} />
        <KPI rotulo="Saídas" valor={formatarMoeda(saidas)} tom="negativo" icone={ArrowDownRight} nota={rotuloDoPeriodo(periodo)} />
        <KPI
          rotulo="Resultado"
          valor={formatarMoeda(resultado)}
          tom={resultado < 0 ? 'negativo' : 'neutro'}
          icone={Scale}
          nota={sobrou === null ? 'Entradas menos saídas' : resultado >= 0 ? `Sobrou ${formatarPercentual(sobrou)} das entradas` : 'Saiu mais do que entrou'}
        />
      </section>

      {carregando && !resumo ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Esqueleto />
          <Esqueleto />
        </div>
      ) : !completo ? (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <Cartao como="section" aria-labelledby="titulo-categorias">
            <CartaoCabecalho id="titulo-categorias" titulo="Gastos por categoria" descricao={rotuloDoPeriodo(periodo)} />
            <div className="mt-5">
              {categorias.length === 0 ? (
                <p className="text-[0.95rem] text-[var(--text-secondary)]">Registre saídas para ver o resumo por categoria.</p>
              ) : (
                <GraficoCategorias categorias={categorias} />
              )}
            </div>
          </Cartao>
          <Cartao como="section" aria-labelledby="titulo-pro">
            <CartaoCabecalho id="titulo-pro" titulo="No plano Pro" acao={<Selo tom="azul">Pro</Selo>} />
            <ul className="mt-4 space-y-3 text-[0.95rem]">
              {[
                'Gráfico de entradas e saídas ao longo do período',
                'Quanto sobrou em cada parte do período',
                'Análise dos seus números feita pela IA',
                'Download dos lançamentos em PDF e CSV',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
            <BotaoLink className="mt-5" tamanho="sm" href={hrefAssinatura} seta>
              Conhecer o Pro
            </BotaoLink>
          </Cartao>
        </div>
      ) : (
        <>
          <Cartao como="section" aria-labelledby="titulo-fluxo">
            <CartaoCabecalho
              id="titulo-fluxo"
              titulo="Entradas e saídas ao longo do período"
              descricao="O período dividido em partes iguais. Passe o mouse ou toque numa barra para ver os valores."
            />
            <div className="mt-5">
              <GraficoEntradasSaidas pontos={resumo?.revenueExpense12Months ?? []} />
            </div>
          </Cartao>

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            <Cartao como="section" aria-labelledby="titulo-categorias">
              <CartaoCabecalho id="titulo-categorias" titulo="Gastos por categoria" descricao={rotuloDoPeriodo(periodo)} />
              <div className="mt-5">
                {categorias.length === 0 ? (
                  <p className="text-[0.95rem] text-[var(--text-secondary)]">Registre saídas para ver o resumo por categoria.</p>
                ) : (
                  <GraficoCategorias categorias={categorias} />
                )}
              </div>
            </Cartao>
            <Cartao como="section" aria-labelledby="titulo-economia">
              <CartaoCabecalho
                id="titulo-economia"
                titulo="Quanto sobrou"
                descricao="Parte das entradas que não foi gasta, em seis partes do período."
              />
              <div className="mt-5">
                <GraficoEconomia pontos={resumo?.savingsRate6Months ?? []} />
              </div>
            </Cartao>
          </div>

          {premium && resumo ? (
            <>
              <Previsao resumo={resumo} />
              <AnaliseSaidas resumo={resumo} />
              <Cartao como="section" aria-labelledby="titulo-alertas">
                <CartaoCabecalho id="titulo-alertas" titulo="Alertas" descricao="Sinais de aperto no caixa e nas metas." />
                <ul className="mt-4 space-y-3">
                  {resumo.premiumSmartAlerts.map((alerta) => {
                    const { titulo, mensagem } = textoDoAlerta(alerta, resumo);
                    return (
                      <li key={alerta.id}>
                        <Aviso
                          tom={TOM_ALERTA[alerta.tone] ?? 'info'}
                          titulo={titulo}
                          acao={
                            alerta.targetTab === 'goals' ? (
                              <BotaoLink variante="fantasma" tamanho="sm" href={hrefMetas}>
                                Ver metas
                              </BotaoLink>
                            ) : null
                          }
                        >
                          {mensagem}
                        </Aviso>
                      </li>
                    );
                  })}
                </ul>
              </Cartao>
            </>
          ) : (
            <Cartao como="section" aria-labelledby="titulo-premium">
              <CartaoCabecalho id="titulo-premium" titulo="No plano Premium" acao={<Selo tom="azul">Premium</Selo>} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
                <p className="max-w-2xl text-[0.95rem] leading-relaxed text-[var(--text-secondary)]">
                  Previsão do saldo em 7, 15 e 30 dias, alertas de aperto no caixa e uma análise das saídas que mostra as
                  categorias que mais cresceram.
                </p>
                <BotaoLink tamanho="sm" href={hrefAssinatura} seta>
                  Conhecer o Premium
                </BotaoLink>
              </div>
            </Cartao>
          )}

          <Cartao como="section" aria-labelledby="titulo-ia">
            <CartaoCabecalho
              id="titulo-ia"
              titulo="Análise da IA"
              descricao="Três observações curtas sobre as entradas, saídas e maiores gastos do período."
              acao={
                <Botao variante="fantasma" tamanho="sm" icone={Sparkles} carregando={gerando} onClick={() => void gerarAnalise()}>
                  {analise ? 'Gerar de novo' : 'Gerar análise'}
                </Botao>
              }
            />
            {erroAnalise ? (
              <Aviso tom="erro" className="mt-4">
                {erroAnalise}
              </Aviso>
            ) : null}
            {analise ? (
              <div className="mt-4 whitespace-pre-wrap rounded-[var(--radius-md)] bg-[var(--bg-tertiary)] p-4 text-[0.95rem] leading-relaxed">
                {analise}
              </div>
            ) : (
              <p className="mt-4 text-[0.95rem] text-[var(--text-secondary)]">
                Toque em &quot;Gerar análise&quot; para a IA ler os números deste período.
              </p>
            )}
            {notaAnalise ? <p className="mt-3 text-[0.86rem] text-[var(--text-muted)]">{notaAnalise}</p> : null}
          </Cartao>
        </>
      )}
    </div>
  );
}

'use client';

import * as React from 'react';
import {
  ArrowLeftRight,
  CreditCard,
  Info,
  Landmark,
  ListChecks,
  Pencil,
  Plus,
  RefreshCcw,
  Scale,
  Trash2,
  TrendingUp,
  FileUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoIcone, BotaoLink } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { KPI } from '@/components/ui/kpi';
import { Modal } from '@/components/ui/modal';
import { Selo } from '@/components/ui/selo';
import { formatarMoeda, formatarPercentual } from '@/components/telas/formatos';
import { FormLancamento, type DadosFormLancamento } from '@/components/telas/lancamentos/form-lancamento';
import type { ContaFixaTela, DividaTela } from '@/components/telas/dividas/regras';
import { lucroDoInvestimento, rendimentoPercentual, type InvestimentoTela } from '@/components/telas/investimentos/regras';
import { FormCarteira } from './form-carteira';
import { AjusteSaldo } from './ajuste-saldo';
import { ImportarExtrato, type DadosImportacao, type ResultadoImportacaoTela } from './importar-extrato';
import {
  analisarPatrimonio,
  distribuirCarteiras,
  iconeDaCarteira,
  resumirPatrimonio,
  type CarteiraTela,
  type DadosFormCarteira,
} from './regras';

/* Carteiras: onde está o dinheiro, quanto é o patrimônio e as ações de cada carteira (transferir, ajustar saldo, ver
   lançamentos, excluir). Componente de apresentação: o app grava pelas rotas /api e o /demo só mexe na memória da aba. */

export type TelaCarteirasProps = {
  carteiras: CarteiraTela[];
  investimentos: InvestimentoTela[];
  dividas: DividaTela[];
  contasFixas: ContaFixaTela[];
  carregando?: boolean;
  erro?: string | null;
  aoTentarDeNovo?: () => void;
  /** Mostra a análise do patrimônio (planos Pro e Premium). */
  comAnalise: boolean;
  hrefAssinatura: string;
  hrefLancamentos: string;
  hrefInvestimentos: string;
  hrefDividas: string;
  aoCriarCarteira: (dados: DadosFormCarteira) => Promise<void>;
  aoExcluirCarteira: (carteira: CarteiraTela) => Promise<void>;
  /** Grava a transferência ou o ajuste de saldo como um lançamento. */
  aoSalvarLancamento: (dados: DadosFormLancamento) => Promise<void>;
  /** Importa o extrato OFX/CSV conferido na tela. */
  aoImportarExtrato?: (dados: DadosImportacao) => Promise<ResultadoImportacaoTela>;
  /** Abre a importação ao entrar (passo "Traga o extrato do banco" do Início). */
  abrirImportar?: boolean;
  avisoTopo?: React.ReactNode;
  /** Cartão do Open Finance (conectar banco), montado pelo app ou pela demo. */
  bancosConectados?: React.ReactNode;
};

const LIMITE_LISTA = 5;

function LinhaCarteira({
  carteira,
  parte,
  podeTransferir,
  hrefLancamentos,
  aoTransferir,
  aoAjustar,
  aoExcluir,
}: {
  carteira: CarteiraTela;
  parte: number;
  podeTransferir: boolean;
  hrefLancamentos: string;
  aoTransferir: () => void;
  aoAjustar: () => void;
  aoExcluir: () => void;
}) {
  const Icone = iconeDaCarteira(carteira.nome);
  const negativo = carteira.saldo < 0;
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--primary-soft)] text-[var(--primary-strong)]"
        >
          <Icone size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="min-w-0 truncate font-bold">{carteira.nome}</h3>
            <p className={cn('num shrink-0 font-bold tabular-nums', negativo && 'text-[var(--danger)]')}>
              {formatarMoeda(carteira.saldo)}
            </p>
          </div>
          {negativo ? (
            <p className="mt-1 text-[0.9rem] text-[var(--danger)]">Saldo negativo.</p>
          ) : (
            <>
              <div
                className="cj-barra mt-2"
                role="progressbar"
                aria-label={`Parte de ${carteira.nome} no saldo em contas`}
                aria-valuenow={Math.round(parte)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <span style={{ width: `${Math.min(100, parte)}%` }} />
              </div>
              <p className="mt-1.5 text-[0.9rem] text-[var(--text-secondary)]">{formatarPercentual(parte)} do saldo em contas</p>
            </>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {podeTransferir ? (
              <Botao variante="fantasma" tamanho="sm" icone={ArrowLeftRight} onClick={aoTransferir}>
                Transferir
              </Botao>
            ) : null}
            <Botao variante="fantasma" tamanho="sm" icone={Pencil} onClick={aoAjustar}>
              Ajustar saldo
            </Botao>
            <BotaoLink
              variante="texto"
              tamanho="sm"
              icone={ListChecks}
              href={`${hrefLancamentos}?busca=${encodeURIComponent(carteira.nome)}`}
            >
              Ver lançamentos
            </BotaoLink>
            <BotaoIcone
              icone={Trash2}
              rotulo={`Excluir ${carteira.nome}`}
              onClick={aoExcluir}
              className="ml-auto hover:text-[var(--danger)]"
            />
          </div>
        </div>
      </div>
    </li>
  );
}

function Divisao({ saldoContas, investido, dividas, patrimonio }: { saldoContas: number; investido: number; dividas: number; patrimonio: number }) {
  const contas = Math.max(0, saldoContas);
  const ativos = contas + investido;
  if (ativos <= 0 && dividas <= 0) {
    return (
      <p className="text-[0.95rem] text-[var(--text-secondary)]">
        Quando você tiver saldo, investimentos ou dívidas, a divisão aparece aqui.
      </p>
    );
  }
  const parteContas = ativos > 0 ? (contas / ativos) * 100 : 0;
  const parteInvestido = ativos > 0 ? (investido / ativos) * 100 : 0;
  const linhas = [
    { nome: 'Em contas', valor: saldoContas, nota: ativos > 0 ? `${formatarPercentual(parteContas)} do que você tem` : null, cor: 'bg-[var(--primary)]' },
    { nome: 'Investimentos', valor: investido, nota: ativos > 0 ? `${formatarPercentual(parteInvestido)} do que você tem` : null, cor: 'bg-[var(--success)]' },
    {
      nome: 'Dívidas',
      valor: dividas,
      nota: ativos > 0 && dividas > 0 ? `Equivale a ${formatarPercentual((dividas / ativos) * 100)} do que você tem` : null,
      cor: 'bg-[var(--danger)]',
    },
  ];
  return (
    <div className="space-y-5">
      {ativos > 0 ? (
        <div>
          <p className="text-[0.86rem] font-semibold text-[var(--text-muted)]">O que você tem</p>
          <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-[var(--bg-secondary)]" aria-hidden="true">
            <span className="h-full bg-[var(--primary)]" style={{ width: `${parteContas}%` }} />
            <span className="h-full bg-[var(--success)]" style={{ width: `${parteInvestido}%` }} />
          </div>
        </div>
      ) : null}
      <ul className="space-y-3">
        {linhas.map((linha) => (
          <li key={linha.nome} className="flex items-start justify-between gap-3">
            <span className="flex min-w-0 items-start gap-2.5">
              <span className={cn('mt-1.5 size-3 shrink-0 rounded-full', linha.cor)} aria-hidden="true" />
              <span className="min-w-0">
                <span className="block font-semibold">{linha.nome}</span>
                {linha.nota ? <span className="block text-[0.88rem] text-[var(--text-secondary)]">{linha.nota}</span> : null}
              </span>
            </span>
            <span className="num shrink-0 font-bold tabular-nums">{formatarMoeda(linha.valor)}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-3 border-t border-[var(--border-default)] pt-4">
        <span className="font-semibold">Patrimônio líquido</span>
        <span className={cn('num font-bold tabular-nums', patrimonio < 0 && 'text-[var(--danger)]')}>{formatarMoeda(patrimonio)}</span>
      </div>
    </div>
  );
}

export function TelaCarteiras({
  carteiras,
  investimentos,
  dividas,
  contasFixas,
  carregando,
  erro,
  aoTentarDeNovo,
  comAnalise,
  hrefAssinatura,
  hrefLancamentos,
  hrefInvestimentos,
  hrefDividas,
  aoCriarCarteira,
  aoExcluirCarteira,
  aoSalvarLancamento,
  aoImportarExtrato,
  abrirImportar,
  avisoTopo,
  bancosConectados,
}: TelaCarteirasProps) {
  const [formAberto, setFormAberto] = React.useState(false);
  const [importando, setImportando] = React.useState(false);

  React.useEffect(() => {
    if (abrirImportar && aoImportarExtrato) setImportando(true);
  }, [abrirImportar, aoImportarExtrato]);
  const [transferencia, setTransferencia] = React.useState<Partial<DadosFormLancamento> | null>(null);
  const [ajustando, setAjustando] = React.useState<CarteiraTela | null>(null);
  const [paraExcluir, setParaExcluir] = React.useState<CarteiraTela | null>(null);
  const [excluindo, setExcluindo] = React.useState(false);
  const [erroExclusao, setErroExclusao] = React.useState<string | null>(null);
  const [mostrarTodas, setMostrarTodas] = React.useState(false);
  const [mensagem, setMensagem] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!mensagem) return;
    const temporizador = window.setTimeout(() => setMensagem(null), 4000);
    return () => window.clearTimeout(temporizador);
  }, [mensagem]);

  const resumo = React.useMemo(
    () => resumirPatrimonio({ carteiras, investimentos, dividas, contasFixas }),
    [carteiras, contasFixas, dividas, investimentos]
  );
  const distribuidas = React.useMemo(() => distribuirCarteiras(carteiras), [carteiras]);
  const visiveis = mostrarTodas ? distribuidas : distribuidas.slice(0, LIMITE_LISTA);
  const nomes = React.useMemo(() => carteiras.map((carteira) => carteira.nome), [carteiras]);
  const maioresInvestimentos = React.useMemo(
    () => [...investimentos].sort((a, b) => b.atual - a.atual).slice(0, 3),
    [investimentos]
  );
  const maioresDividas = React.useMemo(
    () => [...resumo.dividasAbertas].sort((a, b) => b.valorRestante - a.valorRestante).slice(0, 3),
    [resumo.dividasAbertas]
  );
  const observacoes = React.useMemo(() => (comAnalise ? analisarPatrimonio(carteiras, resumo) : []), [carteiras, comAnalise, resumo]);
  const contasAtivas = contasFixas.filter((conta) => conta.status === 'Ativa').length;
  const podeTransferir = carteiras.length >= 2;
  const semNada = carteiras.length === 0 && investimentos.length === 0 && resumo.dividasAbertas.length === 0 && contasAtivas === 0;
  const investimentosDaExcluida = paraExcluir ? investimentos.filter((item) => item.carteira === paraExcluir.nome).length : 0;

  const abrirTransferencia = (origem?: CarteiraTela) => {
    const nomeOrigem = origem?.nome ?? distribuidas[0]?.nome ?? '';
    setTransferencia({
      tipo: 'transfer',
      carteira: nomeOrigem,
      carteiraDestino: nomes.find((nome) => nome !== nomeOrigem) ?? '',
      descricao: 'Transferência entre carteiras',
      categoria: 'Outros',
    });
  };

  const confirmarExclusao = async () => {
    if (!paraExcluir) return;
    setExcluindo(true);
    setErroExclusao(null);
    try {
      await aoExcluirCarteira(paraExcluir);
      setMensagem(`Carteira "${paraExcluir.nome}" excluída.`);
      setParaExcluir(null);
    } catch (falha) {
      setErroExclusao(falha instanceof Error ? falha.message : 'Não foi possível excluir agora.');
    } finally {
      setExcluindo(false);
    }
  };

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow="Banco, cartão, dinheiro e reserva"
        titulo="Carteiras"
        descricao="Onde está o seu dinheiro e quanto você tem no total."
        acoes={
          <>
            {podeTransferir ? (
              <Botao variante="fantasma" tamanho="sm" icone={ArrowLeftRight} onClick={() => abrirTransferencia()}>
                Transferir
              </Botao>
            ) : null}
            {aoImportarExtrato ? (
              <Botao variante="fantasma" tamanho="sm" icone={FileUp} onClick={() => setImportando(true)}>
                Importar extrato
              </Botao>
            ) : null}
            <Botao tamanho="sm" icone={Plus} onClick={() => setFormAberto(true)}>
              Nova carteira
            </Botao>
          </>
        }
      />

      {avisoTopo}
      {mensagem ? <Aviso tom="sucesso">{mensagem}</Aviso> : null}
      {erro ? (
        <Aviso
          tom="erro"
          titulo="Não foi possível carregar tudo"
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

      <section aria-label="Resumo do patrimônio" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPI
          rotulo="Patrimônio líquido"
          valor={formatarMoeda(resumo.patrimonio)}
          tom={resumo.patrimonio < 0 ? 'negativo' : 'neutro'}
          icone={Scale}
          nota="Contas e investimentos, menos dívidas"
        />
        <KPI
          rotulo="Saldo em contas"
          valor={formatarMoeda(resumo.saldoContas)}
          tom={resumo.saldoContas < 0 ? 'negativo' : 'azul'}
          icone={Landmark}
          nota={`${carteiras.length} ${carteiras.length === 1 ? 'carteira' : 'carteiras'}`}
        />
        <KPI
          rotulo="Investimentos"
          valor={formatarMoeda(resumo.investido)}
          tom="positivo"
          icone={TrendingUp}
          nota={investimentos.length > 0 ? 'Valor de hoje' : 'Nenhum registrado'}
        />
        <KPI
          rotulo="Dívidas"
          valor={formatarMoeda(resumo.dividas)}
          icone={CreditCard}
          nota={
            contasAtivas > 0
              ? `Em aberto. Contas fixas (${formatarMoeda(resumo.contasFixasMes)}/mês) ficam fora`
              : 'Saldo das dívidas em aberto'
          }
        />
      </section>

      {bancosConectados}

      {carregando && carteiras.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" aria-hidden="true">
          {[0, 1].map((item) => (
            <div key={item} className="h-64 animate-pulse rounded-[var(--radius-lg)] bg-[var(--surface-card-skeleton-bg)]" />
          ))}
        </div>
      ) : semNada ? (
        <Cartao espaco="lg">
          <EstadoVazio
            icone="carteira"
            titulo="Nenhuma carteira ainda"
            texto="Crie uma carteira para cada conta, cartão ou lugar onde guarda dinheiro e veja o saldo de cada um."
            acao={
              <Botao icone={Plus} onClick={() => setFormAberto(true)}>
                Criar carteira
              </Botao>
            }
          />
        </Cartao>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Cartao como="section" aria-labelledby="titulo-onde-esta">
              <CartaoCabecalho
                id="titulo-onde-esta"
                titulo="Onde está seu dinheiro"
                descricao="Saldo de cada carteira e a parte dela no total."
                acao={
                  distribuidas.length > LIMITE_LISTA ? (
                    <Botao variante="texto" tamanho="sm" onClick={() => setMostrarTodas((atual) => !atual)}>
                      {mostrarTodas ? 'Mostrar menos' : `Ver todas (${distribuidas.length})`}
                    </Botao>
                  ) : null
                }
              />
              {distribuidas.length === 0 ? (
                <EstadoVazio
                  compacto
                  icone="carteira"
                  titulo="Nenhuma carteira ainda"
                  texto="Crie a primeira carteira para acompanhar o saldo dela."
                  acao={
                    <Botao tamanho="sm" icone={Plus} onClick={() => setFormAberto(true)}>
                      Criar carteira
                    </Botao>
                  }
                />
              ) : (
                <ul className="mt-5 divide-y divide-[var(--border-default)]">
                  {visiveis.map((carteira) => (
                    <LinhaCarteira
                      key={carteira.id}
                      carteira={carteira}
                      parte={carteira.parte}
                      podeTransferir={podeTransferir}
                      hrefLancamentos={hrefLancamentos}
                      aoTransferir={() => abrirTransferencia(carteira)}
                      aoAjustar={() => setAjustando(carteira)}
                      aoExcluir={() => {
                        setErroExclusao(null);
                        setParaExcluir(carteira);
                      }}
                    />
                  ))}
                </ul>
              )}
            </Cartao>

            <Cartao como="section" aria-labelledby="titulo-divisao">
              <CartaoCabecalho id="titulo-divisao" titulo="Como está dividido" descricao="Contas, investimentos e dívidas lado a lado." />
              <div className="mt-5">
                <Divisao
                  saldoContas={resumo.saldoContas}
                  investido={resumo.investido}
                  dividas={resumo.dividas}
                  patrimonio={resumo.patrimonio}
                />
              </div>
            </Cartao>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Cartao como="section" aria-labelledby="titulo-investimentos">
              <CartaoCabecalho
                id="titulo-investimentos"
                titulo="Maiores investimentos"
                acao={
                  investimentos.length > 0 ? (
                    <BotaoLink variante="texto" tamanho="sm" href={hrefInvestimentos} seta>
                      Ver todos
                    </BotaoLink>
                  ) : null
                }
              />
              {maioresInvestimentos.length === 0 ? (
                <EstadoVazio
                  compacto
                  icone="investimento"
                  titulo="Nenhum investimento registrado"
                  texto="Registre seus investimentos para somar ao patrimônio."
                  acao={
                    <BotaoLink variante="fantasma" tamanho="sm" icone={TrendingUp} href={hrefInvestimentos}>
                      Ir para Investimentos
                    </BotaoLink>
                  }
                />
              ) : (
                <ul className="mt-4 divide-y divide-[var(--border-default)]">
                  {maioresInvestimentos.map((investimento) => {
                    const lucro = lucroDoInvestimento(investimento);
                    return (
                      <li key={investimento.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{investimento.nome}</p>
                          <p className="truncate text-[0.88rem] text-[var(--text-secondary)]">
                            {investimento.tipo} · {investimento.carteira}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="num font-bold tabular-nums">{formatarMoeda(investimento.atual)}</p>
                          <p
                            className={cn(
                              'num text-[0.88rem] tabular-nums',
                              lucro < 0 ? 'text-[var(--danger)]' : lucro > 0 ? 'text-[var(--success)]' : 'text-[var(--text-secondary)]'
                            )}
                          >
                            {lucro === 0 ? formatarMoeda(0) : formatarMoeda(lucro, { sinal: true })} (
                            {formatarPercentual(rendimentoPercentual(investimento), { sinal: true })})
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Cartao>

            <Cartao como="section" aria-labelledby="titulo-dividas">
              <CartaoCabecalho
                id="titulo-dividas"
                titulo="Maiores dívidas"
                acao={
                  resumo.dividasAbertas.length > 0 ? (
                    <BotaoLink variante="texto" tamanho="sm" href={hrefDividas} seta>
                      Ver todas
                    </BotaoLink>
                  ) : null
                }
              />
              {maioresDividas.length === 0 ? (
                <EstadoVazio
                  compacto
                  icone="divida"
                  titulo="Nenhuma dívida em aberto"
                  texto="Se tiver um empréstimo ou parcelamento, registre para ver quanto falta."
                  acao={
                    <BotaoLink variante="fantasma" tamanho="sm" icone={CreditCard} href={hrefDividas}>
                      Ir para Dívidas
                    </BotaoLink>
                  }
                />
              ) : (
                <ul className="mt-4 divide-y divide-[var(--border-default)]">
                  {maioresDividas.map((divida) => (
                    <li key={divida.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{divida.credor}</p>
                        <p className="truncate text-[0.88rem] text-[var(--text-secondary)]">{divida.categoria}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="num font-bold tabular-nums">{formatarMoeda(divida.valorRestante)}</p>
                        <p className="num text-[0.88rem] tabular-nums text-[var(--text-secondary)]">
                          de {formatarMoeda(divida.valorOriginal)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>
          </div>

          <Cartao como="section" aria-labelledby="titulo-analise">
            <CartaoCabecalho
              id="titulo-analise"
              titulo="Análise do patrimônio"
              descricao={comAnalise ? 'O que chama atenção nos seus números agora.' : undefined}
              acao={comAnalise ? null : <Selo tom="azul">Plano Pro</Selo>}
            />
            {comAnalise ? (
              <ul className="mt-4 space-y-3">
                {observacoes.map((texto) => (
                  <li key={texto} className="flex items-start gap-3 text-[0.95rem] leading-relaxed">
                    <Info size={18} className="mt-0.5 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
                    <span>{texto}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
                <p className="max-w-xl text-[0.95rem] leading-relaxed text-[var(--text-secondary)]">
                  No plano Pro, esta parte mostra se o saldo está concentrado em uma carteira e quanto as dívidas pesam no
                  patrimônio.
                </p>
                <BotaoLink tamanho="sm" href={hrefAssinatura} seta>
                  Conhecer o Pro
                </BotaoLink>
              </div>
            )}
          </Cartao>
        </>
      )}

      <FormCarteira
        aberto={formAberto}
        aoFechar={() => setFormAberto(false)}
        nomesExistentes={nomes}
        aoSalvar={async (dados) => {
          await aoCriarCarteira(dados);
          setMensagem(`Carteira "${dados.nome}" criada.`);
        }}
      />

      <FormLancamento
        aberto={Boolean(transferencia)}
        aoFechar={() => setTransferencia(null)}
        inicial={null}
        rascunho={transferencia ?? undefined}
        carteiras={nomes}
        aoSalvar={async (dados) => {
          await aoSalvarLancamento(dados);
          setMensagem(dados.tipo === 'transfer' ? 'Transferência registrada.' : 'Lançamento registrado.');
        }}
      />

      {aoImportarExtrato ? (
        <ImportarExtrato
          aberto={importando}
          aoFechar={() => setImportando(false)}
          carteiras={carteiras}
          aoImportar={aoImportarExtrato}
          hrefLancamentos={hrefLancamentos}
        />
      ) : null}

      <AjusteSaldo
        carteira={ajustando}
        aoFechar={() => setAjustando(null)}
        aoSalvar={async (dados) => {
          await aoSalvarLancamento(dados);
          setMensagem('Saldo ajustado.');
        }}
      />

      <Modal
        aberto={Boolean(paraExcluir)}
        aoFechar={() => (excluindo ? undefined : setParaExcluir(null))}
        titulo="Excluir esta carteira?"
        descricao="Só dá para excluir uma carteira sem lançamentos e sem investimentos. Se ela tiver, nada é apagado."
        largura="sm"
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setParaExcluir(null)} disabled={excluindo}>
              Cancelar
            </Botao>
            <Botao
              variante="perigo"
              icone={Trash2}
              carregando={excluindo}
              disabled={investimentosDaExcluida > 0}
              onClick={() => void confirmarExclusao()}
            >
              Excluir carteira
            </Botao>
          </>
        }
      >
        {paraExcluir ? (
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] p-4">
            <p className="min-w-0 truncate font-semibold">{paraExcluir.nome}</p>
            <p className="num shrink-0 text-[0.92rem] text-[var(--text-secondary)]">{formatarMoeda(paraExcluir.saldo)}</p>
          </div>
        ) : null}
        {investimentosDaExcluida > 0 ? (
          <Aviso tom="atencao" className="mt-4">
            {investimentosDaExcluida === 1
              ? 'Esta carteira tem 1 investimento. Mova ou exclua o investimento antes.'
              : `Esta carteira tem ${investimentosDaExcluida} investimentos. Mova ou exclua os investimentos antes.`}
          </Aviso>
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

'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  CreditCard,
  Landmark,
  PiggyBank,
  Plus,
  RefreshCcw,
  Scale,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { InicioPayload, PassoComecar } from '@/lib/inicio-tipos';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { KPI } from '@/components/ui/kpi';
import { Selo } from '@/components/ui/selo';
import type { TipoLancamento } from '@/components/telas/tipos';
import { diasAte, formatarData, formatarMoeda, paraData, textoPrazo } from '@/components/telas/formatos';
import { GraficoCategorias } from './grafico-categorias';
import { IconeLancamento, ValorLancamento } from '@/components/telas/lancamentos/valor-lancamento';

/* Início do app. Tudo vem calculado de /api/inicio (lib/server/inicio.ts) a partir dos dados reais do workspace;
   a demonstração monta o mesmo formato com os dados de exemplo (lib/demo/dados.ts), então as duas telas são iguais.
   Componente de apresentação: recebe tudo por props. */

export type PainelInicioProps = {
  /** Raiz das rotas para os links (/app ou /demo). */
  base: string;
  nome: string;
  dados: InicioPayload | null;
  carregando?: boolean;
  erro?: string | null;
  aoTentarDeNovo?: () => void;
};

const NOME_TIPO_CARTEIRA: Record<string, string> = {
  BANK: 'Conta no banco',
  CASH: 'Dinheiro',
  CREDIT_CARD: 'Cartão de crédito',
  INVESTMENT: 'Investimento',
};

function tipoTela(tipo: string): TipoLancamento {
  const t = tipo.toUpperCase();
  if (t === 'INCOME' || t === 'PIX_IN') return 'income';
  if (t === 'EXPENSE' || t === 'PIX_OUT') return 'expense';
  return 'transfer';
}

function prazoDaConta(dias: number | null, fluxo: 'entrada' | 'saida') {
  if (fluxo === 'saida' || dias === null || dias < 0) return textoPrazo(dias);
  if (dias === 0) return 'Entra hoje';
  if (dias === 1) return 'Entra amanhã';
  return `Entra em ${dias} dias`;
}

function LinkVerTudo({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[0.92rem] font-semibold text-[var(--primary-strong)] transition hover:bg-[var(--bg-hover)]"
    >
      {children}
      <ArrowRight size={16} aria-hidden="true" />
    </Link>
  );
}

function Esqueleto({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-card-skeleton-bg)]', className)} />;
}

function DataEmBloco({ data }: { data: string }) {
  const valor = paraData(data);
  const dia = valor ? valor.toLocaleDateString('pt-BR', { day: '2-digit', timeZone: 'America/Sao_Paulo' }) : '--';
  const mes = valor
    ? valor.toLocaleDateString('pt-BR', { month: 'short', timeZone: 'America/Sao_Paulo' }).replace('.', '')
    : '';
  return (
    <span
      className="flex size-12 shrink-0 flex-col items-center justify-center rounded-[14px] border border-[var(--border-default)] bg-[var(--bg-tertiary)] leading-none"
      aria-hidden="true"
    >
      <span className="text-[1.05rem] font-bold">{dia}</span>
      <span className="mt-0.5 text-[0.7rem] font-semibold uppercase text-[var(--text-muted)]">{mes}</span>
    </span>
  );
}

/* ------------------------------------------------------------------ como começar */

const CHAVE_OCULTAR = 'cote:inicio:comecar-oculto';

function useComecarOculto(base: string) {
  const chave = `${CHAVE_OCULTAR}:${base}`;
  const [oculto, setOculto] = React.useState(false);
  React.useEffect(() => {
    try {
      setOculto(window.localStorage.getItem(chave) === '1');
    } catch {
      /* navegador sem localStorage */
    }
  }, [chave]);
  const definir = React.useCallback(
    (valor: boolean) => {
      setOculto(valor);
      try {
        if (valor) window.localStorage.setItem(chave, '1');
        else window.localStorage.removeItem(chave);
      } catch {
        /* navegador sem localStorage */
      }
    },
    [chave]
  );
  return [oculto, definir] as const;
}

function ComoComecar({
  passos,
  concluidos,
  total,
  base,
  aoOcultar,
}: {
  passos: PassoComecar[];
  concluidos: number;
  total: number;
  base: string;
  aoOcultar: () => void;
}) {
  const proximo = passos.find((passo) => !passo.feito);
  const percentual = total > 0 ? Math.round((concluidos / total) * 100) : 0;
  const href = (passo: PassoComecar) => passo.href.replace(/^\/app(?=\/|\?|$)/, base);

  return (
    <Cartao como="section" aria-labelledby="titulo-comecar">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[0.8rem] font-bold uppercase tracking-[0.08em] text-[var(--primary-strong)]">Como começar</p>
          <h2 id="titulo-comecar" className="mt-1 text-[1.3rem] font-bold tracking-[-0.02em]">
            {concluidos === 0 ? `Monte o seu mês em ${total} passos` : `${concluidos} de ${total} passos feitos`}
          </h2>
          <p className="mt-1 max-w-[60ch] text-[0.95rem] text-[var(--text-secondary)]">
            Cada passo deixa as contas do app mais certas. Ele se marca sozinho quando você conclui.
          </p>
        </div>
        <button
          type="button"
          onClick={aoOcultar}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[0.9rem] font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)]"
        >
          <X size={16} aria-hidden="true" />
          Esconder
        </button>
      </div>

      <div
        className="cj-barra mt-4"
        role="progressbar"
        aria-label="Passos concluídos"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={concluidos}
      >
        <span style={{ width: `${percentual}%` }} />
      </div>

      <ol className="inicio-mapa mt-5">
        {passos.map((passo, indice) => {
          const atual = proximo?.id === passo.id;
          return (
            <li key={passo.id} className={cn('inicio-passo', passo.feito && 'is-feito', atual && 'is-atual')}>
              <span className="inicio-passo-num" aria-hidden="true">
                {passo.feito ? <Check size={16} strokeWidth={3} /> : indice + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="inicio-passo-titulo">
                  {passo.titulo}
                  {passo.feito ? <span className="sr-only"> (feito)</span> : null}
                </p>
                {passo.feito ? null : <p className="mt-0.5 text-[0.88rem] text-[var(--text-secondary)]">{passo.texto}</p>}
              </div>
              {passo.feito ? null : atual ? (
                <BotaoLink href={href(passo)} tamanho="sm" className="shrink-0">
                  {passo.acao}
                </BotaoLink>
              ) : (
                <Link
                  href={href(passo)}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-[0.9rem] font-semibold text-[var(--primary-strong)] transition hover:bg-[var(--bg-hover)]"
                >
                  {passo.acao}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </Cartao>
  );
}

/* ------------------------------------------------------------------ previsão do mês */

function Previsao({ dados, base }: { dados: InicioPayload; base: string }) {
  const { mes } = dados;
  const progresso = Math.round((mes.diaDoMes / mes.diasNoMes) * 100);
  const fimDoMes = formatarData(mes.fim, 'diaMes');
  const negativo = dados.previsaoFimDoMes < 0;

  return (
    <section aria-labelledby="titulo-previsao" className="inicio-hero">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="titulo-previsao" className="inicio-hero-rotulo">
          {negativo ? 'Previsão para o fim do mês' : 'Você pode gastar por dia'}
        </h2>
        <span className="inicio-hero-chip">{mes.diasRestantes === 1 ? 'Último dia do mês' : `Faltam ${mes.diasRestantes} dias`}</span>
      </div>

      {negativo ? (
        <>
          <p className="inicio-hero-valor num">{formatarMoeda(dados.previsaoFimDoMes)}</p>
          <p className="inicio-hero-nota">
            Com o que você tem hoje e o que ainda vence até {fimDoMes}, o mês fecha no vermelho. Veja abaixo o que vence e o que dá para adiar.
          </p>
        </>
      ) : (
        <>
          <p className="inicio-hero-valor num">
            {formatarMoeda(dados.livrePorDia)}
            <span className="inicio-hero-unidade">/dia</span>
          </p>
          <p className="inicio-hero-nota">
            Até {fimDoMes}, já descontando as contas cadastradas. Sem gastos extras, o mês fecha com{' '}
            <strong className="num">{formatarMoeda(dados.previsaoFimDoMes)}</strong>.
          </p>
        </>
      )}

      <dl className="inicio-hero-conta">
        <div>
          <dt>Disponível hoje</dt>
          <dd className="num">{formatarMoeda(dados.saldo.disponivel)}</dd>
        </div>
        <div>
          <dt>A receber</dt>
          <dd className="num">+ {formatarMoeda(dados.aReceberAteFimDoMes)}</dd>
        </div>
        <div>
          <dt>A pagar</dt>
          <dd className="num">− {formatarMoeda(dados.aPagarAteFimDoMes)}</dd>
        </div>
        <div>
          <dt>Sobra prevista</dt>
          <dd className="num">{formatarMoeda(dados.previsaoFimDoMes)}</dd>
        </div>
      </dl>

      <div className="inicio-hero-rodape">
        <div className="flex items-center justify-between gap-3 text-[0.82rem] font-semibold">
          <span>
            Dia {mes.diaDoMes} de {mes.diasNoMes}
          </span>
          <Link href={`${base}/contas`} className="inicio-hero-link">
            Ver o calendário
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
        <div className="inicio-hero-barra" aria-hidden="true">
          <span style={{ width: `${progresso}%` }} />
        </div>
      </div>
    </section>
  );
}

function IconeCarteira({ tipo }: { tipo: string }) {
  const Icone = tipo === 'INVESTMENT' ? PiggyBank : tipo === 'CREDIT_CARD' ? CreditCard : tipo === 'CASH' ? Wallet : Landmark;
  return (
    <span
      aria-hidden="true"
      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary-strong)]"
    >
      <Icone size={17} />
    </span>
  );
}

function DinheiroHoje({ dados, base }: { dados: InicioPayload; base: string }) {
  const carteiras = [...dados.saldo.carteiras].sort((a, b) => Math.abs(b.saldo) - Math.abs(a.saldo));
  return (
    <Cartao como="section" aria-labelledby="titulo-dinheiro">
      <CartaoCabecalho id="titulo-dinheiro" titulo="Seu dinheiro hoje" acao={<LinkVerTudo href={`${base}/carteiras`}>Carteiras</LinkVerTudo>} />
      {carteiras.length > 0 ? (
        <>
          <ul className="mt-3 divide-y divide-[var(--border-default)]">
            {carteiras.slice(0, 5).map((carteira) => (
              <li key={carteira.id} className="flex items-center gap-3 py-2.5">
                <IconeCarteira tipo={carteira.tipo} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{carteira.nome}</p>
                  <p className="text-[0.82rem] text-[var(--text-muted)]">{NOME_TIPO_CARTEIRA[carteira.tipo] || 'Conta'}</p>
                </div>
                <span
                  className={cn('num whitespace-nowrap font-bold tabular-nums', carteira.saldo < 0 ? 'text-[var(--danger)]' : 'text-[var(--text-primary)]')}
                >
                  {formatarMoeda(carteira.saldo)}
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-2 grid grid-cols-3 gap-3 border-t border-[var(--border-default)] pt-3 text-[0.85rem]">
            <div>
              <dt className="text-[var(--text-muted)]">Disponível</dt>
              <dd className="num font-bold">{formatarMoeda(dados.saldo.disponivel)}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Investido</dt>
              <dd className="num font-bold">{formatarMoeda(dados.saldo.investido)}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Cartões</dt>
              <dd className={cn('num font-bold', dados.saldo.cartao < 0 && 'text-[var(--danger)]')}>{formatarMoeda(dados.saldo.cartao)}</dd>
            </div>
          </dl>
        </>
      ) : (
        <EstadoVazio
          compacto
          icone="carteira"
          titulo="Nenhuma conta cadastrada"
          texto="Cadastre a sua conta do banco com o saldo de hoje. É o ponto de partida da previsão."
          acao={
            <BotaoLink href={`${base}/carteiras`} tamanho="sm" icone={Plus}>
              Cadastrar conta
            </BotaoLink>
          }
        />
      )}
    </Cartao>
  );
}

/* ------------------------------------------------------------------ textos */

function notaRitmo(dados: InicioPayload) {
  const { variacaoPct, saidasAteHojeMesPassado } = dados.ritmo;
  if (variacaoPct === null || saidasAteHojeMesPassado <= 0) return 'Despesas confirmadas no mês';
  const diferenca = dados.mesAtual.saidas - saidasAteHojeMesPassado;
  if (Math.abs(variacaoPct) < 3) return `Mesmo ritmo do mês passado até o dia ${dados.mes.diaDoMes}`;
  return `${formatarMoeda(Math.abs(diferenca))} ${diferenca > 0 ? 'a mais' : 'a menos'} que o mês passado até o dia ${dados.mes.diaDoMes}`;
}

function aporteTexto(meta: InicioPayload['metas'][number]) {
  if (meta.alvo > 0 && meta.atual >= meta.alvo) return 'Meta alcançada';
  if (meta.aporteMensal && meta.prazo) return `Guarde ${formatarMoeda(meta.aporteMensal)} por mês para chegar lá até ${formatarData(meta.prazo, 'curta')}`;
  if (meta.prazo) return `Prazo: ${formatarData(meta.prazo, 'curta')}`;
  return `Faltam ${formatarMoeda(Math.max(0, meta.alvo - meta.atual))}`;
}

/* ------------------------------------------------------------------ painel */

export function PainelInicio({ base, nome, dados, carregando, erro, aoTentarDeNovo }: PainelInicioProps) {
  const hrefNovo = `${base}/lancamentos?novo=1`;
  const [comecarOculto, setComecarOculto] = useComecarOculto(base);
  const primeiroNome = nome.trim().split(' ')[0] || '';
  const saudacao = primeiroNome ? `Olá, ${primeiroNome}` : 'Olá';

  if (!dados) {
    return (
      <div className="space-y-6">
        <CabecalhoPagina eyebrow="Resumo do mês" titulo={saudacao} />
        {erro ? (
          <Aviso
            tom="erro"
            titulo="Não foi possível carregar o resumo"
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
        ) : (
          <div className="space-y-6" role="status" aria-label="Carregando o resumo do mês">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
              <Esqueleto className="h-[320px]" />
              <Esqueleto className="h-[320px]" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[0, 1, 2, 3].map((item) => (
                <Esqueleto key={item} className="h-[132px]" />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const mesRotulo = (paraData(dados.mes.inicio) || new Date()).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  });
  const faltamPassos = dados.comecar.concluidos < dados.comecar.total;
  const mostrarComecar = faltamPassos && !comecarOculto;
  const proximas = dados.proximas.filter((conta) => !conta.vencida).slice(0, 5);
  const primeiraVencida = dados.proximas.find((conta) => conta.vencida);

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow={`${mesRotulo.charAt(0).toUpperCase()}${mesRotulo.slice(1)}`}
        titulo={saudacao}
        descricao={
          dados.semDados
            ? 'Comece pelos passos abaixo. Em poucos minutos o app mostra quanto você pode gastar por dia.'
            : 'Quanto dá para gastar, o que vence e para onde foi o dinheiro neste mês.'
        }
        acoes={
          comecarOculto && faltamPassos ? (
            <Botao variante="fantasma" tamanho="sm" onClick={() => setComecarOculto(false)}>
              Como começar ({dados.comecar.concluidos}/{dados.comecar.total})
            </Botao>
          ) : null
        }
      />

      {carregando ? (
        <p className="sr-only" role="status">
          Atualizando os números...
        </p>
      ) : null}
      {erro ? <Aviso tom="erro">{erro}</Aviso> : null}

      {mostrarComecar ? (
        <ComoComecar
          passos={dados.comecar.passos}
          concluidos={dados.comecar.concluidos}
          total={dados.comecar.total}
          base={base}
          aoOcultar={() => setComecarOculto(true)}
        />
      ) : null}

      {dados.vencidas.quantidade > 0 ? (
        <Aviso
          tom="erro"
          titulo={
            dados.vencidas.quantidade === 1
              ? `1 conta vencida: ${formatarMoeda(dados.vencidas.total)}`
              : `${dados.vencidas.quantidade} contas vencidas somando ${formatarMoeda(dados.vencidas.total)}`
          }
          acao={
            <BotaoLink href={`${base}/contas`} variante="fantasma" tamanho="sm">
              Ver contas
            </BotaoLink>
          }
        >
          {primeiraVencida ? `${primeiraVencida.titulo}: ${textoPrazo(diasAte(primeiraVencida.data)).toLowerCase()}. ` : ''}
          Já pagou? Marque como paga para a previsão ficar certa.
        </Aviso>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <Previsao dados={dados} base={base} />
        <DinheiroHoje dados={dados} base={base} />
      </div>

      <section aria-label="Números do mês" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPI
          rotulo="Entradas do mês"
          valor={formatarMoeda(dados.mesAtual.entradas)}
          tom="positivo"
          icone={ArrowUpRight}
          nota={dados.aReceberAteFimDoMes > 0 ? `Mais ${formatarMoeda(dados.aReceberAteFimDoMes)} a receber` : 'Receitas confirmadas'}
        />
        <KPI rotulo="Saídas do mês" valor={formatarMoeda(dados.mesAtual.saidas)} tom="negativo" icone={ArrowDownRight} nota={notaRitmo(dados)} />
        <KPI
          rotulo="Sobrou no mês"
          valor={formatarMoeda(dados.mesAtual.resultado)}
          tom={dados.mesAtual.resultado >= 0 ? 'positivo' : 'negativo'}
          icone={Scale}
          nota={dados.mesAtual.resultado >= 0 ? 'Entradas menos saídas, até hoje' : 'As saídas passaram as entradas'}
        />
        <KPI
          rotulo="Dívidas em aberto"
          valor={formatarMoeda(dados.dividas.emAberto)}
          tom={dados.dividas.emAberto > 0 ? 'negativo' : 'neutro'}
          icone={Landmark}
          nota={
            dados.dividas.quantidade === 0
              ? 'Nenhuma dívida cadastrada'
              : dados.dividas.jurosMes > 0
                ? `Cerca de ${formatarMoeda(dados.dividas.jurosMes)} de juros por mês`
                : `${dados.dividas.quantidade} ${dados.dividas.quantidade === 1 ? 'dívida' : 'dívidas'} sem juros informados`
          }
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Cartao como="section" aria-labelledby="titulo-categorias">
          <CartaoCabecalho
            id="titulo-categorias"
            titulo="Para onde foi o dinheiro"
            descricao={`Saídas confirmadas em ${mesRotulo}, por categoria.`}
            acao={<LinkVerTudo href={`${base}/relatorios`}>Relatórios</LinkVerTudo>}
          />
          <div className="mt-5">
            {dados.categorias.length > 0 ? (
              <GraficoCategorias categorias={dados.categorias.map((item) => ({ nome: item.nome, valor: item.total }))} />
            ) : (
              <EstadoVazio
                compacto
                icone="categoria"
                titulo="Nenhum gasto neste mês ainda"
                texto="Quando você registrar ou importar as saídas, o gráfico mostra o peso de cada categoria."
                acao={
                  <BotaoLink href={hrefNovo} tamanho="sm" variante="fantasma" icone={Plus}>
                    Registrar um gasto
                  </BotaoLink>
                }
              />
            )}
          </div>
        </Cartao>

        <Cartao como="section" aria-labelledby="titulo-proximas">
          <CartaoCabecalho
            id="titulo-proximas"
            titulo="Próximos 30 dias"
            descricao="Contas a pagar e dinheiro a receber."
            acao={<LinkVerTudo href={`${base}/contas`}>Calendário</LinkVerTudo>}
          />
          {proximas.length > 0 ? (
            <ul className="mt-4 divide-y divide-[var(--border-default)]">
              {proximas.map((conta) => {
                const dias = diasAte(conta.data);
                return (
                  <li key={conta.id} className="flex items-center gap-3 py-3">
                    <DataEmBloco data={conta.data} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{conta.titulo}</p>
                      <div className="mt-1">
                        <Selo tom={conta.fluxo === 'entrada' ? 'verde' : dias !== null && dias <= 3 ? 'amarelo' : 'neutro'}>
                          {prazoDaConta(dias, conta.fluxo)}
                        </Selo>
                      </div>
                    </div>
                    <ValorLancamento tipo={conta.fluxo === 'entrada' ? 'income' : 'expense'} valor={conta.valor} className="text-[0.98rem]" />
                  </li>
                );
              })}
            </ul>
          ) : (
            <EstadoVazio
              compacto
              icone="calendario"
              titulo="Nada vencendo nos próximos dias"
              texto="Cadastre as contas fixas e o salário para ver tudo num lugar só e ser avisado antes do vencimento."
              acao={
                <BotaoLink href={`${base}/dividas?novo=conta-fixa`} tamanho="sm" variante="fantasma" icone={CalendarDays}>
                  Cadastrar conta fixa
                </BotaoLink>
              }
            />
          )}
        </Cartao>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Cartao como="section" aria-labelledby="titulo-metas">
          <CartaoCabecalho
            id="titulo-metas"
            titulo="Metas"
            descricao="Quanto falta e quanto guardar por mês."
            acao={<LinkVerTudo href={`${base}/metas`}>Ver metas</LinkVerTudo>}
          />
          {dados.metas.length > 0 ? (
            <ul className="mt-5 space-y-5">
              {dados.metas.slice(0, 3).map((meta) => {
                const percentual = meta.alvo > 0 ? Math.min(100, Math.round((meta.atual / meta.alvo) * 100)) : 0;
                return (
                  <li key={meta.id} className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{meta.nome}</p>
                        <p className="text-[0.88rem] text-[var(--text-secondary)]">
                          {formatarMoeda(meta.atual)} de {formatarMoeda(meta.alvo)}
                        </p>
                      </div>
                      <span className="shrink-0 text-[0.95rem] font-bold tabular-nums text-[var(--primary-strong)]">{percentual}%</span>
                    </div>
                    <div
                      className="cj-barra"
                      role="progressbar"
                      aria-label={`Progresso da meta ${meta.nome}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percentual}
                    >
                      <span style={{ width: `${percentual}%`, background: percentual >= 100 ? 'var(--success-icon)' : undefined }} />
                    </div>
                    <p className="text-[0.85rem] text-[var(--text-muted)]">{aporteTexto(meta)}</p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EstadoVazio
              compacto
              icone="meta"
              titulo="Sem metas por enquanto"
              texto="Diga quanto quer juntar e até quando. O app calcula quanto guardar por mês."
              acao={
                <BotaoLink href={`${base}/metas?nova=1`} tamanho="sm" variante="fantasma" icone={Target}>
                  Criar uma meta
                </BotaoLink>
              }
            />
          )}
        </Cartao>

        <Cartao como="section" aria-labelledby="titulo-ultimos">
          <CartaoCabecalho id="titulo-ultimos" titulo="Últimos lançamentos" acao={<LinkVerTudo href={`${base}/lancamentos`}>Ver todos</LinkVerTudo>} />
          {dados.ultimos.length > 0 ? (
            <ul className="mt-3 divide-y divide-[var(--border-default)]">
              {dados.ultimos.slice(0, 6).map((lancamento) => {
                const tipo = tipoTela(lancamento.tipo);
                return (
                  <li key={lancamento.id} className="flex items-center gap-3 py-3">
                    <IconeLancamento lancamento={{ categoria: lancamento.categoria, tipo }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{lancamento.descricao || lancamento.categoria}</p>
                      <p className="truncate text-[0.88rem] text-[var(--text-secondary)]">
                        {[lancamento.categoria, lancamento.carteira, formatarData(lancamento.data, 'diaMes')].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <ValorLancamento tipo={tipo} valor={lancamento.valor} className="text-[0.98rem]" />
                      {lancamento.status === 'PENDING' ? <Selo tom="amarelo">Pendente</Selo> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EstadoVazio
              compacto
              icone="lancamento"
              titulo="Nenhum lançamento ainda"
              texto="Anote o primeiro gasto, mande um áudio no WhatsApp ou importe o extrato do banco."
              acao={
                <BotaoLink href={hrefNovo} tamanho="sm" icone={Plus}>
                  Novo lançamento
                </BotaoLink>
              }
            />
          )}
        </Cartao>
      </div>
    </div>
  );
}

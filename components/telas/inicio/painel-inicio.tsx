'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays, Plus, RefreshCcw, Scale, Target, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { KPI } from '@/components/ui/kpi';
import { Selo } from '@/components/ui/selo';
import type { ContaProxima, DadosInicio, MetaTela } from '@/components/telas/tipos';
import { diasAte, formatarData, formatarMoeda, paraData, textoPrazo } from '@/components/telas/formatos';
import { GraficoCategorias } from './grafico-categorias';
import { IconeLancamento, ValorLancamento } from '@/components/telas/lancamentos/valor-lancamento';

/* Início do app: saldo, entradas e saídas do mês, gastos por categoria, próximas contas, metas e últimos lançamentos.
   Componente de apresentação: recebe tudo por props (o app real e o /demo usam o mesmo). */

export type PainelInicioProps = {
  /** Raiz das rotas para os links (/app ou /demo). */
  base: string;
  dados: DadosInicio | null;
  carregando?: boolean;
  erro?: string | null;
  aoTentarDeNovo?: () => void;
};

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

function seloDaConta(conta: ContaProxima) {
  const dias = diasAte(conta.data);
  if (conta.status === 'PAID' || conta.status === 'RECEIVED') {
    return <Selo tom="verde">{conta.status === 'PAID' ? 'Paga' : 'Recebida'}</Selo>;
  }
  if (conta.status === 'OVERDUE' || (dias !== null && dias < 0)) return <Selo tom="vermelho">{textoPrazo(dias) || 'Vencida'}</Selo>;
  if (dias !== null && dias <= 3) return <Selo tom="amarelo">{textoPrazo(dias)}</Selo>;
  return <Selo tom="neutro">{textoPrazo(dias)}</Selo>;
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

function ProgressoMeta({ meta }: { meta: MetaTela }) {
  const percentual = meta.alvo > 0 ? Math.min(100, Math.round((meta.atual / meta.alvo) * 100)) : 0;
  return (
    <li className="space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{meta.nome}</p>
          <p className="text-[0.88rem] text-[var(--text-secondary)]">
            {formatarMoeda(meta.atual)} de {formatarMoeda(meta.alvo)}
            {meta.prazo ? ` · até ${formatarData(meta.prazo, 'diaMes')}` : ''}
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
    </li>
  );
}

function tomAlerta(tom: DadosInicio['alertas'][number]['tom']) {
  if (tom === 'danger') return 'erro' as const;
  if (tom === 'warning') return 'atencao' as const;
  if (tom === 'success') return 'sucesso' as const;
  return 'info' as const;
}

export function PainelInicio({ base, dados, carregando, erro, aoTentarDeNovo }: PainelInicioProps) {
  const hrefNovo = `${base}/lancamentos?novo=1`;

  if (!dados) {
    return (
      <div className="space-y-6">
        <CabecalhoPagina eyebrow="Resumo do mês" titulo="Início" />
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
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[0, 1, 2, 3].map((item) => (
                <Esqueleto key={item} className="h-[132px]" />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
              <Esqueleto className="h-[300px]" />
              <Esqueleto className="h-[300px]" />
            </div>
          </div>
        )}
      </div>
    );
  }

  const primeiroNome = dados.nome.split(' ')[0] || dados.nome;
  const variacao = dados.variacaoSaidas;
  const notaSaidas =
    typeof variacao === 'number' && Number.isFinite(variacao)
      ? `${variacao > 0 ? 'Subiu' : variacao < 0 ? 'Caiu' : 'Igual'} ${variacao === 0 ? '' : `${Math.abs(Math.round(variacao))}% `}${
          dados.rotuloComparacao ? `em relação ${contraiA(dados.rotuloComparacao)}` : 'em relação ao período anterior'
        }`
      : 'Despesas confirmadas no mês';

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow={`Resumo de ${dados.periodoRotulo}`}
        titulo={`Olá, ${primeiroNome}`}
        descricao="Veja como está o mês e o que vence nos próximos dias."
        acoes={
          <BotaoLink href={hrefNovo} icone={Plus} tamanho="sm">
            Novo lançamento
          </BotaoLink>
        }
      />

      {carregando ? (
        <p className="sr-only" role="status">
          Atualizando os números...
        </p>
      ) : null}
      {erro ? <Aviso tom="erro">{erro}</Aviso> : null}

      {dados.alertas.slice(0, 2).map((alerta) => (
        <Aviso key={alerta.id} tom={tomAlerta(alerta.tom)} titulo={alerta.titulo}>
          {alerta.mensagem}
        </Aviso>
      ))}

      <section aria-label="Números do mês" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPI rotulo="Saldo atual" valor={formatarMoeda(dados.saldoAtual)} tom="azul" icone={Wallet} nota="Somando todas as carteiras" />
        <KPI
          rotulo="Entradas do mês"
          valor={formatarMoeda(dados.entradasMes)}
          tom="positivo"
          icone={ArrowUpRight}
          nota="Receitas confirmadas"
        />
        <KPI rotulo="Saídas do mês" valor={formatarMoeda(dados.saidasMes)} tom="negativo" icone={ArrowDownRight} nota={notaSaidas} />
        <KPI
          rotulo="Sobrou no mês"
          valor={formatarMoeda(dados.resultadoMes)}
          tom={dados.resultadoMes >= 0 ? 'positivo' : 'negativo'}
          icone={Scale}
          nota={dados.resultadoMes >= 0 ? 'Entradas menos saídas' : 'As saídas passaram as entradas'}
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Cartao como="section" aria-labelledby="titulo-categorias">
          <CartaoCabecalho
            id="titulo-categorias"
            titulo="Gastos por categoria"
            descricao={`Para onde foi o dinheiro em ${dados.periodoRotulo}.`}
            acao={<LinkVerTudo href={`${base}/relatorios`}>Relatórios</LinkVerTudo>}
          />
          <div className="mt-5">
            {dados.categorias.some((item) => item.valor > 0) ? (
              <GraficoCategorias categorias={dados.categorias} />
            ) : (
              <EstadoVazio
                compacto
                icone="categoria"
                titulo="Nenhum gasto neste mês ainda"
                texto="Quando você registrar as saídas, o gráfico mostra o peso de cada categoria."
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
            titulo="Próximas contas"
            descricao="O que vence e o que entra nos próximos dias."
            acao={<LinkVerTudo href={`${base}/contas`}>Calendário</LinkVerTudo>}
          />
          {dados.proximasContas.length > 0 ? (
            <ul className="mt-4 divide-y divide-[var(--border-default)]">
              {dados.proximasContas.slice(0, 5).map((conta) => (
                <li key={conta.id} className="flex items-center gap-3 py-3">
                  <DataEmBloco data={conta.data} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{conta.titulo}</p>
                    <div className="mt-1">{seloDaConta(conta)}</div>
                  </div>
                  {typeof conta.valor === 'number' ? (
                    <ValorLancamento
                      tipo={conta.fluxo === 'in' ? 'income' : conta.fluxo === 'out' ? 'expense' : 'transfer'}
                      valor={conta.valor}
                      className="text-[0.98rem]"
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <EstadoVazio
              compacto
              icone="calendario"
              titulo="Nada vencendo por agora"
              texto="Cadastre contas fixas e recebimentos para ver tudo num lugar só."
              acao={
                <BotaoLink href={`${base}/contas`} tamanho="sm" variante="fantasma" icone={CalendarDays}>
                  Abrir calendário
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
            descricao="Quanto já foi guardado em cada objetivo."
            acao={<LinkVerTudo href={`${base}/metas`}>Ver metas</LinkVerTudo>}
          />
          {dados.metas.length > 0 ? (
            <ul className="mt-5 space-y-5">
              {dados.metas.slice(0, 3).map((meta) => (
                <ProgressoMeta key={meta.id} meta={meta} />
              ))}
            </ul>
          ) : (
            <EstadoVazio
              compacto
              icone="meta"
              titulo="Sem metas por enquanto"
              texto="Uma reserva de emergência ou uma viagem: defina o valor e acompanhe aqui."
              acao={
                <BotaoLink href={`${base}/metas`} tamanho="sm" variante="fantasma" icone={Target}>
                  Criar uma meta
                </BotaoLink>
              }
            />
          )}
        </Cartao>

        <Cartao como="section" aria-labelledby="titulo-ultimos">
          <CartaoCabecalho
            id="titulo-ultimos"
            titulo="Últimos lançamentos"
            acao={<LinkVerTudo href={`${base}/lancamentos`}>Ver todos</LinkVerTudo>}
          />
          {dados.ultimosLancamentos.length > 0 ? (
            <ul className="mt-3 divide-y divide-[var(--border-default)]">
              {dados.ultimosLancamentos.slice(0, 5).map((lancamento) => (
                <li key={lancamento.id} className="flex items-center gap-3 py-3">
                  <IconeLancamento lancamento={lancamento} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{lancamento.descricao || lancamento.categoria}</p>
                    <p className="text-[0.88rem] text-[var(--text-secondary)]">
                      {lancamento.categoria} · {formatarData(lancamento.data, 'diaMes')}
                    </p>
                  </div>
                  <ValorLancamento tipo={lancamento.tipo} valor={lancamento.valor} className="text-[0.98rem]" />
                </li>
              ))}
            </ul>
          ) : (
            <EstadoVazio
              compacto
              icone="lancamento"
              titulo="Nenhum lançamento ainda"
              texto="Anote o primeiro gasto ou recebimento do mês."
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

/** "o mês passado" vira "ao mês passado", "a semana passada" vira "à semana passada", "novembro" vira "a novembro". */
function contraiA(rotulo: string) {
  const r = rotulo.trim();
  if (/^o\s/i.test(r)) return `ao ${r.slice(2)}`;
  if (/^os\s/i.test(r)) return `aos ${r.slice(3)}`;
  if (/^a\s/i.test(r)) return `à ${r.slice(2)}`;
  if (/^as\s/i.test(r)) return `às ${r.slice(3)}`;
  return `a ${r}`;
}

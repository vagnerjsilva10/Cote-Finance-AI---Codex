'use client';

import * as React from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RefreshCcw,
  Scale,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoIcone, BotaoLink } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { KPI } from '@/components/ui/kpi';
import { Selo } from '@/components/ui/selo';
import type {
  FinancialCalendarDayGroup,
  FinancialCalendarOccurrence,
  FinancialCalendarSnapshot,
} from '@/lib/financial-calendar/types';
import { formatarMoeda } from '@/components/telas/formatos';
import { ValorLancamento } from '@/components/telas/lancamentos/valor-lancamento';

/* Contas e calendário: o mês das contas a pagar e a receber (mesmo FinancialCalendarSnapshot de
   /api/financial-calendar/month), com resumo, calendário e a lista do dia. Componente de apresentação. */

export type TelaContasProps = {
  plano: 'FREE' | 'PRO' | 'PREMIUM';
  /** Qualquer dia do mês exibido. */
  mes: Date;
  snapshot: FinancialCalendarSnapshot | null;
  carregando?: boolean;
  erro?: string | null;
  aoTentarDeNovo?: () => void;
  aoMudarMes: (direcao: -1 | 1) => void;
  aoHoje: () => void;
  aoNovo?: (data: string) => void;
  aoEditar?: (evento: FinancialCalendarOccurrence) => void;
  aoMarcar?: (evento: FinancialCalendarOccurrence, acao: 'paid' | 'received') => void | Promise<void>;
  aoExcluir?: (evento: FinancialCalendarOccurrence) => void | Promise<void>;
  /** id do evento com ação em andamento. */
  pendenteId?: string | null;
  mensagem?: string | null;
  hrefAssinatura: string;
  avisoTopo?: React.ReactNode;
};

const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function chaveLocal(data: Date) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
}

function dataDaChave(chave: string) {
  const [ano, mes, dia] = chave.slice(0, 10).split('-').map(Number);
  return new Date(ano, (mes || 1) - 1, dia || 1);
}

function rotuloStatus(evento: FinancialCalendarOccurrence) {
  if (evento.status === 'PAID') return <Selo tom="verde">Pago</Selo>;
  if (evento.status === 'RECEIVED') return <Selo tom="verde">Recebido</Selo>;
  if (evento.status === 'CANCELED') return <Selo tom="neutro">Cancelado</Selo>;
  if (evento.status === 'OVERDUE' || evento.isOverdue) return <Selo tom="vermelho">Vencido</Selo>;
  return <Selo tom="amarelo">Pendente</Selo>;
}

function textoDia(chave: string) {
  const texto = dataDaChave(chave).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

type Celula = { chave: string; dia: number; doMes: boolean; grupo: FinancialCalendarDayGroup | null };

function montarCelulas(mes: Date, snapshot: FinancialCalendarSnapshot | null): Celula[] {
  const inicioMes = new Date(mes.getFullYear(), mes.getMonth(), 1);
  const inicioGrade = new Date(inicioMes);
  inicioGrade.setDate(1 - inicioMes.getDay());
  const fimMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0);
  const semanas = Math.ceil((inicioMes.getDay() + fimMes.getDate()) / 7);
  const grupos = new Map((snapshot?.groupedByDay || []).map((grupo) => [grupo.date.slice(0, 10), grupo]));
  return Array.from({ length: semanas * 7 }, (_, indice) => {
    const data = new Date(inicioGrade);
    data.setDate(inicioGrade.getDate() + indice);
    const chave = chaveLocal(data);
    return { chave, dia: data.getDate(), doMes: data.getMonth() === mes.getMonth(), grupo: grupos.get(chave) ?? null };
  });
}

function LinhaEvento({
  evento,
  pendente,
  aoEditar,
  aoMarcar,
  aoExcluir,
  mostrarData,
}: {
  evento: FinancialCalendarOccurrence;
  pendente: boolean;
  aoEditar?: TelaContasProps['aoEditar'];
  aoMarcar?: TelaContasProps['aoMarcar'];
  aoExcluir?: TelaContasProps['aoExcluir'];
  mostrarData?: boolean;
}) {
  const podeBaixar = evento.status === 'PENDING' || evento.status === 'OVERDUE';
  return (
    <li className="py-3.5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full',
            evento.flow === 'in'
              ? 'bg-[color:var(--success-bg)] text-[var(--success)]'
              : evento.flow === 'out'
                ? 'bg-[color:var(--danger-bg)] text-[var(--danger)]'
                : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
          )}
        >
          {evento.flow === 'in' ? <ArrowUpRight size={18} /> : evento.flow === 'out' ? <ArrowDownRight size={18} /> : <CalendarCheck size={18} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug">{evento.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.88rem] text-[var(--text-secondary)]">
            {rotuloStatus(evento)}
            {mostrarData ? <span>{textoDia(evento.date)}</span> : null}
            {evento.category ? <span>{evento.category}</span> : null}
            {evento.isRecurring ? <span>Repete</span> : null}
          </div>
        </div>
        {typeof evento.amount === 'number' ? (
          <ValorLancamento
            tipo={evento.flow === 'in' ? 'income' : evento.flow === 'out' ? 'expense' : 'transfer'}
            valor={evento.amount}
            className="pt-0.5"
          />
        ) : null}
      </div>
      {(podeBaixar && aoMarcar) || (evento.isManual && (aoEditar || aoExcluir)) ? (
        <div className="mt-2 flex flex-wrap items-center gap-1 pl-[52px]">
          {podeBaixar && aoMarcar && evento.flow !== 'neutral' ? (
            <Botao
              variante="fantasma"
              tamanho="sm"
              icone={Check}
              carregando={pendente}
              onClick={() => void aoMarcar(evento, evento.flow === 'in' ? 'received' : 'paid')}
            >
              {evento.flow === 'in' ? 'Marcar como recebido' : 'Marcar como pago'}
            </Botao>
          ) : null}
          {evento.isManual && aoEditar ? (
            <BotaoIcone icone={Pencil} rotulo={`Editar ${evento.title}`} onClick={() => aoEditar(evento)} disabled={pendente} />
          ) : null}
          {evento.isManual && aoExcluir ? (
            <BotaoIcone
              icone={Trash2}
              rotulo={evento.isRecurring ? `Cancelar ${evento.title} neste dia` : `Excluir ${evento.title}`}
              onClick={() => void aoExcluir(evento)}
              disabled={pendente}
              className="hover:text-[var(--danger)]"
            />
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function TelaContas({
  plano,
  mes,
  snapshot,
  carregando,
  erro,
  aoTentarDeNovo,
  aoMudarMes,
  aoHoje,
  aoNovo,
  aoEditar,
  aoMarcar,
  aoExcluir,
  pendenteId,
  mensagem,
  hrefAssinatura,
  avisoTopo,
}: TelaContasProps) {
  const [diaSelecionado, setDiaSelecionado] = React.useState<string | null>(null);
  const hojeChave = chaveLocal(new Date());
  const tituloMes = mes.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const tituloMesMaiusculo = tituloMes.charAt(0).toUpperCase() + tituloMes.slice(1);

  React.useEffect(() => {
    setDiaSelecionado(null);
  }, [mes]);

  const celulas = React.useMemo(() => montarCelulas(mes, snapshot), [mes, snapshot]);

  const eventosDoDia = React.useMemo(() => {
    if (!diaSelecionado || !snapshot) return [];
    return snapshot.events.filter((evento) => evento.date.slice(0, 10) === diaSelecionado);
  }, [diaSelecionado, snapshot]);

  const proximos = React.useMemo(() => {
    if (!snapshot) return [];
    const pendentes = snapshot.events
      .filter((evento) => evento.status === 'PENDING' || evento.status === 'OVERDUE')
      .sort((a, b) => a.date.localeCompare(b.date));
    const vencidos = pendentes.filter((evento) => evento.date.slice(0, 10) < hojeChave);
    const futuros = pendentes.filter((evento) => evento.date.slice(0, 10) >= hojeChave);
    return [...vencidos, ...futuros].slice(0, 8);
  }, [hojeChave, snapshot]);

  if (plano === 'FREE') {
    return (
      <div className="space-y-6">
        <CabecalhoPagina eyebrow="Recurso do plano Pro" titulo="Contas e calendário" descricao="Veja o mês inteiro: o que vence, o que entra e quanto deve sobrar." />
        {avisoTopo}
        <Cartao espaco="lg">
          <EstadoVazio
            foto="aposentados"
            titulo="Nunca mais esqueça um vencimento"
            texto="No Pro, o calendário junta contas fixas, faturas, parcelas e recebimentos, avisa o que está perto de vencer e mostra o saldo previsto de cada dia."
            acao={
              <BotaoLink href={hrefAssinatura} seta>
                Conhecer o Pro
              </BotaoLink>
            }
          />
        </Cartao>
      </div>
    );
  }

  const resumo = snapshot?.summary;
  const listaLateral = diaSelecionado ? eventosDoDia : proximos;

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow="A pagar e a receber"
        titulo="Contas e calendário"
        descricao="O que vence, o que entra e quanto deve sobrar no mês."
        acoes={
          aoNovo ? (
            <Botao tamanho="sm" icone={Plus} onClick={() => aoNovo(diaSelecionado || chaveLocal(new Date()))}>
              Nova conta ou lembrete
            </Botao>
          ) : null
        }
      />

      {avisoTopo}
      {mensagem ? <Aviso tom="sucesso">{mensagem}</Aviso> : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <BotaoIcone icone={ChevronLeft} rotulo="Mês anterior" onClick={() => aoMudarMes(-1)} />
          <h2 className="min-w-[11rem] text-center text-[1.2rem] font-bold tracking-[-0.02em]" aria-live="polite">
            {tituloMesMaiusculo}
          </h2>
          <BotaoIcone icone={ChevronRight} rotulo="Próximo mês" onClick={() => aoMudarMes(1)} />
        </div>
        <Botao variante="fantasma" tamanho="sm" onClick={aoHoje}>
          Ir para hoje
        </Botao>
      </div>

      {erro ? (
        <Aviso
          tom="erro"
          titulo="Não foi possível carregar o calendário"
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

      <section aria-label="Resumo do mês" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPI rotulo="A receber" valor={formatarMoeda(resumo?.totalExpectedInflow ?? 0)} tom="positivo" icone={ArrowUpRight} nota="Entradas previstas no mês" />
        <KPI rotulo="A pagar" valor={formatarMoeda(resumo?.totalExpectedOutflow ?? 0)} tom="negativo" icone={ArrowDownRight} nota="Contas e parcelas do mês" />
        <KPI
          rotulo="Saldo previsto"
          valor={formatarMoeda(resumo?.projectedBalance ?? 0)}
          tom={(resumo?.projectedBalance ?? 0) >= 0 ? 'azul' : 'negativo'}
          icone={Scale}
          nota="No fim do mês, se tudo se confirmar"
        />
        <KPI
          rotulo="Vencidas"
          valor={String(resumo?.overdueCount ?? 0)}
          tom={(resumo?.overdueCount ?? 0) > 0 ? 'negativo' : 'neutro'}
          icone={AlertTriangle}
          nota={(resumo?.overdueCount ?? 0) > 0 ? 'Precisam de atenção' : 'Nada atrasado'}
        />
      </section>

      {(snapshot?.alerts || []).slice(0, 2).map((alerta) => (
        <Aviso key={alerta.id} tom={alerta.severity === 'critical' ? 'erro' : alerta.severity === 'warning' ? 'atencao' : 'info'} titulo={alerta.title}>
          {alerta.message}
        </Aviso>
      ))}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Cartao como="section" aria-labelledby="titulo-calendario" espaco="sm" className="sm:p-5">
          <h2 id="titulo-calendario" className="sr-only">
            Calendário de {tituloMes}
          </h2>
          <div className="grid grid-cols-7 gap-1 text-center" aria-hidden="true">
            {DIAS_SEMANA.map((dia) => (
              <span key={dia} className="pb-2 text-[0.78rem] font-semibold text-[var(--text-muted)]">
                {dia}
              </span>
            ))}
          </div>
          <div className={cn('grid grid-cols-7 gap-1', carregando && 'opacity-60')}>
            {celulas.map((celula) => {
              const grupo = celula.grupo;
              const quantidade = grupo?.events.length ?? 0;
              const temVencido = (grupo?.overdueCount ?? 0) > 0;
              const selecionado = diaSelecionado === celula.chave;
              const hoje = celula.chave === hojeChave;
              const descricao = [
                textoDia(celula.chave),
                quantidade ? `${quantidade} ${quantidade === 1 ? 'item' : 'itens'}` : 'sem contas',
                grupo?.outflow ? `${formatarMoeda(grupo.outflow)} a pagar` : '',
                grupo?.inflow ? `${formatarMoeda(grupo.inflow)} a receber` : '',
                temVencido ? 'com conta vencida' : '',
              ]
                .filter(Boolean)
                .join(', ');
              return (
                <button
                  key={celula.chave}
                  type="button"
                  aria-label={descricao}
                  aria-pressed={selecionado}
                  onClick={() => setDiaSelecionado(selecionado ? null : celula.chave)}
                  className={cn(
                    'relative flex min-h-[52px] flex-col items-center justify-start rounded-[12px] border px-1 py-1.5 text-[0.9rem] transition sm:min-h-[72px] sm:items-start sm:px-2',
                    celula.doMes ? 'bg-[var(--bg-surface)]' : 'bg-[var(--bg-tertiary)] text-[var(--text-muted)]',
                    selecionado
                      ? 'border-[var(--primary)] bg-[color:var(--primary-soft)]'
                      : 'border-[var(--border-default)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
                  )}
                >
                  <span
                    className={cn(
                      'flex size-7 items-center justify-center rounded-full font-semibold',
                      hoje && 'bg-[var(--primary)] text-[var(--text-on-primary)]'
                    )}
                  >
                    {celula.dia}
                  </span>
                  {quantidade > 0 ? (
                    <span className="mt-auto flex items-center gap-1" aria-hidden="true">
                      {grupo?.inflow ? <span className="size-2 rounded-full bg-[var(--success-icon)]" /> : null}
                      {grupo?.outflow ? <span className="size-2 rounded-full bg-[var(--danger-icon)]" /> : null}
                      {!grupo?.inflow && !grupo?.outflow ? <span className="size-2 rounded-full bg-[var(--primary)]" /> : null}
                      <span className="hidden text-[0.72rem] font-semibold text-[var(--text-secondary)] sm:inline">
                        {temVencido ? 'vencida' : quantidade > 1 ? `${quantidade} itens` : ''}
                      </span>
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[0.85rem] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[var(--success-icon)]" aria-hidden="true" /> A receber
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[var(--danger-icon)]" aria-hidden="true" /> A pagar
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[var(--primary)]" aria-hidden="true" /> Lembrete
            </span>
          </div>
        </Cartao>

        <Cartao como="section" aria-labelledby="titulo-lista-contas">
          <CartaoCabecalho
            id="titulo-lista-contas"
            titulo={diaSelecionado ? textoDia(diaSelecionado) : 'Próximos vencimentos'}
            descricao={diaSelecionado ? 'Tudo o que está marcado para este dia.' : 'Vencidas primeiro, depois as próximas do mês.'}
            acao={
              diaSelecionado ? (
                <Botao variante="texto" tamanho="sm" onClick={() => setDiaSelecionado(null)}>
                  Ver próximos
                </Botao>
              ) : null
            }
          />
          {carregando && !snapshot ? (
            <div className="mt-4 space-y-3" aria-hidden="true">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-14 animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-card-skeleton-bg)]" />
              ))}
            </div>
          ) : listaLateral.length > 0 ? (
            <ul className="mt-2 divide-y divide-[var(--border-default)]">
              {listaLateral.map((evento) => (
                <LinhaEvento
                  key={evento.id}
                  evento={evento}
                  pendente={pendenteId === evento.id}
                  aoEditar={aoEditar}
                  aoMarcar={aoMarcar}
                  aoExcluir={aoExcluir}
                  mostrarData={!diaSelecionado}
                />
              ))}
            </ul>
          ) : (
            <EstadoVazio
              compacto
              foto="aposentados"
              titulo={diaSelecionado ? 'Nada marcado neste dia' : 'Nenhuma conta pendente neste mês'}
              texto="Cadastre contas fixas, faturas e recebimentos para receber lembretes."
              acao={
                aoNovo ? (
                  <Botao variante="fantasma" tamanho="sm" icone={Plus} onClick={() => aoNovo(diaSelecionado || chaveLocal(new Date()))}>
                    Nova conta ou lembrete
                  </Botao>
                ) : null
              }
            />
          )}
        </Cartao>
      </div>
    </div>
  );
}

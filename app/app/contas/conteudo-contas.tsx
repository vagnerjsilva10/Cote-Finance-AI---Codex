'use client';

import * as React from 'react';
import { TelaContas } from '@/components/telas/contas/tela-contas';
import {
  FinancialCalendarComposer,
  type FinancialCalendarComposerPayload,
  type FinancialCalendarComposerValues,
} from '@/components/financial-calendar/financial-calendar-composer';
import type { FinancialCalendarOccurrence, FinancialCalendarSnapshot } from '@/lib/financial-calendar/types';
import { useSessao } from '@/components/app/sessao/provedor-sessao';

/* Contas e calendário do app: mesmas rotas do calendário antigo (GET /api/financial-calendar/month, POST/PATCH
   /api/financial-calendar, /[id]/paid, /[id]/received, /[id]/cancel e DELETE /[id]). O formulário de criar e editar é o
   mesmo componente do calendário antigo (FinancialCalendarComposer). */

function chaveMes(data: Date) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
}

function valoresDoEvento(evento: FinancialCalendarOccurrence): Partial<FinancialCalendarComposerValues> {
  return {
    title: evento.title,
    description: evento.description || '',
    type: evento.type,
    amount: typeof evento.amount === 'number' ? String(evento.amount) : '',
    category: evento.category || '',
    date: evento.seriesDate.slice(0, 10),
    recurrence: evento.recurrence,
    status: evento.status,
    reminderEnabled: evento.reminderEnabled,
    reminderDaysBefore: String(evento.reminderDaysBefore),
  };
}

export function ConteudoContas() {
  const { obterCabecalhos, workspaceAtivoId, plano, shell } = useSessao();
  const [mes, setMes] = React.useState(() => new Date());
  const [snapshot, setSnapshot] = React.useState<FinancialCalendarSnapshot | null>(null);
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState<string | null>(null);
  const [mensagem, setMensagem] = React.useState<string | null>(null);
  const [pendenteId, setPendenteId] = React.useState<string | null>(null);
  const [versao, setVersao] = React.useState(0);
  const [composerAberto, setComposerAberto] = React.useState(false);
  const [composerData, setComposerData] = React.useState('');
  const [editando, setEditando] = React.useState<FinancialCalendarOccurrence | null>(null);
  const [salvando, setSalvando] = React.useState(false);
  const [erroComposer, setErroComposer] = React.useState<string | null>(null);

  const planoCarregado = Boolean(shell);
  const valoresIniciais = React.useMemo(() => (editando ? valoresDoEvento(editando) : null), [editando]);

  React.useEffect(() => {
    if (!workspaceAtivoId || !planoCarregado) return;
    if (plano === 'FREE') {
      setSnapshot(null);
      setCarregando(false);
      return;
    }
    let ativo = true;
    setCarregando(true);
    setErro(null);
    (async () => {
      const resposta = await fetch(`/api/financial-calendar/month?date=${chaveMes(mes)}`, {
        headers: await obterCabecalhos(false, workspaceAtivoId),
        cache: 'no-store',
      });
      const dados = await resposta.json().catch(() => null);
      if (!resposta.ok) throw new Error(dados?.error || `Falha ao carregar o calendário (HTTP ${resposta.status}).`);
      if (ativo) setSnapshot(dados as FinancialCalendarSnapshot);
    })()
      .catch((falha) => {
        if (ativo) setErro(falha instanceof Error ? falha.message : 'Falha ao carregar o calendário.');
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [mes, obterCabecalhos, plano, planoCarregado, versao, workspaceAtivoId]);

  React.useEffect(() => {
    if (!mensagem) return;
    const temporizador = window.setTimeout(() => setMensagem(null), 4000);
    return () => window.clearTimeout(temporizador);
  }, [mensagem]);

  const aoMarcar = async (evento: FinancialCalendarOccurrence, acao: 'paid' | 'received') => {
    setPendenteId(evento.id);
    setErro(null);
    try {
      const resposta = await fetch(`/api/financial-calendar/${evento.eventId}/${acao}`, {
        method: 'POST',
        headers: await obterCabecalhos(true, workspaceAtivoId),
        body: JSON.stringify({ occurrenceDate: evento.date.slice(0, 10) }),
      });
      const dados = await resposta.json().catch(() => null);
      if (!resposta.ok) throw new Error(dados?.error || `Falha ao atualizar (HTTP ${resposta.status}).`);
      setMensagem(acao === 'paid' ? 'Marcado como pago.' : 'Marcado como recebido.');
      setVersao((atual) => atual + 1);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Falha ao atualizar o status.');
    } finally {
      setPendenteId(null);
    }
  };

  const aoExcluir = async (evento: FinancialCalendarOccurrence) => {
    const confirmado = window.confirm(
      evento.isRecurring ? `Cancelar "${evento.title}" só neste dia?` : `Excluir "${evento.title}" do calendário?`
    );
    if (!confirmado) return;
    setPendenteId(evento.id);
    setErro(null);
    try {
      const resposta = await fetch(
        evento.isRecurring ? `/api/financial-calendar/${evento.eventId}/cancel` : `/api/financial-calendar/${evento.eventId}`,
        {
          method: evento.isRecurring ? 'POST' : 'DELETE',
          headers: await obterCabecalhos(true, workspaceAtivoId),
          body: evento.isRecurring ? JSON.stringify({ occurrenceDate: evento.date.slice(0, 10) }) : undefined,
        }
      );
      const dados = await resposta.json().catch(() => null);
      if (!resposta.ok) throw new Error(dados?.error || `Falha ao remover (HTTP ${resposta.status}).`);
      setMensagem(evento.isRecurring ? 'Cancelado neste dia.' : 'Removido do calendário.');
      setVersao((atual) => atual + 1);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Falha ao remover.');
    } finally {
      setPendenteId(null);
    }
  };

  const salvarComposer = async (dados: FinancialCalendarComposerPayload) => {
    setSalvando(true);
    setErroComposer(null);
    try {
      const resposta = await fetch(editando ? `/api/financial-calendar/${editando.eventId}` : '/api/financial-calendar', {
        method: editando ? 'PATCH' : 'POST',
        headers: await obterCabecalhos(true, workspaceAtivoId),
        body: JSON.stringify({
          title: dados.title,
          description: dados.description,
          type: dados.type,
          amount: dados.amount ? Number(dados.amount) : null,
          category: dados.category,
          date: dados.date,
          recurrence: dados.recurrence,
          isRecurring: dados.recurrence !== 'NONE',
          status: dados.status,
          reminderEnabled: dados.reminderEnabled,
          reminderDaysBefore: dados.reminderEnabled ? Number(dados.reminderDaysBefore || 0) : 0,
        }),
      });
      const resultado = await resposta.json().catch(() => null);
      if (!resposta.ok) throw new Error(resultado?.error || `Falha ao salvar (HTTP ${resposta.status}).`);
      setComposerAberto(false);
      setMensagem(editando ? 'Alterações salvas.' : 'Adicionado ao calendário.');
      setEditando(null);
      setVersao((atual) => atual + 1);
    } catch (falha) {
      setErroComposer(falha instanceof Error ? falha.message : 'Falha ao salvar.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
      <TelaContas
        plano={plano}
        mes={mes}
        snapshot={snapshot}
        carregando={carregando || !planoCarregado}
        erro={erro}
        aoTentarDeNovo={() => setVersao((atual) => atual + 1)}
        aoMudarMes={(direcao) => setMes((atual) => new Date(atual.getFullYear(), atual.getMonth() + direcao, 1))}
        aoHoje={() => setMes(new Date())}
        aoNovo={(data) => {
          setEditando(null);
          setErroComposer(null);
          setComposerData(data);
          setComposerAberto(true);
        }}
        aoEditar={(evento) => {
          setEditando(evento);
          setErroComposer(null);
          setComposerData(evento.seriesDate.slice(0, 10));
          setComposerAberto(true);
        }}
        aoMarcar={aoMarcar}
        aoExcluir={aoExcluir}
        pendenteId={pendenteId}
        mensagem={mensagem}
        hrefAssinatura="/app/assinatura"
      />
      <FinancialCalendarComposer
        isOpen={composerAberto}
        mode={editando ? 'edit' : 'create'}
        initialDate={composerData}
        initialValues={valoresIniciais}
        isSubmitting={salvando}
        error={erroComposer}
        onClose={() => {
          setComposerAberto(false);
          setEditando(null);
        }}
        onSubmit={(dados) => void salvarComposer(dados)}
      />
    </>
  );
}

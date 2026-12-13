'use client';

import * as React from 'react';
import { CheckCircle2, Flag, Pencil, PiggyBank, Plus, RefreshCcw, Target, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoIcone } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Cartao } from '@/components/ui/cartao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { KPI } from '@/components/ui/kpi';
import { Modal } from '@/components/ui/modal';
import { Selo } from '@/components/ui/selo';
import type { MetaTela } from '@/components/telas/tipos';
import { diasAte, formatarData, formatarMoeda } from '@/components/telas/formatos';
import { FormMeta, type DadosFormMeta } from './form-meta';

/* Metas: quanto juntar, até quando e quanto já foi guardado. Componente de apresentação: o app grava em /api/goals e
   o /demo só mexe na memória da aba. */

export type TelaMetasProps = {
  metas: MetaTela[];
  carregando?: boolean;
  erro?: string | null;
  aoTentarDeNovo?: () => void;
  aoSalvar: (dados: DadosFormMeta, editando: MetaTela | null) => Promise<void>;
  aoExcluir: (meta: MetaTela) => Promise<void>;
  avisoTopo?: React.ReactNode;
  /** Abre o formulário de nova meta ao entrar (link "Criar meta" do Início). */
  abrirNova?: boolean;
};

/** Prazo como "AAAA-MM-DD" (a API devolve ISO à meia-noite UTC; o dia certo é o começo do texto). */
function diaDoPrazo(prazo: string | null | undefined) {
  return prazo && /^\d{4}-\d{2}-\d{2}/.test(prazo) ? prazo.slice(0, 10) : null;
}

function mesesAte(prazo: string, hoje = new Date()) {
  const [ano, mes] = prazo.split('-').map(Number);
  return (ano - hoje.getFullYear()) * 12 + (mes - 1 - hoje.getMonth());
}

function textoRitmo(meta: MetaTela, hoje: Date) {
  const falta = Math.max(0, meta.alvo - meta.atual);
  if (falta <= 0) return null;
  const prazo = diaDoPrazo(meta.prazo);
  if (!prazo) return 'Sem prazo definido.';
  const dias = diasAte(prazo, hoje);
  if (dias !== null && dias < 0) return 'O prazo já passou. Ajuste a data ou o valor da meta.';
  const meses = Math.max(1, mesesAte(prazo, hoje));
  return `Guardando ${formatarMoeda(falta / meses)} por mês, você chega lá no prazo.`;
}

function CartaoMeta({
  meta,
  hoje,
  aoEditar,
  aoExcluir,
}: {
  meta: MetaTela;
  hoje: Date;
  aoEditar: () => void;
  aoExcluir: () => void;
}) {
  const percentual = meta.alvo > 0 ? Math.min(100, Math.round((meta.atual / meta.alvo) * 100)) : 0;
  const concluida = meta.alvo > 0 && meta.atual >= meta.alvo;
  const falta = Math.max(0, meta.alvo - meta.atual);
  const prazo = diaDoPrazo(meta.prazo);
  const ritmo = textoRitmo(meta, hoje);

  return (
    <Cartao como="li" className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-full',
            concluida ? 'bg-[color:var(--success-bg)] text-[var(--success)]' : 'bg-[color:var(--primary-soft)] text-[var(--primary-strong)]'
          )}
        >
          {concluida ? <CheckCircle2 size={20} /> : <Target size={20} />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.05rem] font-bold leading-snug tracking-[-0.01em]">{meta.nome}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.88rem] text-[var(--text-secondary)]">
            {concluida ? <Selo tom="verde">Concluída</Selo> : null}
            <span className="inline-flex items-center gap-1">
              <Flag size={14} aria-hidden="true" />
              {prazo ? `Até ${formatarData(prazo, 'longa')}` : 'Sem prazo'}
            </span>
          </div>
        </div>
        <div className="-mr-2 -mt-2 flex shrink-0">
          <BotaoIcone icone={Pencil} rotulo={`Editar ${meta.nome}`} onClick={aoEditar} />
          <BotaoIcone icone={Trash2} rotulo={`Excluir ${meta.nome}`} onClick={aoExcluir} className="hover:text-[var(--danger)]" />
        </div>
      </div>

      <div>
        <div className="flex items-end justify-between gap-3">
          <p className="num text-[1.4rem] font-bold tabular-nums tracking-[-0.02em]">{formatarMoeda(meta.atual)}</p>
          <p className="pb-1 text-[0.9rem] text-[var(--text-secondary)]">de {formatarMoeda(meta.alvo)}</p>
        </div>
        <div
          className="cj-barra mt-2"
          role="progressbar"
          aria-label={`Progresso da meta ${meta.nome}`}
          aria-valuenow={percentual}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${percentual}%` }} className={concluida ? 'bg-[var(--success)]' : undefined} />
        </div>
        <p className="mt-2 text-[0.9rem] text-[var(--text-secondary)]">
          {concluida ? 'Meta alcançada.' : `${percentual}% guardado. Faltam ${formatarMoeda(falta)}.`}
        </p>
        {ritmo ? <p className="mt-1 text-[0.9rem] text-[var(--text-secondary)]">{ritmo}</p> : null}
      </div>
    </Cartao>
  );
}

export function TelaMetas({ metas, carregando, erro, aoTentarDeNovo, aoSalvar, aoExcluir, avisoTopo, abrirNova: abrirAoEntrar }: TelaMetasProps) {
  const [formAberto, setFormAberto] = React.useState(false);
  const [editando, setEditando] = React.useState<MetaTela | null>(null);
  const [paraExcluir, setParaExcluir] = React.useState<MetaTela | null>(null);
  const [excluindo, setExcluindo] = React.useState(false);
  const [erroExclusao, setErroExclusao] = React.useState<string | null>(null);
  const [mensagem, setMensagem] = React.useState<string | null>(null);
  const hoje = React.useMemo(() => new Date(), []);

  React.useEffect(() => {
    if (!mensagem) return;
    const temporizador = window.setTimeout(() => setMensagem(null), 4000);
    return () => window.clearTimeout(temporizador);
  }, [mensagem]);

  const resumo = React.useMemo(() => {
    const alvo = metas.reduce((total, meta) => total + meta.alvo, 0);
    const guardado = metas.reduce((total, meta) => total + meta.atual, 0);
    return {
      alvo,
      guardado,
      concluidas: metas.filter((meta) => meta.alvo > 0 && meta.atual >= meta.alvo).length,
      percentual: alvo > 0 ? Math.min(100, Math.round((guardado / alvo) * 100)) : 0,
    };
  }, [metas]);

  const abrirNova = () => {
    setEditando(null);
    setFormAberto(true);
  };

  React.useEffect(() => {
    if (!abrirAoEntrar) return;
    setEditando(null);
    setFormAberto(true);
  }, [abrirAoEntrar]);

  const confirmarExclusao = async () => {
    if (!paraExcluir) return;
    setExcluindo(true);
    setErroExclusao(null);
    try {
      await aoExcluir(paraExcluir);
      setParaExcluir(null);
      setMensagem('Meta excluída.');
    } catch (falha) {
      setErroExclusao(falha instanceof Error ? falha.message : 'Não foi possível excluir agora.');
    } finally {
      setExcluindo(false);
    }
  };

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow="Reserva, viagem, compra planejada"
        titulo="Metas"
        descricao="Quanto você quer juntar, até quando e quanto já guardou."
        acoes={
          <Botao tamanho="sm" icone={Plus} onClick={abrirNova}>
            Nova meta
          </Botao>
        }
      />

      {avisoTopo}
      {mensagem ? <Aviso tom="sucesso">{mensagem}</Aviso> : null}
      {erro ? (
        <Aviso
          tom="erro"
          titulo="Não foi possível carregar suas metas"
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

      <section aria-label="Resumo das metas" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KPI
          rotulo="Metas"
          valor={String(metas.length)}
          icone={Target}
          nota={resumo.concluidas > 0 ? `${resumo.concluidas} ${resumo.concluidas === 1 ? 'concluída' : 'concluídas'}` : 'Nenhuma concluída ainda'}
        />
        <KPI rotulo="Quer juntar" valor={formatarMoeda(resumo.alvo)} tom="azul" icone={Flag} nota="Soma de todas as metas" />
        <KPI
          rotulo="Já guardou"
          valor={formatarMoeda(resumo.guardado)}
          tom="positivo"
          icone={PiggyBank}
          nota={resumo.alvo > 0 ? `${resumo.percentual}% do total` : 'Crie uma meta para acompanhar'}
        />
      </section>

      {carregando && metas.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-hidden="true">
          {[0, 1].map((item) => (
            <div key={item} className="h-56 animate-pulse rounded-[var(--radius-lg)] bg-[var(--surface-card-skeleton-bg)]" />
          ))}
        </div>
      ) : metas.length === 0 ? (
        <Cartao espaco="lg">
          <EstadoVazio
            icone="meta"
            titulo="Nenhuma meta ainda"
            texto="Crie uma meta com valor e prazo para ver quanto falta e quanto guardar por mês."
            acao={
              <Botao icone={Plus} onClick={abrirNova}>
                Criar meta
              </Botao>
            }
          />
        </Cartao>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="Suas metas">
          {metas.map((meta) => (
            <CartaoMeta
              key={meta.id}
              meta={meta}
              hoje={hoje}
              aoEditar={() => {
                setEditando(meta);
                setFormAberto(true);
              }}
              aoExcluir={() => {
                setErroExclusao(null);
                setParaExcluir(meta);
              }}
            />
          ))}
        </ul>
      )}

      <FormMeta
        aberto={formAberto}
        aoFechar={() => {
          setFormAberto(false);
          setEditando(null);
        }}
        inicial={editando}
        aoSalvar={async (dados) => {
          await aoSalvar(dados, editando);
          setMensagem(editando ? 'Meta atualizada.' : 'Meta criada.');
        }}
      />

      <Modal
        aberto={Boolean(paraExcluir)}
        aoFechar={() => (excluindo ? undefined : setParaExcluir(null))}
        titulo="Excluir esta meta?"
        descricao="Ela sai da lista e do Início. O dinheiro guardado não é mexido."
        largura="sm"
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setParaExcluir(null)} disabled={excluindo}>
              Cancelar
            </Botao>
            <Botao variante="perigo" icone={Trash2} carregando={excluindo} onClick={() => void confirmarExclusao()}>
              Excluir meta
            </Botao>
          </>
        }
      >
        {paraExcluir ? (
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] p-4">
            <p className="min-w-0 truncate font-semibold">{paraExcluir.nome}</p>
            <p className="num shrink-0 text-[0.92rem] text-[var(--text-secondary)]">
              {formatarMoeda(paraExcluir.atual)} de {formatarMoeda(paraExcluir.alvo)}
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

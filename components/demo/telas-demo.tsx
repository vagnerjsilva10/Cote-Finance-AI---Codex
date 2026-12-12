'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PainelInicio } from '@/components/telas/inicio/painel-inicio';
import { TelaLancamentos, type PeriodoLancamentos } from '@/components/telas/lancamentos/tela-lancamentos';
import { TelaContas } from '@/components/telas/contas/tela-contas';
import { TelaAssinatura, type AvisoAssinatura } from '@/components/telas/assinatura/tela-assinatura';
import {
  FinancialCalendarComposer,
  type FinancialCalendarComposerPayload,
  type FinancialCalendarComposerValues,
} from '@/components/financial-calendar/financial-calendar-composer';
import type { FinancialCalendarOccurrence } from '@/lib/financial-calendar/types';
import { BotaoLink } from '@/components/ui/botao';
import { Cartao } from '@/components/ui/cartao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { normalizarTexto } from '@/components/telas/categorias';
import { CARTEIRAS_DEMO, filtrarPorPeriodo, montarInicioDemo, montarSnapshotDemo } from '@/lib/demo/dados';
import { SECOES_DEMO, type SecaoDemo } from '@/lib/demo/secoes';
import { useDemo } from './provedor-demo';
import { AvisoDemo } from './aviso-demo';

/* Telas do /demo: as mesmas telas do app (components/telas), alimentadas pelos dados de exemplo do ProvedorDemo. */

export function InicioDemo() {
  const { pronto, lancamentos, metas, carteiras, eventosDoMes } = useDemo();
  const dados = React.useMemo(() => {
    if (!pronto) return null;
    const agora = new Date();
    const esteMes = new Date(agora.getFullYear(), agora.getMonth(), 1);
    const proximoMes = new Date(agora.getFullYear(), agora.getMonth() + 1, 1);
    const saldoInicial = carteiras.reduce((total, carteira) => total + carteira.saldoInicial, 0);
    return montarInicioDemo(lancamentos, [...eventosDoMes(esteMes), ...eventosDoMes(proximoMes)], metas, agora, saldoInicial);
  }, [carteiras, eventosDoMes, lancamentos, metas, pronto]);

  return <PainelInicio base="/demo" dados={dados} carregando={!pronto} />;
}

/** Sugestão de categoria sem IA: só palavras-chave, para a demonstração não chamar a API. */
const PALAVRAS_CATEGORIA: Array<[RegExp, string]> = [
  [/mercado|padaria|feira|ifood|lanche|acougue|hortifruti/, 'Alimentação'],
  [/uber|99|onibus|metro|combustivel|gasolina|estacionamento|pedagio/, 'Transporte'],
  [/farmacia|remedio|medico|consulta|dentista|academia|exame/, 'Saúde'],
  [/curso|escola|faculdade|livro|mensalidade/, 'Educação'],
  [/cinema|restaurante|bar|show|viagem|streaming|presente/, 'Lazer'],
  [/aluguel|condominio|luz|energia|agua|internet|gas|iptu/, 'Moradia'],
  [/salario|pagamento do mes|holerite/, 'Salário'],
  [/freela|projeto|cliente/, 'Freelance'],
  [/reembolso|estorno/, 'Reembolso'],
  [/venda|vendi/, 'Vendas'],
];

async function sugerirCategoriaLocal(descricao: string) {
  const texto = normalizarTexto(descricao);
  const achado = PALAVRAS_CATEGORIA.find(([padrao]) => padrao.test(texto));
  return achado ? achado[1] : null;
}

export function LancamentosDemo() {
  const { pronto, lancamentos, carteiras, salvarLancamento, excluirLancamento } = useDemo();
  const nomesCarteiras = React.useMemo(() => carteiras.map((carteira) => carteira.nome), [carteiras]);
  const router = useRouter();
  const parametros = useSearchParams();
  const [periodo, setPeriodo] = React.useState<PeriodoLancamentos>('this_month');
  const lista = React.useMemo(() => filtrarPorPeriodo(lancamentos, periodo), [lancamentos, periodo]);
  const aoConsumirAbrirNovo = React.useCallback(() => router.replace('/demo/lancamentos', { scroll: false }), [router]);

  return (
    <TelaLancamentos
      lancamentos={lista}
      carregando={!pronto}
      periodo={periodo}
      aoMudarPeriodo={setPeriodo}
      carteiras={nomesCarteiras.length ? nomesCarteiras : CARTEIRAS_DEMO}
      abrirNovo={pronto && parametros.get('novo') === '1'}
      buscaInicial={parametros.get('busca') || undefined}
      aoConsumirAbrirNovo={aoConsumirAbrirNovo}
      hrefAssinatura="/demo/assinatura"
      aoSalvar={async (dados, id) => salvarLancamento(dados, id)}
      aoExcluir={async (id) => excluirLancamento(id)}
      aoSugerirCategoria={sugerirCategoriaLocal}
      avisoTopo={<AvisoDemo />}
    />
  );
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

function chaveLocal(data: Date) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
}

export function ContasDemo() {
  const { pronto, eventosDoMes, marcarEvento, excluirEvento, salvarEvento } = useDemo();
  const [mes, setMes] = React.useState(() => new Date());
  const [mensagem, setMensagem] = React.useState<string | null>(null);
  const [composerAberto, setComposerAberto] = React.useState(false);
  const [composerData, setComposerData] = React.useState(() => chaveLocal(new Date()));
  const [editando, setEditando] = React.useState<FinancialCalendarOccurrence | null>(null);

  const snapshot = React.useMemo(() => (pronto ? montarSnapshotDemo(mes, eventosDoMes(mes)) : null), [eventosDoMes, mes, pronto]);
  const valoresIniciais = React.useMemo(() => (editando ? valoresDoEvento(editando) : null), [editando]);

  React.useEffect(() => {
    if (!mensagem) return;
    const temporizador = window.setTimeout(() => setMensagem(null), 4000);
    return () => window.clearTimeout(temporizador);
  }, [mensagem]);

  const salvarComposer = (dados: FinancialCalendarComposerPayload) => {
    const valor = dados.amount ? Number(dados.amount) : null;
    salvarEvento(
      {
        titulo: dados.title,
        descricao: dados.description,
        tipo: dados.type,
        valor: valor !== null && Number.isFinite(valor) ? valor : null,
        categoria: dados.category,
        data: dados.date,
        recorrencia: dados.recurrence,
        status: dados.status,
      },
      editando
    );
    setMensagem(editando ? 'Alterações salvas na demonstração.' : 'Adicionado ao calendário da demonstração.');
    setComposerAberto(false);
    setEditando(null);
  };

  // O mês depende do relógio do aparelho: só desenha o calendário depois de montar, para o HTML do servidor não
  // divergir do que o navegador calcula.
  if (!pronto) {
    return (
      <div className="space-y-6">
        <CabecalhoPagina eyebrow="A pagar e a receber" titulo="Contas e calendário" descricao="O que vence, o que entra e quanto deve sobrar no mês." />
        <div
          role="status"
          aria-label="Carregando calendário"
          className="h-[420px] animate-pulse rounded-[var(--radius-lg)] bg-[var(--surface-card-skeleton-bg)]"
        />
      </div>
    );
  }

  return (
    <>
      <TelaContas
        plano="PRO"
        mes={mes}
        snapshot={snapshot}
        carregando={!pronto}
        aoMudarMes={(direcao) => setMes((atual) => new Date(atual.getFullYear(), atual.getMonth() + direcao, 1))}
        aoHoje={() => setMes(new Date())}
        aoNovo={(data) => {
          setEditando(null);
          setComposerData(data);
          setComposerAberto(true);
        }}
        aoEditar={(evento) => {
          setEditando(evento);
          setComposerData(evento.date.slice(0, 10));
          setComposerAberto(true);
        }}
        aoMarcar={(evento, acao) => {
          marcarEvento(evento, acao);
          setMensagem(acao === 'paid' ? `${evento.title} marcada como paga.` : `${evento.title} marcada como recebida.`);
        }}
        aoExcluir={(evento) => {
          excluirEvento(evento);
          setMensagem(`${evento.title} removida da demonstração.`);
        }}
        mensagem={mensagem}
        hrefAssinatura="/demo/assinatura"
        avisoTopo={<AvisoDemo />}
      />
      <FinancialCalendarComposer
        isOpen={composerAberto}
        mode={editando ? 'edit' : 'create'}
        initialDate={composerData}
        initialValues={valoresIniciais}
        isSubmitting={false}
        error={null}
        onClose={() => {
          setComposerAberto(false);
          setEditando(null);
        }}
        onSubmit={salvarComposer}
      />
    </>
  );
}

export function AssinaturaDemo() {
  const { pronto, assinatura } = useDemo();
  const router = useRouter();
  const [aviso, setAviso] = React.useState<AvisoAssinatura | null>({
    tom: 'info',
    text: 'Exemplo de uma conta no plano Pro paga por Pix. Na demonstração nenhuma cobrança é feita.',
  });

  return (
    <TelaAssinatura
      resumo={assinatura}
      carregando={!pronto}
      aviso={aviso}
      aoAssinar={() => router.push('/signup')}
      aoCancelar={() =>
        setAviso({
          tom: 'info',
          text: 'Na demonstração nada é cancelado. Na sua conta, você cancela por aqui quando quiser, sem multa.',
        })
      }
    />
  );
}

export function SecaoForaDaDemo({ secao }: { secao: SecaoDemo }) {
  const dados = SECOES_DEMO[secao];
  return (
    <div className="space-y-6">
      <CabecalhoPagina eyebrow={dados.eyebrow} titulo={dados.titulo} descricao={dados.texto} />
      <Cartao espaco="lg">
        <EstadoVazio
          foto={dados.foto}
          titulo="Esta parte fica para a sua conta"
          texto="Esta parte ainda não tem dados de exemplo na demonstração. Crie sua conta grátis para usar com os seus dados."
          acao={
            <div className="flex flex-col gap-3 sm:flex-row">
              <BotaoLink href="/signup" seta>
                Criar conta grátis
              </BotaoLink>
              <BotaoLink href="/demo" variante="fantasma">
                Voltar ao início
              </BotaoLink>
            </div>
          }
        />
      </Cartao>
    </div>
  );
}

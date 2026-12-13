'use client';

import * as React from 'react';
import { CreditCard, ExternalLink, ReceiptText, RefreshCcw } from 'lucide-react';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Modal } from '@/components/ui/modal';
import { Selo, type TomSelo } from '@/components/ui/selo';
import { Tabela } from '@/components/ui/tabela';
import { Check } from 'lucide-react';

/* Minha assinatura: plano, situação, forma de pagamento, cobranças e cancelamento. Componente de apresentação; os
   dados vêm de GET /api/billing/subscription (SubscriptionPanel) ou do /demo. */

export type PagamentoAssinatura = {
  id: string;
  status: string;
  value: number;
  dueDate: string;
  billingType: string;
  invoiceUrl: string | null;
  bankSlipUrl: string | null;
  paymentDate: string | null;
};

export type ResumoAssinatura = {
  workspaceId: string;
  workspaceName: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
  canManage: boolean;
  plan: 'FREE' | 'PRO' | 'PREMIUM';
  subscribedPlan: 'FREE' | 'PRO' | 'PREMIUM';
  planName: string;
  status: string | null;
  statusLabel: string;
  statusMessage: string;
  paid: boolean;
  inTrial: boolean;
  inGracePeriod: boolean;
  validUntil: string | null;
  cancelAtPeriodEnd: boolean;
  provider: string | null;
  billingTypeLabel: string | null;
  interval: 'MONTHLY' | 'ANNUAL' | null;
  priceLabel: string | null;
  lastInvoiceUrl: string | null;
  features: string[];
  payments: PagamentoAssinatura[];
  pendingCheckout: { billingType: string; url: string | null; plan: string; createdAt: string } | null;
  canCancel: boolean;
  canSubscribe: boolean;
  legacyProvider: boolean;
};

export type AvisoAssinatura = { tom: 'success' | 'info' | 'error'; text: string };

const STATUS_PAGAMENTO: Record<string, string> = {
  PENDING: 'A vencer',
  CONFIRMED: 'Confirmada',
  RECEIVED: 'Paga',
  RECEIVED_IN_CASH: 'Paga',
  OVERDUE: 'Vencida',
  REFUSED: 'Recusada',
  REFUNDED: 'Estornada',
  REFUND_REQUESTED: 'Estorno solicitado',
  REFUND_IN_PROGRESS: 'Estorno em andamento',
  CHARGEBACK: 'Contestada',
  CHARGEBACK_REQUESTED: 'Contestada',
  DELETED: 'Removida',
};

const TOM_PAGAMENTO: Record<string, TomSelo> = {
  PENDING: 'amarelo',
  CONFIRMED: 'verde',
  RECEIVED: 'verde',
  RECEIVED_IN_CASH: 'verde',
  OVERDUE: 'vermelho',
  REFUSED: 'vermelho',
};

const FORMA: Record<string, string> = {
  CREDIT_CARD: 'Cartão',
  PIX: 'Pix',
  BOLETO: 'Boleto',
  UNDEFINED: 'A escolher',
};

export function formatarDataAssinatura(valor: string | null | undefined) {
  if (!valor) return '—';
  const data = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? new Date(`${valor}T12:00:00-03:00`) : new Date(valor);
  if (Number.isNaN(data.getTime())) return '—';
  return data.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function formatarValor(valor: number) {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function tomDaSituacao(resumo: ResumoAssinatura): TomSelo {
  if (resumo.inGracePeriod || resumo.status === 'INCOMPLETE') return 'amarelo';
  if (resumo.paid && !resumo.cancelAtPeriodEnd) return 'verde';
  if (resumo.subscribedPlan === 'FREE') return 'neutro';
  return 'vermelho';
}

function LinkAcao({ href, children, icone: Icone }: { href: string; children: React.ReactNode; icone: typeof ReceiptText }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="flex min-h-12 items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] px-4 py-3 text-[0.95rem] font-semibold transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
    >
      <span>{children}</span>
      <Icone size={18} aria-hidden="true" />
      <span className="sr-only">(abre em nova aba)</span>
    </a>
  );
}

export function TelaAssinatura({
  resumo,
  carregando,
  erro,
  aviso,
  cancelando,
  aoTentarDeNovo,
  aoAssinar,
  aoCancelar,
}: {
  resumo: ResumoAssinatura | null;
  carregando?: boolean;
  erro?: string | null;
  aviso?: AvisoAssinatura | null;
  cancelando?: boolean;
  aoTentarDeNovo?: () => void;
  aoAssinar: () => void;
  aoCancelar: () => void | Promise<void>;
}) {
  const [confirmarCancelamento, setConfirmarCancelamento] = React.useState(false);
  const textoAssinar = resumo && (resumo.subscribedPlan === 'FREE' || !resumo.paid) ? 'Assinar um plano' : 'Assinar novamente';

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow="Plano e pagamentos"
        titulo="Minha assinatura"
        descricao="Plano, cobranças e faturas desta conta financeira."
        acoes={
          resumo?.canSubscribe ? (
            <Botao tamanho="sm" seta onClick={aoAssinar}>
              {textoAssinar}
            </Botao>
          ) : null
        }
      />

      {aviso ? (
        <Aviso tom={aviso.tom === 'error' ? 'erro' : aviso.tom === 'success' ? 'sucesso' : 'info'}>{aviso.text}</Aviso>
      ) : null}

      {carregando && !resumo ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]" role="status" aria-label="Carregando assinatura">
          <div className="h-[260px] animate-pulse rounded-[var(--radius-lg)] bg-[var(--surface-card-skeleton-bg)]" />
          <div className="h-[260px] animate-pulse rounded-[var(--radius-lg)] bg-[var(--surface-card-skeleton-bg)]" />
        </div>
      ) : erro ? (
        <Aviso
          tom="erro"
          titulo="Não foi possível carregar a assinatura"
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
      ) : resumo ? (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <Cartao como="section" aria-labelledby="titulo-plano-atual" espaco="lg" className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <Selo tom={tomDaSituacao(resumo)}>{resumo.statusLabel}</Selo>
                <span className="text-[0.92rem] text-[var(--text-secondary)]">Conta: {resumo.workspaceName}</span>
              </div>
              <div>
                <p className="text-[0.9rem] font-semibold text-[var(--text-muted)]">Plano atual</p>
                <h2 id="titulo-plano-atual" className="mt-1 text-[2rem] font-bold leading-tight tracking-[-0.03em]">
                  {resumo.planName}
                </h2>
                <p className="mt-2 text-[0.98rem] leading-relaxed text-[var(--text-secondary)]">{resumo.statusMessage}</p>
              </div>
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { rotulo: 'Valor', valor: resumo.priceLabel || 'Grátis' },
                  { rotulo: 'Forma de pagamento', valor: resumo.billingTypeLabel || '—' },
                  {
                    rotulo: resumo.cancelAtPeriodEnd ? 'Acesso até' : resumo.inTrial ? 'Fim do teste' : 'Válido até',
                    valor: formatarDataAssinatura(resumo.validUntil),
                  },
                ].map((item) => (
                  <div key={item.rotulo} className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-tertiary)] p-4">
                    <dt className="text-[0.82rem] font-semibold text-[var(--text-muted)]">{item.rotulo}</dt>
                    <dd className="mt-1 font-semibold">{item.valor}</dd>
                  </div>
                ))}
              </dl>
              {resumo.legacyProvider ? (
                <Aviso tom="info">
                  Esta é uma assinatura antiga (Stripe). Ela vale até a data acima; para continuar depois disso, assine pelo novo checkout.
                </Aviso>
              ) : null}
            </Cartao>

            <Cartao como="section" aria-labelledby="titulo-gerenciar" className="space-y-3">
              <CartaoCabecalho id="titulo-gerenciar" titulo="Gerenciar" />
              {!resumo.canManage ? (
                <p className="text-[0.95rem] text-[var(--text-secondary)]">Só o dono ou um administrador da conta pode alterar a assinatura.</p>
              ) : null}
              {resumo.pendingCheckout?.url ? (
                <LinkAcao href={resumo.pendingCheckout.url} icone={ExternalLink}>
                  Pagar cobrança pendente ({FORMA[resumo.pendingCheckout.billingType] || resumo.pendingCheckout.billingType})
                </LinkAcao>
              ) : null}
              {resumo.lastInvoiceUrl ? (
                <LinkAcao href={resumo.lastInvoiceUrl} icone={ReceiptText}>
                  Ver última fatura ou 2ª via
                </LinkAcao>
              ) : null}
              {resumo.canSubscribe ? (
                <button
                  type="button"
                  onClick={aoAssinar}
                  className="flex min-h-12 w-full items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] px-4 py-3 text-left text-[0.95rem] font-semibold transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
                >
                  <span>{resumo.subscribedPlan === 'FREE' || !resumo.paid ? 'Escolher um plano' : 'Trocar plano ou forma de pagamento'}</span>
                  <CreditCard size={18} aria-hidden="true" />
                </button>
              ) : null}
              {resumo.canCancel ? (
                <Botao variante="perigo" larguraTotal onClick={() => setConfirmarCancelamento(true)} carregando={cancelando}>
                  {cancelando ? 'Cancelando...' : 'Cancelar renovação'}
                </Botao>
              ) : null}
              {resumo.paid && resumo.canManage && !resumo.canCancel && resumo.provider === 'asaas' && !resumo.cancelAtPeriodEnd ? (
                <p className="text-[0.88rem] text-[var(--text-secondary)]">Para trocar o cartão, cancele a renovação e assine de novo.</p>
              ) : null}
              <p className="pt-1 text-[0.85rem] leading-relaxed text-[var(--text-muted)]">
                Pagamentos processados pelo Asaas. Nenhum dado de cartão passa pelos nossos servidores.
              </p>
            </Cartao>
          </div>

          <Cartao como="section" aria-labelledby="titulo-cobrancas" espaco="nenhum">
            <div className="p-5 pb-2 sm:p-6 sm:pb-2">
              <CartaoCabecalho id="titulo-cobrancas" titulo="Cobranças" descricao="Histórico das faturas desta assinatura." />
            </div>
            <Tabela
              legenda="Cobranças da assinatura"
              linhas={resumo.payments}
              chaveLinha={(pagamento) => pagamento.id}
              vazio={<EstadoVazio compacto icone="lancamento" titulo="Nenhuma cobrança por aqui ainda" />}
              colunas={[
                { chave: 'vencimento', titulo: 'Vencimento', render: (pagamento) => formatarDataAssinatura(pagamento.dueDate) },
                { chave: 'valor', titulo: 'Valor', className: 'num', render: (pagamento) => formatarValor(pagamento.value) },
                {
                  chave: 'forma',
                  titulo: 'Forma',
                  ocultarNoCelular: true,
                  render: (pagamento) => FORMA[pagamento.billingType] || pagamento.billingType || '—',
                },
                {
                  chave: 'situacao',
                  titulo: 'Situação',
                  render: (pagamento) => (
                    <Selo tom={TOM_PAGAMENTO[pagamento.status] || 'neutro'}>{STATUS_PAGAMENTO[pagamento.status] || pagamento.status}</Selo>
                  ),
                },
                {
                  chave: 'fatura',
                  titulo: 'Fatura',
                  alinhar: 'direita',
                  render: (pagamento) =>
                    pagamento.invoiceUrl || pagamento.bankSlipUrl ? (
                      <a
                        href={(pagamento.invoiceUrl || pagamento.bankSlipUrl) as string}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-11 items-center gap-1 font-semibold text-[var(--primary-strong)] hover:underline"
                      >
                        {pagamento.billingType === 'BOLETO' && pagamento.status !== 'RECEIVED' ? '2ª via' : 'Abrir'}
                        <ExternalLink size={14} aria-hidden="true" />
                        <span className="sr-only">(abre em nova aba)</span>
                      </a>
                    ) : (
                      <span className="text-[var(--text-muted)]">—</span>
                    ),
                },
              ]}
            />
          </Cartao>

          {resumo.features.length > 0 ? (
            <Cartao como="section" aria-labelledby="titulo-incluido">
              <CartaoCabecalho id="titulo-incluido" titulo="O que está incluído" />
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {resumo.features.map((recurso) => (
                  <li key={recurso} className="flex items-start gap-2.5 text-[0.95rem]">
                    <Check size={18} className="mt-0.5 shrink-0 text-[var(--success-icon)]" aria-hidden="true" />
                    {recurso}
                  </li>
                ))}
              </ul>
            </Cartao>
          ) : null}
        </>
      ) : null}

      <Modal
        aberto={confirmarCancelamento}
        aoFechar={() => setConfirmarCancelamento(false)}
        titulo="Cancelar a renovação?"
        descricao={`Não haverá novas cobranças e o plano continua ativo até ${formatarDataAssinatura(resumo?.validUntil)}.`}
        largura="sm"
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setConfirmarCancelamento(false)}>
              Manter assinatura
            </Botao>
            <Botao
              variante="perigo"
              onClick={() => {
                setConfirmarCancelamento(false);
                void aoCancelar();
              }}
            >
              Cancelar renovação
            </Botao>
          </>
        }
      >
        <p className="text-[0.95rem] leading-relaxed text-[var(--text-secondary)]">
          Você pode assinar de novo quando quiser. Os seus lançamentos continuam guardados.
        </p>
      </Modal>
    </div>
  );
}

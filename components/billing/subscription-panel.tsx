'use client';

import * as React from 'react';
import { AlertCircle, ArrowUpRight, CheckCircle2, CreditCard, ExternalLink, Loader2, ReceiptText, RefreshCcw } from 'lucide-react';
import { getBillingAuthHeaders } from '@/lib/billing/client-auth';
import { cn } from '@/lib/utils';

type PaymentRow = {
  id: string;
  status: string;
  value: number;
  dueDate: string;
  billingType: string;
  invoiceUrl: string | null;
  bankSlipUrl: string | null;
  paymentDate: string | null;
};

export type SubscriptionSummary = {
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
  payments: PaymentRow[];
  pendingCheckout: { billingType: string; url: string | null; plan: string; createdAt: string } | null;
  canCancel: boolean;
  canSubscribe: boolean;
  legacyProvider: boolean;
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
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

const METHOD_LABEL: Record<string, string> = {
  CREDIT_CARD: 'Cartão',
  PIX: 'Pix',
  BOLETO: 'Boleto',
  UNDEFINED: 'A escolher',
};

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00-03:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function formatMoney(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function statusTone(summary: SubscriptionSummary) {
  if (summary.inGracePeriod || summary.status === 'INCOMPLETE') return 'warning';
  if (summary.paid && !summary.cancelAtPeriodEnd) return 'success';
  if (summary.subscribedPlan === 'FREE') return 'neutral';
  return 'danger';
}

export function SubscriptionPanel({
  workspaceId,
  checkoutPath,
  onChangePlan,
  onSummary,
}: {
  workspaceId?: string | null;
  /** Para onde vai o botão de assinar/mudar de plano. */
  checkoutPath?: string;
  onChangePlan?: () => void;
  /** Avisa o app quando o resumo é carregado (avisos de cobrança no sino). */
  onSummary?: (summary: SubscriptionSummary | null) => void;
}) {
  const [summary, setSummary] = React.useState<SubscriptionSummary | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [canceling, setCanceling] = React.useState(false);
  const [notice, setNotice] = React.useState<{ tone: 'success' | 'info' | 'error'; text: string } | null>(null);
  const onSummaryRef = React.useRef(onSummary);
  onSummaryRef.current = onSummary;

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = await getBillingAuthHeaders(workspaceId);
      if (!headers) {
        setError('Entre na sua conta para ver a assinatura.');
        return;
      }
      const response = await fetch('/api/billing/subscription', { headers, cache: 'no-store' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof payload?.error === 'string' ? payload.error : 'Não foi possível carregar a assinatura.');
      }
      setSummary(payload as SubscriptionSummary);
      onSummaryRef.current?.(payload as SubscriptionSummary);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar a assinatura.');
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const result = new URLSearchParams(window.location.search).get('checkout');
    if (result === 'sucesso' || result === 'success') {
      setNotice({
        tone: 'success',
        text: 'Recebemos seu pedido. Assim que o Asaas confirmar, o plano é liberado nesta conta (costuma levar poucos instantes).',
      });
    } else if (result === 'aguardando') {
      setNotice({
        tone: 'info',
        text: 'Sua cobrança foi gerada. O link de pagamento também foi enviado para o seu e-mail pelo Asaas.',
      });
    } else if (result === 'cancelado' || result === 'expirado') {
      setNotice({ tone: 'info', text: 'O pagamento não foi concluído. Você pode tentar de novo quando quiser.' });
    }
  }, []);

  const goToCheckout = React.useCallback(() => {
    if (onChangePlan) {
      onChangePlan();
      return;
    }
    window.location.href = checkoutPath || '/app/checkout';
  }, [checkoutPath, onChangePlan]);

  const handleCancel = React.useCallback(async () => {
    if (!summary?.canCancel) return;
    const until = formatDate(summary.validUntil);
    const confirmed = window.confirm(
      `Cancelar a renovação? Não haverá novas cobranças e o plano continua ativo até ${until}.`
    );
    if (!confirmed) return;

    setCanceling(true);
    setNotice(null);
    try {
      const headers = await getBillingAuthHeaders(workspaceId);
      if (!headers) throw new Error('Entre na sua conta para cancelar.');
      const response = await fetch('/api/billing/subscription', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'cancel' }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof payload?.error === 'string' ? payload.error : 'Não foi possível cancelar agora.');
      }
      setNotice({ tone: 'success', text: `Renovação cancelada. O plano continua ativo até ${until}.` });
      await load();
    } catch (cancelError) {
      setNotice({ tone: 'error', text: cancelError instanceof Error ? cancelError.message : 'Não foi possível cancelar agora.' });
    } finally {
      setCanceling(false);
    }
  }, [load, summary, workspaceId]);

  const tone = summary ? statusTone(summary) : 'neutral';

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[var(--primary)]">Assinatura</p>
          <h1 className="text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-3xl">Minha assinatura</h1>
          <p className="text-[15px] text-[var(--text-secondary)]">Plano, cobranças e faturas desta conta.</p>
        </div>
        {summary?.canSubscribe ? (
          <button type="button" onClick={goToCheckout} className="app-button-primary inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-bold">
            <ArrowUpRight size={16} />
            {summary.subscribedPlan === 'FREE' || !summary.paid ? 'Assinar um plano' : 'Assinar novamente'}
          </button>
        ) : null}
      </div>

      {notice ? (
        <div
          role="status"
          className={cn(
            'flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm',
            notice.tone === 'error'
              ? 'border-[color:var(--danger)] bg-[color:var(--danger-bg)] text-[var(--danger)]'
              : notice.tone === 'success'
                ? 'border-[color:var(--success)] bg-[color:var(--success-bg)] text-[var(--success)]'
                : 'border-[var(--border-default)] bg-[color:var(--primary-soft)] text-[var(--text-primary)]'
          )}
        >
          {notice.tone === 'error' ? <AlertCircle size={18} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="app-surface-card flex items-center gap-3 rounded-[20px] p-6 text-[var(--text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin" /> Carregando assinatura...
        </div>
      ) : error ? (
        <div className="app-surface-card space-y-3 rounded-[20px] p-6">
          <p className="font-semibold text-[var(--danger)]">{error}</p>
          <button type="button" onClick={() => void load()} className="app-button-secondary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold">
            <RefreshCcw size={16} /> Tentar de novo
          </button>
        </div>
      ) : summary ? (
        <>
          <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
            <section className="app-surface-card space-y-5 rounded-[20px] p-6">
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={cn(
                    'inline-flex rounded-full px-3 py-1 text-xs font-bold',
                    tone === 'success' && 'bg-[color:var(--success-bg)] text-[var(--success)]',
                    tone === 'warning' && 'bg-[color:var(--warning-bg)] text-[var(--warning)]',
                    tone === 'danger' && 'bg-[color:var(--danger-bg)] text-[var(--danger)]',
                    tone === 'neutral' && 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                  )}
                >
                  {summary.statusLabel}
                </span>
                <span className="text-sm text-[var(--text-secondary)]">Conta: {summary.workspaceName}</span>
              </div>
              <div>
                <p className="text-sm text-[var(--text-secondary)]">Plano atual</p>
                <h2 className="mt-1 text-3xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">{summary.planName}</h2>
                <p className="mt-2 text-[15px] leading-relaxed text-[var(--text-secondary)]">{summary.statusMessage}</p>
              </div>
              <dl className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-app)] p-4">
                  <dt className="text-xs font-semibold text-[var(--text-muted)]">Valor</dt>
                  <dd className="mt-1 font-semibold text-[var(--text-primary)]">{summary.priceLabel || 'Grátis'}</dd>
                </div>
                <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-app)] p-4">
                  <dt className="text-xs font-semibold text-[var(--text-muted)]">Forma de pagamento</dt>
                  <dd className="mt-1 font-semibold text-[var(--text-primary)]">{summary.billingTypeLabel || '—'}</dd>
                </div>
                <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-app)] p-4">
                  <dt className="text-xs font-semibold text-[var(--text-muted)]">
                    {summary.cancelAtPeriodEnd ? 'Acesso até' : summary.inTrial ? 'Fim do teste' : 'Válido até'}
                  </dt>
                  <dd className="mt-1 font-semibold text-[var(--text-primary)]">{formatDate(summary.validUntil)}</dd>
                </div>
              </dl>
              {summary.legacyProvider ? (
                <p className="rounded-2xl bg-[var(--bg-hover)] px-4 py-3 text-sm text-[var(--text-secondary)]">
                  Esta é uma assinatura antiga (Stripe). Ela vale até a data acima; para continuar depois disso, assine pelo novo
                  checkout.
                </p>
              ) : null}
            </section>

            <section className="app-surface-card space-y-3 rounded-[20px] p-6">
              <h3 className="text-lg font-bold text-[var(--text-primary)]">Gerenciar</h3>
              {!summary.canManage ? (
                <p className="text-sm text-[var(--text-secondary)]">Só o dono ou um administrador da conta pode alterar a assinatura.</p>
              ) : null}
              {summary.pendingCheckout?.url ? (
                <a
                  href={summary.pendingCheckout.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-2xl border border-[var(--border-default)] bg-[color:var(--primary-soft)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--primary)]"
                >
                  <span>Pagar cobrança pendente ({METHOD_LABEL[summary.pendingCheckout.billingType] || summary.pendingCheckout.billingType})</span>
                  <ExternalLink size={16} />
                </a>
              ) : null}
              {summary.lastInvoiceUrl ? (
                <a
                  href={summary.lastInvoiceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-2xl border border-[var(--border-default)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  <span>Ver última fatura / 2ª via</span>
                  <ReceiptText size={16} />
                </a>
              ) : null}
              {summary.canSubscribe ? (
                <button
                  type="button"
                  onClick={goToCheckout}
                  className="flex w-full items-center justify-between rounded-2xl border border-[var(--border-default)] px-4 py-3 text-left text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  <span>{summary.subscribedPlan === 'FREE' || !summary.paid ? 'Escolher um plano' : 'Trocar plano ou forma de pagamento'}</span>
                  <CreditCard size={16} />
                </button>
              ) : null}
              {summary.canCancel ? (
                <button
                  type="button"
                  onClick={() => void handleCancel()}
                  disabled={canceling}
                  className="flex w-full items-center justify-between rounded-2xl border border-[var(--border-default)] px-4 py-3 text-left text-sm font-semibold text-[var(--danger)] transition hover:bg-[color:var(--danger-bg)] disabled:opacity-60"
                >
                  <span>{canceling ? 'Cancelando...' : 'Cancelar renovação'}</span>
                </button>
              ) : null}
              {summary.paid && summary.canManage && !summary.canCancel && summary.provider === 'asaas' && !summary.cancelAtPeriodEnd ? (
                <p className="text-xs text-[var(--text-muted)]">Para trocar o cartão, cancele a renovação e assine de novo.</p>
              ) : null}
              <p className="pt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                Pagamentos processados pelo Asaas. Nenhum dado de cartão passa pelos nossos servidores.
              </p>
            </section>
          </div>

          <section className="app-surface-card rounded-[20px] p-6">
            <h3 className="text-lg font-bold text-[var(--text-primary)]">Cobranças</h3>
            {summary.payments.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--text-secondary)]">Nenhuma cobrança por aqui ainda.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="text-xs text-[var(--text-muted)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Vencimento</th>
                      <th className="px-3 py-2 font-semibold">Valor</th>
                      <th className="px-3 py-2 font-semibold">Forma</th>
                      <th className="px-3 py-2 font-semibold">Situação</th>
                      <th className="px-3 py-2 text-right font-semibold">Fatura</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-default)]">
                    {summary.payments.map((payment) => (
                      <tr key={payment.id}>
                        <td className="px-3 py-3 text-[var(--text-primary)]">{formatDate(payment.dueDate)}</td>
                        <td className="px-3 py-3 font-semibold text-[var(--text-primary)]">{formatMoney(payment.value)}</td>
                        <td className="px-3 py-3 text-[var(--text-secondary)]">{METHOD_LABEL[payment.billingType] || payment.billingType || '—'}</td>
                        <td className="px-3 py-3 text-[var(--text-secondary)]">{PAYMENT_STATUS_LABEL[payment.status] || payment.status}</td>
                        <td className="px-3 py-3 text-right">
                          {payment.invoiceUrl || payment.bankSlipUrl ? (
                            <a
                              href={(payment.invoiceUrl || payment.bankSlipUrl) as string}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] hover:underline"
                            >
                              {payment.billingType === 'BOLETO' && payment.status !== 'RECEIVED' ? '2ª via' : 'Abrir'}
                              <ExternalLink size={14} />
                            </a>
                          ) : (
                            <span className="text-[var(--text-muted)]">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {summary.features.length > 0 ? (
            <section className="app-surface-card rounded-[20px] p-6">
              <h3 className="text-lg font-bold text-[var(--text-primary)]">O que está incluído</h3>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {summary.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm text-[var(--text-primary)]">
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[var(--success)]" />
                    {feature}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

'use client';

import * as React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Barcode, CheckCircle2, CreditCard, Loader2, LockKeyhole, QrCode, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getBillingAuthHeaders } from '@/lib/billing/client-auth';
import {
  BILLING_PLAN_DETAILS,
  getCheckoutPlanLabel,
  normalizeBillingInterval,
  normalizeBillingPlan,
  type BillingIntervalCode,
  type BillingPlanCode,
} from '@/lib/billing/plans';
import { isValidCpfCnpj, onlyDigits } from '@/lib/billing/document';
import { pushInternalTrackingEvent, trackPixelStandard } from '@/lib/tracking/client';

type PaymentMethod = 'CREDIT_CARD' | 'PIX' | 'BOLETO';

type CatalogPlan = {
  code: BillingPlanCode;
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  trialDays: number;
  description: string;
  features: string[];
};

type CheckoutInfo = {
  billingAvailable: boolean;
  needsDocument: boolean;
  canManage: boolean;
  trialEligible: boolean;
};

const FALLBACK_CATALOG: CatalogPlan[] = (['PRO', 'PREMIUM'] as const).map((code) => ({
  code,
  name: BILLING_PLAN_DETAILS[code].name,
  monthlyPrice: BILLING_PLAN_DETAILS[code].monthlyPrice,
  annualPrice: BILLING_PLAN_DETAILS[code].annualPrice,
  trialDays: code === 'PRO' ? 3 : 0,
  description: BILLING_PLAN_DETAILS[code].description,
  features: BILLING_PLAN_DETAILS[code].features,
}));

function formatMoney(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDocument(value: string) {
  const digits = onlyDigits(value).slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  }
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}

function CheckoutShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-6 sm:px-8 lg:py-10">
        <div className="mb-8 flex items-center justify-between gap-4">
          <Link
            href="/app"
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="size-4" />
            Voltar ao painel
          </Link>
          <Link href="/" className="flex items-center">
            <Image
              src="/brand/cote-finance-ai-logo-black.svg"
              alt="Cote Finance AI"
              width={560}
              height={150}
              priority
              className="h-12 w-auto sm:h-14"
            />
          </Link>
        </div>
        {children}
      </main>
    </div>
  );
}

function CheckoutLoading() {
  return (
    <CheckoutShell>
      <div className="app-surface-card flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-[20px] p-8 text-center">
        <Loader2 className="size-8 animate-spin text-[var(--primary)]" />
        <p className="font-semibold">Preparando o checkout...</p>
      </div>
    </CheckoutShell>
  );
}

const METHOD_OPTIONS: Array<{ value: PaymentMethod; title: string; description: string; icon: typeof CreditCard }> = [
  {
    value: 'CREDIT_CARD',
    title: 'Cartão de crédito',
    description: 'Cobrança automática a cada período. Você digita o cartão na página segura do Asaas.',
    icon: CreditCard,
  },
  {
    value: 'PIX',
    title: 'Pix',
    description: 'Geramos o Pix de cada período. Se o seu banco oferecer, você pode autorizar o Pix Automático.',
    icon: QrCode,
  },
  {
    value: 'BOLETO',
    title: 'Boleto',
    description: 'Boleto a cada período. A liberação acontece quando o banco confirmar o pagamento (até 3 dias úteis).',
    icon: Barcode,
  },
];

function CheckoutContent() {
  const searchParams = useSearchParams();
  const workspaceIdFromUrl = searchParams.get('workspaceId');

  const [catalog, setCatalog] = React.useState<CatalogPlan[]>(FALLBACK_CATALOG);
  const [plan, setPlan] = React.useState<BillingPlanCode>(normalizeBillingPlan(searchParams.get('plan')) || 'PRO');
  const [interval, setInterval] = React.useState<BillingIntervalCode>(
    normalizeBillingInterval(searchParams.get('interval')) || 'MONTHLY'
  );
  const [method, setMethod] = React.useState<PaymentMethod>('CREDIT_CARD');
  const initialPlanRef = React.useRef(plan);
  const initialIntervalRef = React.useRef(interval);
  const [info, setInfo] = React.useState<CheckoutInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = React.useState(true);
  const [name, setName] = React.useState('');
  const [document, setDocument] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetch('/api/public/plan-catalog', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { plans?: Array<CatalogPlan & { code: string }> } | null) => {
        if (cancelled || !payload?.plans) return;
        const paid = payload.plans
          .filter((item) => item.code === 'PRO' || item.code === 'PREMIUM')
          .map((item) => ({ ...item, code: item.code as BillingPlanCode, trialDays: Number(item.trialDays) || 0 }));
        if (paid.length > 0) setCatalog(paid);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const headers = await getBillingAuthHeaders(workspaceIdFromUrl);
        if (!headers) {
          const label = getCheckoutPlanLabel(initialPlanRef.current, initialIntervalRef.current);
          window.location.href = `/app?auth=signup&plan=${encodeURIComponent(label)}`;
          return;
        }
        const response = await fetch('/api/billing/checkout', { headers, cache: 'no-store' });
        const payload = (await response.json().catch(() => ({}))) as Partial<CheckoutInfo> & { error?: string };
        if (cancelled) return;
        if (!response.ok) {
          setError(payload.error || 'Não foi possível carregar sua conta.');
          return;
        }
        setInfo({
          billingAvailable: payload.billingAvailable !== false,
          needsDocument: payload.needsDocument !== false,
          canManage: payload.canManage !== false,
          trialEligible: payload.trialEligible === true,
        });
      } catch {
        if (!cancelled) setError('Não foi possível carregar sua conta. Confira a conexão e tente de novo.');
      } finally {
        if (!cancelled) setLoadingInfo(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceIdFromUrl]);

  const availablePlans = catalog.filter((item) => item.code === 'PRO' || item.code === 'PREMIUM');
  const selected = availablePlans.find((item) => item.code === plan) || availablePlans[0] || FALLBACK_CATALOG[0];
  const price = interval === 'ANNUAL' ? selected.annualPrice : selected.monthlyPrice;
  const trialDays = method === 'CREDIT_CARD' && info?.trialEligible ? selected.trialDays : 0;
  const annualSavings = selected.monthlyPrice * 12 - selected.annualPrice;
  const documentValid = !info?.needsDocument || isValidCpfCnpj(document);

  const handleSubmit = React.useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (submitting) return;
      setError(null);

      if (info?.needsDocument) {
        if (!name.trim()) {
          setError('Informe o nome completo de quem vai pagar.');
          return;
        }
        if (!isValidCpfCnpj(document)) {
          setError('Confira o CPF ou CNPJ: os dígitos não batem.');
          return;
        }
      }

      setSubmitting(true);
      try {
        const headers = await getBillingAuthHeaders(workspaceIdFromUrl);
        if (!headers) throw new Error('Sua sessão expirou. Entre de novo para assinar.');
        const response = await fetch('/api/billing/checkout', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            plan: selected.code,
            interval,
            method,
            name: info?.needsDocument ? name.trim() : undefined,
            cpfCnpj: info?.needsDocument ? onlyDigits(document) : undefined,
          }),
        });
        const payload = (await response.json().catch(() => ({}))) as { url?: string; error?: string; value?: number };
        if (!response.ok || !payload.url) {
          throw new Error(payload.error || 'Não foi possível abrir o pagamento agora. Tente de novo.');
        }

        trackPixelStandard('InitiateCheckout', { value: payload.value ?? price, currency: 'BRL', content_name: selected.name });
        pushInternalTrackingEvent('checkout_started', { plan: selected.code, interval, method, provider: 'asaas' });
        window.location.href = payload.url;
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Não foi possível abrir o pagamento agora.');
        setSubmitting(false);
      }
    },
    [document, info?.needsDocument, interval, method, name, price, selected.code, selected.name, submitting, workspaceIdFromUrl]
  );

  if (loadingInfo) return <CheckoutLoading />;

  return (
    <CheckoutShell>
      <div className="mb-8 max-w-2xl space-y-2">
        <p className="text-sm font-semibold text-[var(--primary)]">Assinatura</p>
        <h1 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">Escolha seu plano</h1>
        <p className="text-[15px] leading-relaxed text-[var(--text-secondary)]">
          Sem fidelidade. Você cancela a renovação quando quiser, direto no app, e continua com o plano até o fim do período pago.
        </p>
      </div>

      {info && !info.billingAvailable ? (
        <div className="app-surface-card rounded-[20px] p-6">
          <p className="font-semibold">As assinaturas pagas estão temporariamente indisponíveis.</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Você pode continuar usando o plano Free normalmente. Volte aqui em breve para assinar.
          </p>
        </div>
      ) : info && !info.canManage ? (
        <div className="app-surface-card rounded-[20px] p-6">
          <p className="font-semibold">Só o dono ou um administrador desta conta pode assinar.</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">Peça para quem criou a conta fazer a assinatura.</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <section className="space-y-6">
            <div className="inline-flex rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] p-1" role="radiogroup" aria-label="Período">
              {(['MONTHLY', 'ANNUAL'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={interval === value}
                  onClick={() => setInterval(value)}
                  className={cn(
                    'rounded-full px-5 py-2 text-sm font-semibold transition',
                    interval === value
                      ? 'bg-[var(--primary)] text-[var(--text-on-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {value === 'MONTHLY' ? 'Mensal' : 'Anual'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2" role="radiogroup" aria-label="Plano">
              {availablePlans.map((item) => {
                const active = item.code === selected.code;
                const itemPrice = interval === 'ANNUAL' ? item.annualPrice : item.monthlyPrice;
                return (
                  <button
                    key={item.code}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setPlan(item.code)}
                    className={cn(
                      'app-surface-card flex h-full flex-col gap-3 rounded-[20px] border-2 p-5 text-left transition',
                      active ? 'border-[var(--primary)]' : 'border-transparent hover:border-[var(--border-strong)]'
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-lg font-bold">{item.name}</span>
                      {active ? <CheckCircle2 className="size-5 text-[var(--primary)]" /> : null}
                    </div>
                    <div>
                      <span className="text-3xl font-bold tracking-[-0.025em]">{formatMoney(itemPrice)}</span>
                      <span className="text-sm text-[var(--text-secondary)]">/{interval === 'ANNUAL' ? 'ano' : 'mês'}</span>
                    </div>
                    <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{item.description}</p>
                  </button>
                );
              })}
            </div>

            <div className="app-surface-card rounded-[20px] p-6">
              <h2 className="text-lg font-bold">O que vem no {selected.name}</h2>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {selected.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[var(--success)]" />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="app-surface-card h-fit space-y-5 rounded-[20px] p-6">
            <div>
              <h2 className="text-lg font-bold">Forma de pagamento</h2>
              <p className="text-sm text-[var(--text-secondary)]">O pagamento é feito no Asaas, instituição de pagamento autorizada pelo Banco Central.</p>
            </div>

            <div className="space-y-3" role="radiogroup" aria-label="Forma de pagamento">
              {METHOD_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = method === option.value;
                const showTrial = option.value === 'CREDIT_CARD' && info?.trialEligible && selected.trialDays > 0;
                return (
                  <label
                    key={option.value}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 transition focus-within:ring-2 focus-within:ring-[var(--focus-ring)]',
                      active ? 'border-[var(--primary)] bg-[color:var(--primary-soft)]' : 'border-[var(--border-default)] hover:border-[var(--border-strong)]'
                    )}
                  >
                    <input
                      type="radio"
                      name="method"
                      value={option.value}
                      checked={active}
                      onChange={() => setMethod(option.value)}
                      className="sr-only"
                    />
                    <Icon className={cn('mt-0.5 size-5 shrink-0', active ? 'text-[var(--primary)]' : 'text-[var(--text-secondary)]')} />
                    <span className="space-y-1">
                      <span className="flex flex-wrap items-center gap-2 font-semibold">
                        {option.title}
                        {showTrial ? (
                          <span className="rounded-full bg-[color:var(--success-bg)] px-2 py-0.5 text-xs font-bold text-[var(--success)]">
                            {selected.trialDays} dias grátis
                          </span>
                        ) : null}
                      </span>
                      <span className="block text-sm leading-relaxed text-[var(--text-secondary)]">{option.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>

            {info?.needsDocument ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="checkout-name" className="text-sm font-semibold">
                    Nome completo
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    className="w-full rounded-xl border border-[var(--field-border)] bg-[var(--field-bg)] px-4 py-3 text-[15px] outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                    placeholder="Como está no documento"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="checkout-document" className="text-sm font-semibold">
                    CPF ou CNPJ
                  </label>
                  <input
                    id="checkout-document"
                    inputMode="numeric"
                    autoComplete="off"
                    value={document}
                    onChange={(event) => setDocument(formatDocument(event.target.value))}
                    aria-invalid={document.length > 0 && !documentValid}
                    className={cn(
                      'w-full rounded-xl border bg-[var(--field-bg)] px-4 py-3 text-[15px] outline-none transition focus:ring-2 focus:ring-[var(--focus-ring)]',
                      document.length > 0 && !documentValid ? 'border-[var(--danger)]' : 'border-[var(--field-border)] focus:border-[var(--primary)]'
                    )}
                    placeholder="000.000.000-00"
                  />
                  <p className="text-xs text-[var(--text-muted)]">O Asaas exige o documento para emitir a cobrança. Pedimos só uma vez.</p>
                </div>
              </div>
            ) : null}

            <div className="space-y-2 rounded-2xl bg-[var(--bg-app)] p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">
                  {selected.name} {interval === 'ANNUAL' ? 'anual' : 'mensal'}
                </span>
                <span className="font-semibold">{formatMoney(price)}</span>
              </div>
              {interval === 'ANNUAL' && annualSavings > 0 ? (
                <div className="flex items-center justify-between text-[var(--success)]">
                  <span>Economia em relação ao mensal</span>
                  <span className="font-semibold">{formatMoney(annualSavings)}</span>
                </div>
              ) : null}
              <div className="flex items-center justify-between border-t border-[var(--border-default)] pt-2">
                <span className="font-semibold">{trialDays > 0 ? 'Hoje' : 'Total agora'}</span>
                <span className="text-lg font-bold">{trialDays > 0 ? formatMoney(0) : formatMoney(price)}</span>
              </div>
              {trialDays > 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Primeira cobrança de {formatMoney(price)} depois de {trialDays} dias. Cancele antes e nada é cobrado.
                </p>
              ) : null}
            </div>

            {error ? (
              <p role="alert" className="rounded-xl bg-[color:var(--danger-bg)] px-4 py-3 text-sm font-semibold text-[var(--danger)]">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="app-button-primary inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-[15px] font-bold disabled:opacity-60"
            >
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <LockKeyhole className="size-4" />}
              {submitting
                ? 'Abrindo pagamento...'
                : trialDays > 0
                  ? `Começar ${trialDays} dias grátis`
                  : method === 'CREDIT_CARD'
                    ? 'Ir para o pagamento'
                    : method === 'PIX'
                      ? 'Gerar Pix'
                      : 'Gerar boleto'}
            </button>

            <p className="flex items-start gap-2 text-xs leading-relaxed text-[var(--text-muted)]">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" />
              Os dados do cartão são digitados no ambiente do Asaas e não passam pelos nossos servidores.
            </p>
          </section>
        </form>
      )}
    </CheckoutShell>
  );
}

export default function CheckoutPage() {
  return (
    <React.Suspense fallback={<CheckoutLoading />}>
      <CheckoutContent />
    </React.Suspense>
  );
}

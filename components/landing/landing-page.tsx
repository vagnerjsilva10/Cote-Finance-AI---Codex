'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  BellRing,
  Check,
  Lock,
  MessageCircle,
  PieChart,
  Plus,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react';
import { LogoCoteFinance } from '@/components/brand/marca';

type CatalogPlan = {
  code: 'FREE' | 'PRO' | 'PREMIUM';
  name?: string;
  monthlyPrice: number;
  annualPrice?: number;
  trialDays: number;
  description?: string;
  features?: string[];
};

type PlanCard = {
  code: 'FREE' | 'PRO' | 'PREMIUM';
  name: string;
  price: number;
  description: string;
  features: string[];
  trialDays: number;
};

const FALLBACK_PLANS: PlanCard[] = [
  {
    code: 'FREE',
    name: 'Free',
    price: 0,
    description: 'Para começar a organizar o dinheiro e conhecer o app.',
    features: ['Até 10 lançamentos por mês', 'Até 10 perguntas para a IA por mês', 'Painel do mês', 'Categorias automáticas'],
    trialDays: 0,
  },
  {
    code: 'PRO',
    name: 'Pro',
    price: 29,
    description: 'Para quem quer controle completo, relatórios e alertas no WhatsApp.',
    features: [
      'Lançamentos ilimitados',
      'Relatórios completos',
      'Até 500 perguntas para a IA por mês',
      'Metas, dívidas e investimentos',
      'Resumos e alertas no WhatsApp',
      'Suporte por e-mail',
    ],
    trialDays: 3,
  },
  {
    code: 'PREMIUM',
    name: 'Premium',
    price: 49,
    description: 'Para quem quer IA sem limite mensal e previsões mais detalhadas.',
    features: [
      'Tudo do Pro',
      'IA sem limite mensal',
      'Previsão de saldo e alertas',
      'Lançamentos e perguntas pelo WhatsApp',
      'Suporte por e-mail',
    ],
    trialDays: 0,
  },
];

const PASSOS = [
  {
    icone: ReceiptText,
    titulo: 'Anote do seu jeito',
    texto: 'Registre gastos e entradas no app ou mande uma mensagem no WhatsApp, como “gastei 42 no mercado”.',
  },
  {
    icone: PieChart,
    titulo: 'Veja para onde vai o dinheiro',
    texto: 'O painel separa por categoria, mostra o saldo do mês e as contas que estão para vencer.',
  },
  {
    icone: Sparkles,
    titulo: 'Pergunte para a IA',
    texto: 'Tire dúvidas sobre os seus próprios números: quanto sobrou, onde cortar, quanto falta para a meta.',
  },
];

const RECURSOS = [
  { icone: Wallet, titulo: 'Contas e carteiras', texto: 'Saldo por conta, cartão ou carteira, num lugar só.' },
  { icone: BellRing, titulo: 'Vencimentos', texto: 'Calendário com o que vence na semana e no mês.' },
  { icone: Target, titulo: 'Metas', texto: 'Defina um objetivo e acompanhe quanto já guardou.' },
  { icone: ReceiptText, titulo: 'Dívidas', texto: 'Parcelas, juros e quanto falta para quitar cada dívida.' },
  { icone: MessageCircle, titulo: 'WhatsApp', texto: 'Resumo da semana e lançamentos por mensagem (planos pagos).' },
  { icone: Sparkles, titulo: 'Assistente com IA', texto: 'Respostas sobre o seu dinheiro, sem planilha.' },
];

const PERFIS = [
  { foto: '/img/landing/perfil-clt.webp', titulo: 'Quem tem salário fixo', texto: 'Planeje o mês desde o dia do pagamento.' },
  { foto: '/img/landing/perfil-autonomo.webp', titulo: 'Autônomos', texto: 'Separe o que entra do negócio e o que é da casa.' },
  { foto: '/img/landing/perfil-servidor.webp', titulo: 'Servidores', texto: 'Acompanhe consignados, metas e reservas.' },
  { foto: '/img/landing/perfil-aposentados.webp', titulo: 'Aposentados', texto: 'Benefício, contas e remédios sob controle.' },
];

const DUVIDAS = [
  {
    pergunta: 'Preciso pagar para usar?',
    resposta: 'Não. O plano Free é grátis e não pede cartão. Você só paga se quiser os recursos do Pro ou do Premium.',
  },
  {
    pergunta: 'Como funciona o teste grátis do Pro?',
    resposta:
      'Ao assinar o Pro com cartão pela primeira vez, você tem alguns dias grátis. Se cancelar antes do fim do teste, nada é cobrado.',
  },
  {
    pergunta: 'Quais formas de pagamento são aceitas?',
    resposta: 'Cartão de crédito, Pix e boleto. Os pagamentos são processados pelo Asaas.',
  },
  {
    pergunta: 'Posso cancelar quando quiser?',
    resposta: 'Sim, direto no app, em Assinatura. Não há multa nem fidelidade, e o plano continua até o fim do período já pago.',
  },
  {
    pergunta: 'O app se conecta ao meu banco?',
    resposta: 'Não. Você registra os lançamentos no app ou pelo WhatsApp. Não pedimos senha de banco.',
  },
];

function formatPrice(value: number) {
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function signupHref(plan: PlanCard) {
  if (plan.code === 'FREE') return '/signup?plan=free';
  if (plan.code === 'PRO') return plan.trialDays > 0 ? '/signup?plan=pro&trial=true' : '/signup?plan=pro';
  return '/signup?plan=premium';
}

function ctaLabel(plan: PlanCard) {
  if (plan.code === 'FREE') return 'Criar conta grátis';
  if (plan.trialDays > 0) return `Testar ${plan.trialDays} dias grátis`;
  return `Assinar ${plan.name}`;
}

function usePlans() {
  const [plans, setPlans] = React.useState<PlanCard[]>(FALLBACK_PLANS);

  React.useEffect(() => {
    let active = true;
    fetch('/api/public/plan-catalog', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { plans?: CatalogPlan[] } | null) => {
        if (!active || !payload?.plans?.length) return;
        const next = FALLBACK_PLANS.map((fallback) => {
          const item = payload.plans?.find((plan) => plan.code === fallback.code);
          if (!item) return fallback;
          return {
            ...fallback,
            name: item.name || fallback.name,
            price: fallback.code === 'FREE' ? 0 : Number(item.monthlyPrice) || fallback.price,
            trialDays: Number(item.trialDays) || 0,
            description: item.description || fallback.description,
            features: item.features && item.features.length > 0 ? item.features : fallback.features,
          };
        });
        setPlans(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return plans;
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="cj-eyebrow">
      <span className="cj-pulso" aria-hidden="true" />
      {children}
    </span>
  );
}

export function LandingPage() {
  const plans = usePlans();

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <header className="cj-topo">
        <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" aria-label="Cote Finance AI, página inicial">
            <LogoCoteFinance />
          </Link>
          <nav aria-label="Seções" className="hidden items-center gap-1 md:flex">
            {[
              { href: '#como-funciona', label: 'Como funciona' },
              { href: '#recursos', label: 'Recursos' },
              { href: '#planos', label: 'Planos' },
              { href: '#duvidas', label: 'Dúvidas' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-full px-4 py-2 text-[0.95rem] font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/app?auth=login" className="cj-btn cj-btn-ghost cj-btn-sm">
              Entrar
            </Link>
            <Link href="/signup" className="cj-btn cj-btn-sm hidden sm:inline-flex">
              Começar grátis
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Topo */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 pb-16 pt-12 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:pb-24 lg:pt-20">
          <div className="space-y-6">
            <Eyebrow>Controle financeiro com IA e WhatsApp</Eyebrow>
            <h1 className="text-[clamp(2.2rem,5.4vw,3.6rem)] font-bold leading-[1.06] tracking-[-0.03em]">
              Saiba para onde vai o seu dinheiro, sem planilha.
            </h1>
            <p className="cj-lead max-w-[34em]">
              Anote gastos no app ou pelo WhatsApp, veja o mês organizado por categoria e pergunte para a IA o que fazer com o
              que sobra.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/signup" className="cj-btn">
                Criar conta grátis <ArrowRight size={18} className="cj-seta" />
              </Link>
              <Link href="/demo" className="cj-btn cj-btn-ghost">
                Ver demonstração
              </Link>
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[0.95rem] text-[var(--text-secondary)]">
              {['Plano grátis sem cartão', 'Cancele quando quiser', 'Cartão, Pix ou boleto'].map((item) => (
                <li key={item} className="inline-flex items-center gap-2">
                  <Check size={16} className="text-[var(--success-icon)]" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="overflow-hidden rounded-[28px] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
              <Image
                src="/img/landing/hero.webp"
                alt="Mulher sorrindo com o celular na mão, na sala de casa"
                width={880}
                height={1100}
                priority
                sizes="(max-width: 1024px) 90vw, 520px"
                className="h-auto w-full object-cover"
              />
            </div>
            <div className="cj-cartao absolute -bottom-6 left-4 right-4 p-4 sm:left-auto sm:right-[-12px] sm:w-72">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold">Resumo do mês</p>
                <span className="cj-selo cj-selo-neutro">Exemplo</span>
              </div>
              <div className="mt-3 space-y-2.5">
                {[
                  { label: 'Moradia', width: '72%' },
                  { label: 'Mercado', width: '48%' },
                  { label: 'Transporte', width: '30%' },
                ].map((row) => (
                  <div key={row.label}>
                    <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                      <span>{row.label}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-[var(--bg-app)]">
                      <div className="h-2 rounded-full bg-[var(--primary)]" style={{ width: row.width }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Como funciona */}
        <section id="como-funciona" className="scroll-mt-24 border-y border-[var(--border-default)] bg-[var(--bg-surface)]">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
            <div className="max-w-2xl space-y-3">
              <Eyebrow>Como funciona</Eyebrow>
              <h2 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">Três passos, sem complicação</h2>
            </div>
            <ol className="mt-10 grid gap-5 md:grid-cols-3">
              {PASSOS.map((passo, index) => (
                <li key={passo.titulo} className="cj-cartao p-6">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-full bg-[color:var(--primary-soft)] text-[var(--primary)]">
                      <passo.icone size={20} />
                    </span>
                    <span className="text-sm font-bold text-[var(--text-muted)]">Passo {index + 1}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold">{passo.titulo}</h3>
                  <p className="mt-2 text-[0.98rem] leading-relaxed text-[var(--text-secondary)]">{passo.texto}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Recursos */}
        <section id="recursos" className="scroll-mt-24 mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
          <div className="max-w-2xl space-y-3">
            <Eyebrow>Recursos</Eyebrow>
            <h2 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">O que você encontra no app</h2>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {RECURSOS.map((item) => (
              <div key={item.titulo} className="cj-cartao p-6">
                <item.icone size={22} className="text-[var(--primary)]" />
                <h3 className="mt-4 text-lg font-bold">{item.titulo}</h3>
                <p className="mt-2 text-[0.98rem] leading-relaxed text-[var(--text-secondary)]">{item.texto}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Para quem é */}
        <section className="border-y border-[var(--border-default)] bg-[var(--bg-surface)]">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
            <div className="max-w-2xl space-y-3">
              <Eyebrow>Para quem é</Eyebrow>
              <h2 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">Feito para a rotina de quem paga as contas</h2>
            </div>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {PERFIS.map((perfil) => (
                <figure key={perfil.titulo} className="cj-cartao overflow-hidden">
                  <Image
                    src={perfil.foto}
                    alt=""
                    width={720}
                    height={792}
                    sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 260px"
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <figcaption className="p-5">
                    <p className="font-bold">{perfil.titulo}</p>
                    <p className="mt-1 text-[0.95rem] text-[var(--text-secondary)]">{perfil.texto}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* Segurança */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:py-20">
          <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-default)] shadow-[var(--shadow-card)]">
            <Image
              src="/img/landing/capa-seguranca.webp"
              alt="Homem mais velho usando o celular em casa"
              width={1200}
              height={900}
              sizes="(max-width: 1024px) 90vw, 540px"
              className="h-auto w-full object-cover"
            />
          </div>
          <div className="space-y-5">
            <Eyebrow>Segurança</Eyebrow>
            <h2 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">Seus dados e seus pagamentos com cuidado</h2>
            <ul className="space-y-4">
              {[
                { icone: Lock, texto: 'Conexão protegida (HTTPS) em todas as páginas.' },
                { icone: ShieldCheck, texto: 'Pagamentos processados pelo Asaas: os dados do cartão não passam pelos nossos servidores.' },
                { icone: Wallet, texto: 'Sem senha de banco: você decide o que registrar.' },
                { icone: Check, texto: 'Cancelamento da assinatura direto no app, sem precisar falar com ninguém.' },
              ].map((item) => (
                <li key={item.texto} className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--success-bg)] text-[var(--success)]">
                    <item.icone size={16} />
                  </span>
                  <span className="text-[1.02rem] leading-relaxed text-[var(--text-secondary)]">{item.texto}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Planos */}
        <section id="planos" className="scroll-mt-24 border-y border-[var(--border-default)] bg-[var(--bg-surface)]">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
            <div className="mx-auto max-w-2xl space-y-3 text-center">
              <div className="flex justify-center">
                <Eyebrow>Planos</Eyebrow>
              </div>
              <h2 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">Comece grátis e mude quando quiser</h2>
              <p className="text-[var(--text-secondary)]">Sem fidelidade. Pagamento por cartão, Pix ou boleto.</p>
            </div>
            <div className="mt-10 grid gap-5 lg:grid-cols-3">
              {plans.map((plan) => {
                const destaque = plan.code === 'PRO';
                return (
                  <div
                    key={plan.code}
                    className={`cj-cartao flex flex-col p-7 ${destaque ? 'border-2 border-[var(--primary)]' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-xl font-bold">{plan.name}</h3>
                      {destaque ? <span className="cj-selo cj-selo-azul">Mais completo</span> : null}
                    </div>
                    <p className="mt-4">
                      <span className="text-4xl font-bold tracking-[-0.03em]">R$ {formatPrice(plan.price)}</span>
                      <span className="text-[var(--text-secondary)]">/mês</span>
                    </p>
                    <p className="mt-3 text-[0.98rem] leading-relaxed text-[var(--text-secondary)]">{plan.description}</p>
                    <ul className="mt-6 flex-1 space-y-2.5">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5 text-[0.97rem]">
                          <Check size={17} className="mt-0.5 shrink-0 text-[var(--success-icon)]" />
                          {feature}
                        </li>
                      ))}
                    </ul>
                    <Link href={signupHref(plan)} className={`cj-btn mt-7 w-full ${destaque ? '' : 'cj-btn-ghost'}`}>
                      {ctaLabel(plan)}
                    </Link>
                    {plan.code === 'PRO' && plan.trialDays > 0 ? (
                      <p className="mt-3 text-center text-xs text-[var(--text-muted)]">
                        Teste grátis na primeira assinatura com cartão. Cancele antes e nada é cobrado.
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Dúvidas */}
        <section id="duvidas" className="scroll-mt-24 mx-auto w-full max-w-3xl px-5 py-16 sm:px-8 lg:py-20">
          <div className="space-y-3 text-center">
            <div className="flex justify-center">
              <Eyebrow>Dúvidas</Eyebrow>
            </div>
            <h2 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">Perguntas frequentes</h2>
          </div>
          <div className="mt-10 space-y-3">
            {DUVIDAS.map((item) => (
              <details key={item.pergunta} className="cj-cartao cj-faq p-5">
                <summary className="flex items-center justify-between gap-4 font-bold">
                  {item.pergunta}
                  <Plus size={18} className="cj-faq-icone shrink-0 text-[var(--primary)] transition-transform" />
                </summary>
                <p className="mt-3 leading-relaxed text-[var(--text-secondary)]">{item.resposta}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Chamada final */}
        <section className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">
          <div className="cj-cartao grid items-center overflow-hidden lg:grid-cols-2">
            <div className="space-y-5 p-8 sm:p-10">
              <h2 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">Organize o mês da sua casa hoje</h2>
              <p className="cj-lead">Crie a conta grátis em menos de um minuto. Se gostar, assine quando quiser.</p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Link href="/signup" className="cj-btn">
                  Criar conta grátis <ArrowRight size={18} className="cj-seta" />
                </Link>
                <Link href="/demo" className="cj-btn cj-btn-ghost">
                  Ver demonstração
                </Link>
              </div>
            </div>
            <Image
              src="/img/landing/cta-familia.webp"
              alt="Família tomando café da manhã na cozinha"
              width={1280}
              height={720}
              sizes="(max-width: 1024px) 100vw, 560px"
              className="h-full w-full object-cover"
            />
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-default)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-[var(--text-secondary)] sm:flex-row sm:px-8">
          <p>© {new Date().getFullYear()} Cote Finance AI. Uma marca Cote Juros.</p>
          <nav aria-label="Rodapé" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <Link href="/blog" className="hover:text-[var(--text-primary)]">
              Blog
            </Link>
            <Link href="/central-de-ajuda" className="hover:text-[var(--text-primary)]">
              Ajuda
            </Link>
            <Link href="/termos-de-uso" className="hover:text-[var(--text-primary)]">
              Termos
            </Link>
            <Link href="/politica-de-privacidade" className="hover:text-[var(--text-primary)]">
              Privacidade
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

'use client';

import * as React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BellRing,
  Briefcase,
  CalendarClock,
  Check,
  CreditCard,
  HeartHandshake,
  Home,
  LayoutDashboard,
  Lock,
  MessageCircle,
  Mic,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserRound,
  WalletCards,
  X,
} from 'lucide-react';
import { LogoCoteFinance, Marca } from '@/components/brand/marca';
import './landing.css';

/* ------------------------------------------------------------------ */
/* Planos: preço e teste vêm do catálogo; o texto é da página.          */
/* ------------------------------------------------------------------ */

type Codigo = 'FREE' | 'PRO' | 'PREMIUM';
type CatalogPlan = { code: Codigo; name?: string; monthlyPrice: number; annualPrice?: number; trialDays: number };
type Plano = {
  code: Codigo;
  nome: string;
  mensal: number;
  anual: number;
  teste: number;
  para: string;
  itens: string[];
};

const PLANOS_PADRAO: Plano[] = [
  {
    code: 'FREE',
    nome: 'Free',
    mensal: 0,
    anual: 0,
    teste: 0,
    para: 'Para conhecer o app e começar a anotar.',
    itens: ['Até 10 lançamentos por mês no app', 'Até 10 perguntas à IA por mês', 'Painel do mês e categorias automáticas'],
  },
  {
    code: 'PRO',
    nome: 'Pro',
    mensal: 29,
    anual: 290,
    teste: 3,
    para: 'Para lançar tudo pelo WhatsApp e esquecer a planilha.',
    itens: [
      'Lançamentos ilimitados',
      'Lançamentos por áudio ou texto no WhatsApp',
      'Resumos e lembretes de contas no WhatsApp',
      'Até 500 perguntas à IA por mês no app',
      'Metas, dívidas e investimentos',
      'Relatórios completos',
    ],
  },
  {
    code: 'PREMIUM',
    nome: 'Premium',
    mensal: 49,
    anual: 490,
    teste: 0,
    para: 'Para conversar com a IA sobre o seu dinheiro, onde estiver.',
    itens: [
      'Tudo do Pro',
      'Perguntas à IA também pelo WhatsApp, por áudio ou texto',
      'IA sem limite mensal',
      'Previsão de saldo e alertas inteligentes',
    ],
  },
];

function usePlanos() {
  const [planos, setPlanos] = React.useState<Plano[]>(PLANOS_PADRAO);
  React.useEffect(() => {
    let vivo = true;
    fetch('/api/public/plan-catalog', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload: { plans?: CatalogPlan[] } | null) => {
        if (!vivo || !payload?.plans?.length) return;
        setPlanos(
          PLANOS_PADRAO.map((p) => {
            const c = payload.plans?.find((x) => x.code === p.code);
            if (!c || p.code === 'FREE') return p;
            const teste = Number(c.trialDays);
            return {
              ...p,
              nome: c.name || p.nome,
              mensal: Number(c.monthlyPrice) || p.mensal,
              anual: Number(c.annualPrice) || p.anual,
              teste: Number.isFinite(teste) ? teste : p.teste,
            };
          })
        );
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);
  return planos;
}

const brl = (v: number, casas = 0) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

function hrefPlano(p: Plano, anual: boolean) {
  if (p.code === 'FREE') return '/signup?plan=free';
  const base = `/signup?plan=${p.code.toLowerCase()}`;
  if (anual) return `${base}&interval=annual`;
  return p.teste > 0 ? `${base}&trial=true` : base;
}

/* ------------------------------------------------------------------ */
/* Movimento                                                           */
/* ------------------------------------------------------------------ */

type SurgeProps = {
  children: React.ReactNode;
  atraso?: number;
  className?: string;
  as?: 'div' | 'li' | 'article' | 'figure';
};

function Surge({ children, atraso = 0, className, as = 'div' }: SurgeProps) {
  const reduzir = useReducedMotion();
  const props = {
    className,
    initial: reduzir ? false : { opacity: 0, y: 28 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: '-80px' },
    transition: { duration: 0.7, delay: atraso, ease: [0.2, 0.7, 0.2, 1] as const },
  };
  if (as === 'li') return <motion.li {...props}>{children}</motion.li>;
  if (as === 'article') return <motion.article {...props}>{children}</motion.article>;
  if (as === 'figure') return <motion.figure {...props}>{children}</motion.figure>;
  return <motion.div {...props}>{children}</motion.div>;
}

/* ------------------------------------------------------------------ */
/* Telas do app desenhadas em código                                   */
/* ------------------------------------------------------------------ */

function BarraStatus() {
  return (
    <div className="lp-status" aria-hidden="true">
      <span>9:41</span>
      <span className="lp-status-icones">
        <b />
        <i />
      </span>
    </div>
  );
}

function Celular({ children }: { children: React.ReactNode }) {
  return (
    <div className="lp-cel" style={{ position: 'relative' }}>
      <span className="lp-cel-ilha" aria-hidden="true" />
      <div className="lp-cel-tela">{children}</div>
    </div>
  );
}

const ONDA = [6, 10, 16, 9, 20, 13, 24, 15, 9, 18, 22, 12, 7, 15, 21, 11, 17, 8, 13, 19, 10, 6, 12, 8];

function BolhaAudio({ tocando }: { tocando: boolean }) {
  return (
    <div className="lp-bolha lp-bolha-eu">
      <div className="lp-audio">
        <span className="lp-audio-play">
          <Play size={16} fill="currentColor" />
        </span>
        <span className="lp-onda" aria-hidden="true">
          {ONDA.map((h, i) => (
            <motion.span
              key={i}
              className={i < 14 ? 'on' : ''}
              style={{ height: h }}
              animate={tocando ? { scaleY: [1, 0.55, 1] } : { scaleY: 1 }}
              transition={tocando ? { duration: 0.9, repeat: Infinity, delay: i * 0.04 } : { duration: 0.2 }}
            />
          ))}
        </span>
        <span className="lp-audio-dur">0:04</span>
      </div>
      <p className="lp-transcricao">“gastei quarenta e dois e noventa no mercado”</p>
      <span className="lp-bolha-hora">18:42</span>
    </div>
  );
}

function Digitando({ id }: { id: string }) {
  return (
    <motion.div
      key={id}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="lp-bolha lp-bolha-ia lp-digitando"
      aria-hidden="true"
    >
      <span />
      <span />
      <span />
    </motion.div>
  );
}

function ChatWhatsApp() {
  const reduzir = useReducedMotion();
  const [passo, setPasso] = React.useState(5);

  React.useEffect(() => {
    if (reduzir) {
      setPasso(5);
      return;
    }
    // Toca a conversa uma vez e para na última mensagem.
    const tempos = [600, 1600, 1300, 1600, 1400];
    let atual = 0;
    setPasso(0);
    let t: ReturnType<typeof setTimeout>;
    const anda = () => {
      t = setTimeout(() => {
        atual += 1;
        setPasso(atual);
        if (atual < 5) anda();
      }, tempos[atual]);
    };
    anda();
    return () => clearTimeout(t);
  }, [reduzir]);

  const entra = {
    initial: { opacity: 0, y: 10, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, transition: { duration: 0.15 } },
    transition: { duration: 0.35, ease: [0.2, 0.7, 0.2, 1] as const },
  };

  return (
    <>
      <BarraStatus />
      <div className="lp-chat-topo">
        <span className="lp-chat-avatar">
          <Marca tamanho={24} />
        </span>
        <div className="leading-tight">
          <p className="text-[0.86rem] font-bold">Cote Finance AI</p>
          <p className="text-[0.7rem] text-[#667781]">online</p>
        </div>
      </div>
      <div className="lp-chat-corpo">
        <AnimatePresence initial={false} mode="popLayout">
          {passo >= 1 && (
            <motion.div key="a" layout {...entra} className="flex flex-col">
              <BolhaAudio tocando={passo === 1} />
            </motion.div>
          )}
          {passo === 1 && <Digitando key="d1" id="d1" />}
          {passo >= 2 && (
            <motion.div key="b" layout {...entra} className="lp-bolha lp-bolha-ia">
              <span className="lp-ok">
                <Check size={14} strokeWidth={3} /> Lançado
              </span>
              <p className="mt-1">
                Mercado · <b>R$ 42,90</b> · Alimentação
              </p>
              <p className="mt-1.5 text-[0.74rem] text-[#54656f]">Você já usou 68% do que separou para mercado em dezembro.</p>
              <div className="lp-barra mt-1.5">
                <span style={{ width: '68%' }} />
              </div>
              <span className="lp-bolha-hora">18:42</span>
            </motion.div>
          )}
          {passo >= 3 && (
            <motion.div key="c" layout {...entra} className="lp-bolha lp-bolha-eu">
              e a conta de luz?
              <span className="lp-bolha-hora">18:43</span>
            </motion.div>
          )}
          {passo === 3 && <Digitando key="d2" id="d2" />}
          {passo >= 4 && (
            <motion.div key="e" layout {...entra} className="lp-bolha lp-bolha-ia">
              Vence <b>amanhã</b>: R$ 187,40. Te lembro de novo às 9h.
              <span className="lp-bolha-hora">18:43</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="lp-chat-input" aria-hidden="true">
        <div>Mensagem</div>
        <span>
          <Mic size={18} />
        </span>
      </div>
    </>
  );
}

const CATEGORIAS = [
  { nome: 'Moradia', v: 38, cor: 'var(--lp-azul)' },
  { nome: 'Mercado', v: 22, cor: 'var(--lp-ciano)' },
  { nome: 'Transporte', v: 12, cor: '#7a5af8' },
  { nome: 'Delivery', v: 9, cor: 'var(--lp-ambar)' },
];

const CONTAS = [
  { nome: 'Luz', quando: 'amanhã', valor: '187,40', urgente: true },
  { nome: 'Internet', quando: '15/12', valor: '99,90', urgente: false },
  { nome: 'Cartão', quando: '20/12', valor: '842,10', urgente: false },
];

function PainelMes() {
  return (
    <>
      <BarraStatus />
      <div className="lp-painel">
        <div className="flex items-center justify-between pt-1">
          <div>
            <p className="text-[0.7rem] font-semibold text-[var(--lp-suave)]">Olá, Juliana</p>
            <p className="lp-num text-[1.15rem] font-bold">Dezembro</p>
          </div>
          <span className="grid h-8 w-8 place-items-center rounded-full bg-white shadow-sm">
            <BellRing size={15} className="text-[var(--lp-azul)]" />
          </span>
        </div>
        <div className="lp-painel-card lp-painel-saldo">
          <p className="text-[0.7rem] font-semibold opacity-85">Sobra prevista no mês</p>
          <p className="lp-num mt-0.5 text-[1.7rem] font-bold">R$ 1.284,60</p>
          <div className="mt-2 flex gap-3 text-[0.68rem] opacity-90">
            <span>Entrou R$ 5.200,00</span>
            <span>Saiu R$ 3.915,40</span>
          </div>
        </div>
        <div className="lp-painel-card">
          <p className="mb-2 text-[0.72rem] font-bold">Para onde foi</p>
          <div className="flex h-2.5 overflow-hidden rounded-full">
            {CATEGORIAS.map((c) => (
              <span key={c.nome} style={{ width: `${c.v}%`, background: c.cor }} />
            ))}
            <span className="flex-1 bg-[#e6eaf2]" />
          </div>
          <ul className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[0.68rem]">
            {CATEGORIAS.map((c) => (
              <li key={c.nome} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: c.cor }} />
                {c.nome} <b className="ml-auto">{c.v}%</b>
              </li>
            ))}
          </ul>
        </div>
        <div className="lp-painel-card">
          <p className="mb-1.5 text-[0.72rem] font-bold">Próximas contas</p>
          {CONTAS.map((c, i) => (
            <div key={c.nome} className={`flex items-center justify-between py-1.5 ${i ? 'border-t border-[#eef1f5]' : ''}`}>
              <span className="flex w-20 items-center gap-2">
                <span className={`h-1.5 w-1.5 rounded-full ${c.urgente ? 'bg-[#f79009]' : 'bg-[#cfd6e3]'}`} />
                {c.nome}
              </span>
              <span className="text-[var(--lp-suave)]">{c.quando}</span>
              <b className="lp-num">R$ {c.valor}</b>
            </div>
          ))}
        </div>
        <div className="mt-auto flex justify-around rounded-2xl bg-white py-2.5 text-[var(--lp-suave)] shadow-sm" aria-hidden="true">
          <Home size={17} className="text-[var(--lp-azul)]" />
          <LayoutDashboard size={17} />
          <CalendarClock size={17} />
          <UserRound size={17} />
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Conteúdo                                                            */
/* ------------------------------------------------------------------ */

const FATOS = [
  { icone: Mic, texto: 'Áudio ou texto no WhatsApp' },
  { icone: LayoutDashboard, texto: 'Painel do mês em tempo real' },
  { icone: BellRing, texto: 'Lembrete antes de cada vencimento' },
  { icone: X, texto: 'Cancele no app, sem ligar para ninguém' },
];

const PASSOS = [
  { titulo: 'Crie sua conta', texto: 'Grátis, com e-mail. Você já pode lançar gastos e entradas pelo app.' },
  {
    titulo: 'Conecte o WhatsApp',
    texto: 'No Pro ou no Premium, o app mostra um código de 6 dígitos e você responde do seu número. Só ele lança no seu painel.',
  },
  { titulo: 'Fale seus gastos', texto: 'Por áudio ou texto, na hora em que lembrar. A IA entende valor, lugar e categoria e faz o resto.' },
];

const PERFIS = [
  {
    icone: Briefcase,
    titulo: 'Carteira assinada',
    texto: 'Planeje o mês a partir do dia do pagamento e veja quanto ainda pode gastar até o próximo.',
  },
  {
    icone: WalletCards,
    titulo: 'Autônomo e MEI',
    texto: 'Separe o dinheiro do negócio do dinheiro da casa, por mensagem, no fim do expediente.',
  },
  {
    icone: HeartHandshake,
    titulo: 'Casal',
    texto: 'Um painel da casa para os dois acompanharem, sem planilha compartilhada que ninguém atualiza.',
  },
  {
    icone: Home,
    titulo: 'Aposentado',
    texto: 'Benefício, remédios e contas fixas sob controle, com lembrete antes de cada vencimento.',
  },
];

const COMECO = ['Crie a conta grátis', 'Diga quanto entra por mês', 'Cadastre as contas fixas', 'Mande o primeiro gasto por áudio'];

const CONFIANCA = [
  { icone: Lock, titulo: 'Sem senha de banco', texto: 'O app nunca pede a senha do seu banco. Você decide o que entra: por áudio, pelo app ou importando o extrato.' },
  {
    icone: CreditCard,
    titulo: 'Pagamento pelo Asaas',
    texto: 'Cartão, Pix ou boleto processados pelo Asaas. Os dados do cartão não passam pelos nossos servidores.',
  },
  { icone: ShieldCheck, titulo: 'Dados protegidos', texto: 'Conexão segura em todas as páginas e dados tratados conforme a LGPD.' },
  { icone: X, titulo: 'Cancele em dois toques', texto: 'Direto no app, em Assinatura. Sem ligação, sem formulário e sem multa.' },
];

const DUVIDAS = [
  {
    p: 'É grátis mesmo?',
    r: 'É. O plano Free não pede cartão e não expira. Você só paga se quiser o WhatsApp, mais perguntas à IA e lançamentos ilimitados.',
  },
  {
    p: 'Preciso conectar minha conta do banco?',
    r: 'Não. O app não pede senha de banco. Você registra o que quiser, por mensagem ou no app.',
  },
  {
    p: 'Como funciona o áudio no WhatsApp?',
    r: 'Você grava um áudio dizendo o gasto, por exemplo “paguei 35 de Uber”. A IA transcreve, entende valor, lugar e categoria e lança no seu painel. Está nos planos Pro e Premium.',
  },
  {
    p: 'Outra pessoa pode lançar no meu painel?',
    r: 'Só um número confirmado com o código de 6 dígitos que aparece no app.',
  },
  {
    p: 'Como cancelo?',
    r: 'No app, em Assinatura. Sem ligar e sem formulário. O acesso pago continua até o fim do período que você já pagou.',
  },
  { p: 'Quais formas de pagamento?', r: 'Cartão de crédito, Pix ou boleto, processados pelo Asaas.' },
  {
    p: 'O que acontece depois dos 3 dias grátis do Pro?',
    r: 'A assinatura começa no cartão cadastrado. Se cancelar antes do fim do teste, nada é cobrado.',
  },
];

const ENTRADA = [0.2, 0.7, 0.2, 1] as const;

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

export function LandingPage() {
  const planos = usePlanos();
  const [anual, setAnual] = React.useState(false);
  const [rolou, setRolou] = React.useState(false);
  const reduzir = useReducedMotion();

  React.useEffect(() => {
    const onScroll = () => setRolou(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const sobe = (atraso: number) => ({
    initial: reduzir ? false : { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.75, delay: atraso, ease: ENTRADA },
  });
  const flutua = (atraso: number) =>
    reduzir ? {} : { animate: { y: [0, -8, 0] }, transition: { duration: 5, repeat: Infinity, ease: 'easeInOut' as const, delay: atraso } };

  return (
    <div className="lp min-h-screen">
      {/* Topo */}
      <header className="lp-topo" data-rolou={rolou}>
        <div className="lp-wrap flex h-[72px] items-center justify-between gap-4">
          <Link href="/" aria-label="Cote Finance AI, página inicial">
            <LogoCoteFinance />
          </Link>
          <nav aria-label="Seções" className="lp-nav hidden items-center gap-1 lg:flex">
            <a href="#como-funciona">Como funciona</a>
            <a href="#recursos">Recursos</a>
            <a href="#planos">Planos</a>
            <a href="#duvidas">Dúvidas</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/app?auth=login" className="lp-btn lp-btn-claro lp-btn-sm">
              Entrar
            </Link>
            <Link href="/signup?plan=free" className="lp-btn lp-btn-sm hidden sm:inline-flex">
              Criar conta grátis
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="lp-hero">
          <div className="lp-wrap grid items-center gap-8 pb-10 pt-10 lg:grid-cols-[1.08fr_0.92fr] lg:pb-14 lg:pt-12">
            <div className="relative z-10">
              <motion.div {...sobe(0)}>
                <span className="lp-selo">
                  <span className="lp-selo-ponto">
                    <MessageCircle size={14} />
                  </span>
                  Controle financeiro pelo WhatsApp, com IA
                </span>
              </motion.div>
              <motion.h1 className="lp-h1 mt-6" {...sobe(0.08)}>
                Mande um áudio. Seu mês se organiza <span className="lp-it">sozinho.</span>
              </motion.h1>
              <motion.p className="lp-lead mt-6 max-w-[33em]" {...sobe(0.16)}>
                Você fala “gastei 42 no mercado” e pronto: o gasto entra na categoria certa e o painel do mês se atualiza. Sem
                planilha, sem digitar, sem largar no dia 15.
              </motion.p>
              <motion.div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center" {...sobe(0.24)}>
                <Link href="/signup?plan=free" className="lp-btn lp-btn-azul">
                  Criar minha conta grátis <ArrowRight size={18} className="lp-seta" />
                </Link>
                <Link href="/demo" className="lp-btn lp-btn-claro">
                  Ver o app por dentro
                </Link>
              </motion.div>
              <motion.p className="mt-4 text-[0.9rem] text-[var(--lp-suave)]" {...sobe(0.3)}>
                Grátis para sempre no app, sem cartão. WhatsApp no Pro, com 3 dias grátis.
              </motion.p>
            </div>

            {/* Palco com os celulares */}
            <div
              className="lp-palco"
              role="img"
              aria-label="Exemplo: um áudio no WhatsApp vira o lançamento Mercado, R$ 42,90, e o painel do mês mostra a sobra prevista e as próximas contas."
            >
              <div className="absolute left-[46%] top-8 hidden xl:block">
                <motion.div
                  initial={reduzir ? false : { opacity: 0, x: 40, rotate: 10 }}
                  animate={{ opacity: 1, x: 0, rotate: 6 }}
                  transition={{ duration: 0.9, delay: 0.3, ease: ENTRADA }}
                >
                  <Celular>
                    <PainelMes />
                  </Celular>
                </motion.div>
              </div>
              <div className="absolute left-1/2 top-2 -translate-x-1/2 xl:left-[4%] xl:translate-x-0">
                <motion.div
                  initial={reduzir ? false : { opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.9, delay: 0.15, ease: ENTRADA }}
                >
                  <Celular>
                    <ChatWhatsApp />
                  </Celular>
                </motion.div>
                <div className="absolute left-1/2 top-[-22px] z-10 hidden -translate-x-1/2 sm:block lg:hidden">
                  <motion.div className="lp-flutua" {...flutua(0)}>
                    <span className="lp-flutua-icone bg-[#fff4e5] text-[#f79009]">
                      <BellRing size={18} />
                    </span>
                    <span className="leading-tight">
                      <b className="block">Conta de luz vence amanhã</b>
                      <span className="text-[var(--lp-suave)]">R$ 187,40 · lembrete às 9h</span>
                    </span>
                  </motion.div>
                </div>
              </div>

              <div className="absolute bottom-[30px] right-0 z-10 hidden sm:block xl:-right-4">
                <motion.div className="lp-flutua" {...flutua(1.4)}>
                  <span className="lp-flutua-icone bg-[var(--lp-verde-claro)] text-[var(--lp-verde)]">
                    <TrendingUp size={18} />
                  </span>
                  <span className="leading-tight">
                    <b className="block">Sobraram R$ 312 em novembro</b>
                    <span className="text-[var(--lp-suave)]">R$ 140 a mais que em outubro</span>
                  </span>
                </motion.div>
              </div>
              <p className="absolute bottom-0 left-0 right-0 text-center text-[0.75rem] text-[var(--lp-suave)]">
                Telas ilustrativas, com valores de exemplo.
              </p>
            </div>
          </div>
        </section>

        {/* Faixa de fatos */}
        <section className="lp-faixa" aria-label="O que você ganha">
          <ul className="lp-wrap grid grid-cols-1 gap-4 py-6 sm:grid-cols-2 lg:grid-cols-4">
            {FATOS.map(({ icone: Icone, texto }) => (
              <li key={texto}>
                <Icone size={20} />
                {texto}
              </li>
            ))}
          </ul>
        </section>

        {/* Problema: antes e depois */}
        <section className="lp-secao">
          <div className="lp-wrap">
            <Surge className="mx-auto max-w-3xl text-center">
              <span className="lp-eyebrow">A parte que todo mundo larga</span>
              <h2 className="lp-h2 mt-4">
                <span className="block">O salário cai no dia 5.</span> <span className="lp-it block">No dia 20, sumiu.</span>
              </h2>
              <p className="lp-lead mx-auto mt-5 max-w-[38em]">
                Você já tentou planilha e já baixou aplicativo. Durou duas semanas, porque parar para anotar cada café, cada Pix e
                cada pedido de delivery cansa. O problema nunca foi você. Foi ter que anotar.
              </p>
            </Surge>
            <div className="mt-14 grid gap-6 md:grid-cols-2">
              <Surge className="lp-cmp lp-cmp-antes">
                <span className="lp-cmp-rot">
                  <X size={14} className="text-[#d92d20]" /> Do jeito antigo
                </span>
                <div className="lp-nota" aria-hidden="true">
                  <p className="lp-nota-t">Gastos de dezembro</p>
                  <p><s>Mercado</s> <span>R$ 42?</span></p>
                  <p>Pix de R$ 37,00 <span className="lp-nota-q">o que era?</span></p>
                  <p>Luz <span className="lp-nota-r">venceu dia 8</span></p>
                  <p>Delivery, Uber, farmácia <span className="lp-nota-q">anotar depois</span></p>
                  <p className="lp-nota-fim">Fatura do cartão <span className="lp-nota-r">R$ 1.240</span></p>
                </div>
                <p className="lp-h3 mt-6 max-w-[22em]">Comprovante na bolsa, conta de cabeça e susto no fim do mês.</p>
              </Surge>
              <Surge atraso={0.12} className="lp-cmp lp-cmp-depois">
                <span className="lp-cmp-rot">
                  <Check size={14} className="text-[var(--lp-verde)]" /> Com o Cote Finance AI
                </span>
                <div className="lp-cmp-chat" aria-hidden="true">
                  <p className="lp-cmp-bolha">
                    <Mic size={14} /> &ldquo;gastei quarenta e dois e noventa no mercado&rdquo;
                  </p>
                  <div className="lp-cmp-lanc">
                    <p className="lp-cmp-ok">
                      <Check size={14} /> Lançado em Alimentação
                    </p>
                    <p className="lp-cmp-v">R$ 42,90</p>
                    <div className="lp-cmp-barra">
                      <span style={{ width: '68%' }} />
                    </div>
                    <p className="lp-cmp-s">68% do que você separou para mercado em dezembro</p>
                  </div>
                </div>
                <p className="lp-h3 mt-6 max-w-[22em]">Você fala como contaria a um amigo. O mês se monta enquanto você vive.</p>
              </Surge>
            </div>
          </div>
        </section>

        {/* Como funciona */}
        <section id="como-funciona" className="lp-secao lp-escuro scroll-mt-20">
          <div className="lp-wrap">
            <Surge className="max-w-2xl">
              <span className="lp-eyebrow">Como funciona</span>
              <h2 className="lp-h2 mt-4">Três passos. O primeiro leva menos de um minuto.</h2>
            </Surge>
            <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
              {PASSOS.map((p, i) => (
                <Surge as="li" key={p.titulo} atraso={i * 0.1} className="relative">
                  <span className="lp-passo-num" aria-hidden="true">
                    0{i + 1}
                  </span>
                  <div className="mt-3 h-px w-full bg-[var(--lp-linha)]" aria-hidden="true" />
                  <h3 className="lp-h3 mt-5">{p.titulo}</h3>
                  <p className="lp-p mt-2">{p.texto}</p>
                </Surge>
              ))}
            </ol>
          </div>
        </section>

        {/* Recursos em bento */}
        <section id="recursos" className="lp-secao scroll-mt-20">
          <div className="lp-wrap">
            <Surge className="mx-auto max-w-5xl text-center">
              <span className="lp-eyebrow">Recursos</span>
              <h2 className="lp-h2 mt-4">
                <span className="block">Tudo o que uma planilha faria,</span> <span className="lp-it block">se alguém tivesse paciência para ela.</span>
              </h2>
            </Surge>
            <div className="lp-bento mt-14">
              <Surge as="article" className="lp-cartao">
                <div className="max-w-md">
                  <h3 className="lp-h3">Seu mês inteiro numa tela.</h3>
                  <p className="lp-p mt-2">
                    Quanto entrou, quanto saiu, quanto sobra e onde o dinheiro mais escapa. Sem fórmula, sem aba escondida.
                  </p>
                </div>
                <div className="lp-mini grid gap-4 sm:grid-cols-[1.1fr_1fr]" aria-hidden="true">
                  <div className="rounded-2xl bg-white p-4 shadow-sm">
                    <p className="text-[0.75rem] font-semibold text-[var(--lp-suave)]">Sobra prevista</p>
                    <p className="lp-num mt-1 text-[2rem] font-bold">R$ 1.284,60</p>
                    <div className="mt-3 flex items-end gap-1.5" style={{ height: 64 }}>
                      {[40, 55, 35, 62, 48, 70, 58, 80, 66, 74, 60, 88].map((h, i) => (
                        <span
                          key={i}
                          className="flex-1 rounded-md"
                          style={{ height: `${h}%`, background: i === 11 ? 'var(--lp-azul)' : '#dbe7fb' }}
                        />
                      ))}
                    </div>
                  </div>
                  <ul className="space-y-2.5 self-center">
                    {CATEGORIAS.map((c) => (
                      <li key={c.nome}>
                        <div className="flex justify-between text-[0.78rem]">
                          <span>{c.nome}</span>
                          <b>{c.v}%</b>
                        </div>
                        <div className="lp-barra mt-1">
                          <span style={{ width: `${c.v * 2.2}%`, background: c.cor }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </Surge>

              <Surge as="article" atraso={0.08} className="lp-cartao">
                <div>
                  <h3 className="lp-h3">Boleto esquecido é juro pago à toa.</h3>
                  <p className="lp-p mt-2">
                    Atrasar uma conta custa multa de até 2% e juros por dia. O calendário junta as contas do mês e o WhatsApp avisa
                    antes de vencer.
                  </p>
                </div>
                <div className="lp-mini" aria-hidden="true">
                  <div className="grid grid-cols-7 gap-1 text-center text-[0.68rem] font-semibold text-[var(--lp-suave)]">
                    {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
                      <span key={i}>{d}</span>
                    ))}
                    {Array.from({ length: 21 }, (_, i) => i + 7).map((d) => {
                      const marca =
                        d === 13 ? 'bg-[#f79009] text-white' : d === 15 || d === 20 ? 'bg-[#dbe7fb] text-[#0652c7]' : 'text-[var(--lp-tinta)]';
                      return (
                        <span key={d} className={`grid h-7 place-items-center rounded-lg text-[0.72rem] ${marca}`}>
                          {d}
                        </span>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex items-center gap-2 rounded-xl bg-white p-2.5 text-[0.76rem] shadow-sm">
                    <BellRing size={14} className="text-[#f79009]" />
                    <span>
                      <b>Luz</b> vence amanhã · R$ 187,40
                    </span>
                  </div>
                </div>
              </Surge>

              <Surge as="article" className="lp-cartao">
                <div>
                  <h3 className="lp-h3">Pergunte como perguntaria a um amigo.</h3>
                  <p className="lp-p mt-2">
                    “Dá para viajar em julho?” A IA responde com os seus números, não com conselho genérico de internet.
                  </p>
                </div>
                <div className="lp-mini flex flex-col gap-2" aria-hidden="true">
                  <span className="lp-pergunta text-[0.78rem]!">Quanto já foi em delivery?</span>
                  <span className="lp-resposta text-[0.78rem]!">R$ 486,00 em 19 pedidos. É 31% a mais que em novembro.</span>
                </div>
              </Surge>

              <Surge as="article" atraso={0.08} className="lp-cartao">
                <div>
                  <h3 className="lp-h3">Dívida com data para acabar.</h3>
                  <p className="lp-p mt-2">Cadastre o que você deve e acompanhe cada parcela, os juros e quanto falta até a última.</p>
                </div>
                <div className="lp-mini space-y-3" aria-hidden="true">
                  {[
                    { nome: 'Empréstimo pessoal', pagas: 14, total: 24 },
                    { nome: 'Cartão parcelado', pagas: 7, total: 10 },
                  ].map((d) => (
                    <div key={d.nome}>
                      <div className="flex justify-between text-[0.76rem]">
                        <span>{d.nome}</span>
                        <b>
                          {d.pagas} de {d.total}
                        </b>
                      </div>
                      <div className="lp-barra mt-1">
                        <span style={{ width: `${(d.pagas / d.total) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </Surge>

              <Surge as="article" atraso={0.16} className="lp-cartao">
                <div>
                  <h3 className="lp-h3">Meta que você enxerga.</h3>
                  <p className="lp-p mt-2">Viagem, reserva ou carro novo: veja quanto já guardou e quanto falta por mês.</p>
                </div>
                <div className="lp-mini flex items-center gap-4" aria-hidden="true">
                  <svg width="72" height="72" viewBox="0 0 72 72">
                    <circle cx="36" cy="36" r="30" fill="none" stroke="#e6eaf2" strokeWidth="8" />
                    <circle
                      cx="36"
                      cy="36"
                      r="30"
                      fill="none"
                      stroke="var(--lp-azul)"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={`${0.62 * 188.5} 188.5`}
                      transform="rotate(-90 36 36)"
                    />
                    <text x="36" y="41" textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--lp-tinta)">
                      62%
                    </text>
                  </svg>
                  <div className="text-[0.78rem]">
                    <p className="font-bold">Viagem de julho</p>
                    <p className="text-[var(--lp-suave)]">R$ 2.480 de R$ 4.000</p>
                    <p className="mt-1 font-semibold text-[var(--lp-azul)]">Faltam R$ 253 por mês</p>
                  </div>
                </div>
              </Surge>
            </div>
          </div>
        </section>

        {/* Assistente com IA */}
        <section className="lp-secao lp-escuro">
          <div className="lp-wrap">
            <div className="lp-ia grid items-center gap-10 p-8 sm:p-12 lg:grid-cols-2 lg:p-16">
              <Surge>
                <span className="lp-eyebrow">Assistente com IA</span>
                <h2 className="lp-h2 mt-4">
                  Seu dinheiro <span className="lp-it">finalmente responde.</span>
                </h2>
                <p className="lp-lead mt-5">
                  Onde eu mais gastei este mês? Consigo guardar 300 por mês até junho? Quanto já foi em delivery? Pergunte e receba a
                  resposta com os seus números, em segundos.
                </p>
                <p className="lp-claro mt-6 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[0.88rem] font-semibold shadow-sm">
                  <Check size={16} className="text-[var(--lp-verde)]" /> No app, em todos os planos. Pelo WhatsApp, no Premium.
                </p>
              </Surge>
              <Surge atraso={0.1}>
                <div className="lp-app-chat">
                  <div className="flex items-center justify-between border-b border-[var(--lp-linha)] px-5 py-3.5">
                    <span className="flex items-center gap-2 font-bold">
                      <Sparkles size={16} className="text-[var(--lp-azul)]" /> Assistente
                    </span>
                    <span className="rounded-full bg-[var(--lp-fundo)] px-2.5 py-1 text-[0.72rem] font-semibold text-[var(--lp-suave)]">
                      Exemplo
                    </span>
                  </div>
                  <div className="flex flex-col gap-3 p-5">
                    <span className="lp-pergunta">Onde eu mais gastei em novembro?</span>
                    <span className="lp-resposta">
                      Em mercado: <b>R$ 1.120,40</b>, 24% das saídas. Delivery veio em segundo, com R$ 486,00 em 19 pedidos.
                    </span>
                    <span className="lp-pergunta">Dá para guardar 300 por mês até junho?</span>
                    <span className="lp-resposta">
                      Dá, se o delivery ficar abaixo de R$ 350 por mês. Em junho você teria <b>R$ 2.100</b> guardados.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 border-t border-[var(--lp-linha)] px-4 py-3" aria-hidden="true">
                    <span className="flex-1 rounded-full bg-[var(--lp-fundo)] px-4 py-2.5 text-[0.85rem] text-[var(--lp-suave)]">
                      Pergunte sobre o seu dinheiro
                    </span>
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-[var(--lp-azul)] text-white">
                      <ArrowRight size={18} />
                    </span>
                  </div>
                </div>
              </Surge>
            </div>
          </div>
        </section>

        {/* Para quem é */}
        <section className="lp-secao bg-white">
          <div className="lp-wrap">
            <Surge className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <span className="lp-eyebrow">Para quem é</span>
                <h2 className="lp-h2 mt-4">Feito para quem paga as contas da casa.</h2>
              </div>
              <p className="lp-p max-w-sm">Salário fixo, renda que varia ou benefício do INSS: o jeito de anotar é o mesmo, por mensagem.</p>
            </Surge>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {PERFIS.map(({ icone: Icone, titulo, texto }, i) => (
                <Surge key={titulo} atraso={i * 0.08} className="lp-perfil">
                  <span className="lp-perfil-ic">
                    <Icone size={20} />
                  </span>
                  <p className="lp-h3 mt-5">{titulo}</p>
                  <p className="lp-perfil-t">{texto}</p>
                </Surge>
              ))}
            </div>
          </div>
        </section>

        {/* Confiança */}
        <section className="lp-secao lp-escuro">
          <div className="lp-wrap grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
            <Surge>
              <span className="lp-eyebrow">Feito pela Cote Juros</span>
              <h2 className="lp-h2 mt-4">
                Quem passa o dia comparando juros <span className="lp-it">sabe quanto custa se desorganizar.</span>
              </h2>
              <p className="lp-lead mt-5">
                A Cote Juros compara todos os dias as taxas de bancos e financeiras com dados do Banco Central. O Cote Finance AI nasceu
                do mesmo cuidado: mostrar a conta como ela é, sem letra miúda.
              </p>
              <a
                href="https://www.cotejuros.com.br"
                className="mt-6 inline-flex items-center gap-2 font-bold text-[var(--lp-ciano)] hover:underline"
              >
                Conheça a Cote Juros <ArrowRight size={16} />
              </a>
            </Surge>
            <ul className="grid gap-4 sm:grid-cols-2">
              {CONFIANCA.map(({ icone: Icone, titulo, texto }, i) => (
                <Surge as="li" key={titulo} atraso={i * 0.08} className="lp-cartao p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[rgba(69,184,255,0.12)] text-[var(--lp-ciano)]">
                    <Icone size={20} />
                  </span>
                  <h3 className="mt-4 text-[1.08rem] font-bold tracking-[-0.01em]">{titulo}</h3>
                  <p className="lp-p mt-1.5 text-[0.95rem]">{texto}</p>
                </Surge>
              ))}
            </ul>
          </div>
        </section>

        {/* Planos */}
        <section id="planos" className="lp-secao scroll-mt-20 bg-white">
          <div className="lp-wrap">
            <Surge className="mx-auto max-w-3xl text-center">
              <span className="lp-eyebrow">Planos</span>
              <h2 className="lp-h2 mt-4">Comece grátis. Assine quando o app já tiver provado o valor dele.</h2>
              <p className="lp-lead mt-4">Sem fidelidade. Cartão, Pix ou boleto.</p>
              <div className="lp-alterna mt-8" role="group" aria-label="Período de cobrança">
                <button type="button" aria-pressed={!anual} onClick={() => setAnual(false)}>
                  Mensal
                </button>
                <button type="button" aria-pressed={anual} onClick={() => setAnual(true)}>
                  Anual <span className={anual ? 'text-[#7cc4ff]' : 'text-[var(--lp-verde)]'}>· 2 meses grátis</span>
                </button>
              </div>
            </Surge>
            <div className="mt-14 grid items-start gap-6 lg:grid-cols-3">
              {planos.map((p, i) => {
                const destaque = p.code === 'PRO';
                const preco = anual ? p.anual : p.mensal;
                const cta =
                  p.code === 'FREE' ? 'Criar conta grátis' : !anual && p.teste > 0 ? `Testar ${p.teste} dias grátis` : `Assinar o ${p.nome}`;
                const nota =
                  p.code === 'FREE'
                    ? 'Sem cartão.'
                    : !anual && p.teste > 0
                      ? 'No cartão. Cancele antes do fim do teste e nada é cobrado.'
                      : 'Cancele quando quiser.';
                return (
                  <Surge as="article" key={p.code} atraso={i * 0.08} className={`lp-plano ${destaque ? 'lp-plano-destaque' : ''}`}>
                    <div className="flex items-center justify-between">
                      <h3 className="lp-h3">{p.nome}</h3>
                      {destaque ? (
                        <span className="rounded-full bg-[var(--lp-azul)] px-3 py-1 text-[0.75rem] font-bold text-white">Recomendado</span>
                      ) : null}
                    </div>
                    <p className="lp-p mt-2 min-h-[3em] text-[0.95rem]">{p.para}</p>
                    <p className="mt-5 flex items-baseline gap-1.5">
                      <span className="lp-num text-[3rem] font-bold leading-none">R$ {brl(preco)}</span>
                      <span className="font-semibold text-[var(--lp-suave)]">
                        {p.code === 'FREE' ? 'para sempre' : anual ? '/ano' : '/mês'}
                      </span>
                    </p>
                    <p className="mt-1 min-h-[1.5em] text-[0.85rem] text-[var(--lp-suave)]">
                      {p.code !== 'FREE' && anual ? `Equivale a R$ ${brl(p.anual / 12, 2)} por mês` : ''}
                    </p>
                    <Link
                      href={hrefPlano(p, anual)}
                      className={`lp-btn mt-6 w-full ${destaque ? 'lp-btn-azul' : p.code === 'FREE' ? 'lp-btn-claro' : ''}`}
                    >
                      {cta}
                    </Link>
                    <p className="mt-2.5 min-h-[1.4em] text-center text-[0.8rem] text-[var(--lp-suave)]">{nota}</p>
                    <ul className="mt-6 space-y-3 border-t border-[var(--lp-linha)] pt-6 text-[0.95rem]">
                      {p.itens.map((item) => (
                        <li key={item}>
                          <Check size={17} strokeWidth={2.6} />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </Surge>
                );
              })}
            </div>
            <p className="mt-10 text-center text-[0.88rem] text-[var(--lp-suave)]">
              Pagamento processado pelo Asaas · Cartão, Pix ou boleto · Cancele no app quando quiser
            </p>
          </div>
        </section>

        {/* Dúvidas */}
        <section id="duvidas" className="lp-secao scroll-mt-20">
          <div className="lp-wrap grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <Surge>
              <span className="lp-eyebrow">Dúvidas</span>
              <h2 className="lp-h2 mt-4 text-[clamp(1.9rem,3.2vw,2.7rem)]">Perguntas que todo mundo faz antes de começar.</h2>
              <p className="lp-p mt-5">
                Não achou a sua?{' '}
                <Link href="/central-de-ajuda" className="font-bold text-[var(--lp-azul)] hover:underline">
                  Veja a central de ajuda
                </Link>
                .
              </p>
            </Surge>
            <Surge atraso={0.08}>
              <div className="border-t border-[var(--lp-linha)]">
                {DUVIDAS.map((d) => (
                  <details key={d.p} className="lp-faq">
                    <summary>
                      {d.p}
                      <Plus size={22} />
                    </summary>
                    <p>{d.r}</p>
                  </details>
                ))}
              </div>
            </Surge>
          </div>
        </section>

        {/* CTA final */}
        <section className="pb-[104px]">
          <div className="lp-wrap">
            <Surge className="lp-final grid items-stretch lg:grid-cols-[1.1fr_0.9fr]">
              <div className="p-8 sm:p-12 lg:p-16">
                <h2 className="lp-h2 text-white">
                  Daqui a 30 dias, você vai saber para onde foi <span className="lp-it text-white!">cada real</span> do seu salário.
                </h2>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Link href="/signup?plan=free" className="lp-btn lp-btn-branco">
                    Criar minha conta grátis <ArrowRight size={18} className="lp-seta" />
                  </Link>
                  <Link href="/demo" className="lp-btn lp-btn-vazado">
                    Ver demonstração
                  </Link>
                </div>
                <p className="mt-4 text-[0.9rem] text-white/80">Grátis para sempre no app. Sem cartão.</p>
              </div>
              <div className="lp-final-mapa" aria-label="Como começar em 4 passos">
                <p className="lp-final-mapa-t">Seu começo, em 4 passos</p>
                <ol>
                  {COMECO.map((t, k) => (
                    <li key={t} className={k < 2 ? 'feito' : ''}>
                      <span>{k < 2 ? <Check size={14} /> : k + 1}</span>
                      {t}
                    </li>
                  ))}
                </ol>
                <p className="lp-final-mapa-s">Leva uns 5 minutos. O app mostra cada passo.</p>
              </div>
            </Surge>
          </div>
        </section>
      </main>

      {/* Rodapé */}
      <footer className="lp-rodape lp-escuro">
        <div className="lp-wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <LogoCoteFinance />
            <p className="mt-4 max-w-xs text-[0.92rem] text-[var(--lp-texto)]">
              Controle financeiro pelo WhatsApp, com IA. Uma marca{' '}
              <a href="https://www.cotejuros.com.br" className="font-semibold">
                Cote Juros
              </a>
              .
            </p>
          </div>
          <nav aria-label="Produto" className="space-y-2.5 text-[0.92rem]">
            <p className="font-bold text-white">Produto</p>
            <a href="#como-funciona" className="block">
              Como funciona
            </a>
            <a href="#planos" className="block">
              Planos
            </a>
            <Link href="/blog" className="block">
              Blog
            </Link>
            <Link href="/central-de-ajuda" className="block">
              Central de ajuda
            </Link>
          </nav>
          <nav aria-label="Cote Juros" className="space-y-2.5 text-[0.92rem]">
            <p className="font-bold text-white">Cote Juros</p>
            <a href="https://www.cotejuros.com.br" className="block">
              Comparar juros
            </a>
            <a href="https://www.cotejuros.com.br/calculadoras/" className="block">
              Calculadoras
            </a>
            <a href="https://www.cotejuros.com.br/blog/" className="block">
              Guias de crédito
            </a>
          </nav>
          <nav aria-label="Legal" className="space-y-2.5 text-[0.92rem]">
            <p className="font-bold text-white">Legal</p>
            <Link href="/politica-de-privacidade" className="block">
              Privacidade
            </Link>
            <Link href="/termos-de-uso" className="block">
              Termos de uso
            </Link>
            <Link href="/cookies" className="block">
              Cookies
            </Link>
          </nav>
        </div>
        <div className="border-t border-[var(--lp-linha)]">
          <p className="lp-wrap py-6 text-[0.85rem] text-[var(--lp-suave)]">
            © {new Date().getFullYear()} Cote Finance AI. Uma marca Cote Juros.
          </p>
        </div>
      </footer>
    </div>
  );
}

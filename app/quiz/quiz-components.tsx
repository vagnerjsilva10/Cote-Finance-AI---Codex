'use client';

import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Check } from 'lucide-react';

const quizThemeVars = {
  '--cta-primary': 'var(--primary)',
  '--cta-hover': 'var(--primary-hover)',
  '--cta-active': 'var(--primary-active)',
  '--accent-premium': 'var(--primary-hover)',
  '--highlight': 'var(--warning)',
  '--selected-bg': 'var(--selection-bg)',
  '--selected-border': 'var(--primary)',
  '--selected-glow': 'var(--focus-ring)',
} as CSSProperties;

export function QuizContainer({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <main style={quizThemeVars} className={`min-h-dvh overflow-x-clip bg-[var(--bg-app)] text-[var(--text-primary)] ${className}`}>
      <div className="mx-auto w-full max-w-4xl px-4 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-9">{children}</div>
    </main>
  );
}

export function ProgressBar({
  current,
  total,
  label,
  stageText,
}: {
  current: number;
  total: number;
  label: string;
  stageText?: string;
}) {
  const width = total > 0 ? Math.min(100, Math.max(0, (current / total) * 100)) : 0;
  const percentage = Math.round(width);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 text-sm text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between">
        <span className="pr-3 font-medium text-[var(--text-primary)]">{label}</span>
        <span className="text-left text-xs tracking-[0.12em] text-[var(--text-muted)] uppercase sm:text-right">
          Pergunta {Math.min(current, total)} de {total} - {percentage}%
        </span>
      </div>

      <div className="h-3 overflow-hidden rounded-full border border-[var(--border-default)] bg-[var(--bg-hover)]">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${width}%` }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="h-full rounded-full bg-[var(--cta-primary)]"
        />
      </div>

      {stageText ? (
        <motion.p
          key={stageText}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className="text-sm leading-6 text-[var(--text-secondary)]"
        >
          {stageText}
        </motion.p>
      ) : null}
    </div>
  );
}

export function QuestionCard({
  eyebrow,
  eyebrowClassName,
  title,
  children,
  footer,
}: {
  eyebrow?: string;
  eyebrowClassName?: string;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      transition={{ duration: 0.32 }}
      className="rounded-[1.6rem] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] sm:rounded-[2rem] sm:p-8"
    >
      {eyebrow ? (
        <span
          className={`inline-flex max-w-full rounded-full border border-[color:var(--primary-soft)] bg-[color:var(--primary-soft)] px-3 py-1 text-[11px] font-semibold leading-5 tracking-[0.12em] text-[var(--primary)] uppercase ${eyebrowClassName || ''}`}
        >
          {eyebrow}
        </span>
      ) : null}
      <h1 className="mt-4 text-[1.85rem] font-bold leading-tight text-[var(--text-primary)] sm:text-[2.55rem]">{title}</h1>
      <div className="mt-5 sm:mt-6">{children}</div>
      {footer ? <div className="mt-5 sm:mt-6">{footer}</div> : null}
    </motion.section>
  );
}

export function AnswerButton({
  label,
  selected,
  onClick,
  disabled,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <motion.button
      type="button"
      aria-pressed={selected}
      whileHover={disabled ? undefined : { y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.98 }}
      animate={selected ? { scale: [0.98, 1] } : { scale: 1 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-[78px] w-full cursor-pointer items-center justify-between rounded-2xl border px-4 py-4 text-left text-[15px] leading-6 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--selected-glow)] sm:min-h-[82px] sm:px-5 sm:text-base ${
        selected
          ? 'border-[var(--selected-border)] bg-[var(--selected-bg)] text-[var(--text-primary)] shadow-[0_0_0_2px_var(--primary-soft)]'
          : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--field-bg-focus)]'
      } ${disabled ? 'cursor-not-allowed opacity-70' : ''}`}
    >
      <span className={`pr-3 text-balance ${selected ? 'font-bold text-[var(--text-primary)]' : 'font-semibold text-[var(--text-primary)]'}`}>{label}</span>
      <motion.span
        initial={false}
        animate={selected ? { scale: 1, opacity: 1 } : { scale: 0.85, opacity: 0.7 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
          selected
            ? 'border-[var(--selected-border)] bg-[var(--selected-border)] text-white'
            : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-transparent'
        }`}
      >
        <Check size={18} strokeWidth={3} />
      </motion.span>
    </motion.button>
  );
}

export function CTAButton({
  href,
  children,
  onClick,
}: {
  href: string;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-transparent bg-[var(--cta-primary)] px-6 py-3 text-sm font-bold text-white transition-colors duration-200 hover:bg-[var(--cta-hover)] active:translate-y-0 active:scale-[0.99] active:bg-[var(--cta-active)]"
    >
      {children}
      <ArrowRight size={16} />
    </Link>
  );
}

import * as React from 'react';
import {
  CalendarClock,
  CreditCard,
  Landmark,
  LineChart,
  MessageCircle,
  PieChart,
  ReceiptText,
  SearchX,
  Target,
  Wallet,
} from 'lucide-react';
import type { Icone as LucideIcon } from '@/components/ui/tipos';
import { cn } from '@/lib/utils';

/* Estado vazio com a ilustração da marca (ícone em ladrilho azul), sem foto de pessoa. */

export const ICONES_ESTADO_VAZIO = {
  carteira: Wallet,
  lancamento: ReceiptText,
  categoria: PieChart,
  calendario: CalendarClock,
  meta: Target,
  investimento: LineChart,
  divida: CreditCard,
  banco: Landmark,
  busca: SearchX,
  whatsapp: MessageCircle,
} satisfies Record<string, LucideIcon>;

export type IconeEstadoVazio = keyof typeof ICONES_ESTADO_VAZIO;

export function EstadoVazio({
  icone = 'lancamento',
  titulo,
  texto,
  acao,
  compacto,
  className,
}: {
  icone?: IconeEstadoVazio;
  titulo: string;
  texto?: React.ReactNode;
  acao?: React.ReactNode;
  /** Versão menor, para dentro de um card. */
  compacto?: boolean;
  className?: string;
}) {
  const Icone = ICONES_ESTADO_VAZIO[icone];
  return (
    <div
      className={cn(
        'flex flex-col items-center text-center',
        compacto ? 'gap-3 px-4 py-6' : 'gap-4 px-6 py-10 sm:py-12',
        className
      )}
    >
      <div className={cn('ilustra-vazio', compacto && 'ilustra-vazio-p')} aria-hidden="true">
        <span className="ilustra-vazio-anel" />
        <span className="ilustra-vazio-ladrilho">
          <Icone size={compacto ? 22 : 28} strokeWidth={2} />
        </span>
      </div>
      <div className="max-w-md space-y-1.5">
        <p className={cn('font-bold tracking-[-0.02em]', compacto ? 'text-base' : 'text-lg')}>{titulo}</p>
        {texto ? <p className="text-[0.95rem] leading-relaxed text-[var(--text-secondary)]">{texto}</p> : null}
      </div>
      {acao ? <div className="flex flex-wrap justify-center gap-2">{acao}</div> : null}
    </div>
  );
}

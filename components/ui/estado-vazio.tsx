import * as React from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

/* Estado vazio com foto de pessoa (fotos da marca em /public/img/landing). */

export const FOTOS_ESTADO_VAZIO = {
  clt: '/img/landing/perfil-clt.webp',
  autonomo: '/img/landing/perfil-autonomo.webp',
  servidor: '/img/landing/perfil-servidor.webp',
  aposentados: '/img/landing/perfil-aposentados.webp',
  familia: '/img/landing/cta-familia.webp',
  seguranca: '/img/landing/capa-seguranca.webp',
} as const;

export type FotoEstadoVazio = keyof typeof FOTOS_ESTADO_VAZIO;

export function EstadoVazio({
  foto = 'clt',
  titulo,
  texto,
  acao,
  compacto,
  className,
}: {
  foto?: FotoEstadoVazio;
  titulo: string;
  texto?: React.ReactNode;
  acao?: React.ReactNode;
  /** Versão menor, para dentro de um card. */
  compacto?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center text-center',
        compacto ? 'gap-3 px-4 py-6' : 'gap-4 px-6 py-10 sm:py-12',
        className
      )}
    >
      <div
        className={cn(
          'overflow-hidden rounded-full border-4 border-[var(--bg-surface)] shadow-[var(--shadow-card)]',
          compacto ? 'size-20' : 'size-28'
        )}
      >
        <Image
          src={FOTOS_ESTADO_VAZIO[foto]}
          alt=""
          width={224}
          height={224}
          sizes={compacto ? '80px' : '112px'}
          className="h-full w-full object-cover"
        />
      </div>
      <div className="max-w-md space-y-1.5">
        <p className={cn('font-bold tracking-[-0.02em]', compacto ? 'text-base' : 'text-lg')}>{titulo}</p>
        {texto ? <p className="text-[0.95rem] leading-relaxed text-[var(--text-secondary)]">{texto}</p> : null}
      </div>
      {acao ? <div className="flex flex-wrap justify-center gap-2">{acao}</div> : null}
    </div>
  );
}

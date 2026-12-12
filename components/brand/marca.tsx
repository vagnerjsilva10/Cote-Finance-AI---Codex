/* Símbolo das duas setas da Cote, igual ao Marca.astro do site. O recorte entre as setas usa a cor do fundo. */

const SETA = 'M-20 -6.2 H6 V-15.5 L24 0 L6 15.5 V6.2 H-20 Z';

export function Marca({ tamanho = 32, recorte = '#FFFFFF' }: { tamanho?: number; recorte?: string }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <g transform="translate(36.5 36.5) rotate(135)">
        <path d={SETA} fill="#0A6CFF" stroke="#0A6CFF" strokeWidth="2.4" strokeLinejoin="round" />
      </g>
      <g transform="translate(27.5 27.5) rotate(-45)">
        <path d={SETA} fill="#45B8FF" stroke={recorte} strokeWidth="4.4" strokeLinejoin="round" />
        <path d={SETA} fill="#45B8FF" stroke="#45B8FF" strokeWidth="2.4" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function LogoCoteFinance({ tamanho = 30 }: { tamanho?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Marca tamanho={tamanho} />
      <span className="text-[1.25rem] font-extrabold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
        Cote <span className="text-[var(--primary)]">Finance AI</span>
      </span>
    </span>
  );
}

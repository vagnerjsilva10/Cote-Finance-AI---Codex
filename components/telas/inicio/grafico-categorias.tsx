import * as React from 'react';
import type { CategoriaValor } from '@/components/telas/tipos';
import { CORES_GRAFICO, formatarMoeda } from '@/components/telas/formatos';

/* Rosca em SVG puro (sem biblioteca de gráficos) e a legenda em lista, que é o que os leitores de tela leem. */

export function agruparCategorias(categorias: CategoriaValor[], maximo = 4) {
  const ordenadas = [...categorias].filter((item) => item.valor > 0).sort((a, b) => b.valor - a.valor);
  if (ordenadas.length <= maximo + 1) return ordenadas;
  const principais = ordenadas.slice(0, maximo);
  const resto = ordenadas.slice(maximo).reduce((soma, item) => soma + item.valor, 0);
  return [...principais, { nome: 'Outras', valor: resto }];
}

export function GraficoCategorias({ categorias }: { categorias: CategoriaValor[] }) {
  const grupos = agruparCategorias(categorias);
  const total = grupos.reduce((soma, item) => soma + item.valor, 0);
  const raio = 52;
  const circunferencia = 2 * Math.PI * raio;
  let acumulado = 0;

  return (
    <div className="@container">
      <div className="grid grid-cols-1 items-center gap-6 @md:grid-cols-[180px_minmax(0,1fr)]">
        <div className="relative mx-auto size-[180px]" aria-hidden="true">
          <svg viewBox="0 0 140 140" className="size-full -rotate-90">
            <circle cx="70" cy="70" r={raio} fill="none" stroke="var(--bg-secondary)" strokeWidth="18" />
            {grupos.map((grupo, indice) => {
              const fatia = total > 0 ? (grupo.valor / total) * circunferencia : 0;
              const deslocamento = -acumulado;
              acumulado += fatia;
              return (
                <circle
                  key={grupo.nome}
                  cx="70"
                  cy="70"
                  r={raio}
                  fill="none"
                  stroke={CORES_GRAFICO[indice % CORES_GRAFICO.length]}
                  strokeWidth="18"
                  strokeDasharray={`${Math.max(0, fatia - 1.5)} ${circunferencia}`}
                  strokeDashoffset={deslocamento}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[0.78rem] font-semibold text-[var(--text-muted)]">Total</span>
            <span className="text-[1.05rem] font-bold tracking-[-0.02em]">{formatarMoeda(total)}</span>
          </div>
        </div>
        <ul className="space-y-3">
          {grupos.map((grupo, indice) => {
            const percentual = total > 0 ? Math.round((grupo.valor / total) * 100) : 0;
            return (
              <li key={grupo.nome}>
                <div className="flex items-center justify-between gap-3 text-[0.95rem]">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="size-3 shrink-0 rounded-full"
                      style={{ background: CORES_GRAFICO[indice % CORES_GRAFICO.length] }}
                      aria-hidden="true"
                    />
                    <span className="truncate font-semibold">{grupo.nome}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <span className="font-semibold">{formatarMoeda(grupo.valor)}</span>
                    <span className="ml-2 text-[var(--text-muted)]">{percentual}%</span>
                  </span>
                </div>
                <div className="cj-barra mt-1.5" aria-hidden="true">
                  <span style={{ width: `${percentual}%`, background: CORES_GRAFICO[indice % CORES_GRAFICO.length] }} />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

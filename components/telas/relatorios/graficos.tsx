'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { formatarMoeda, formatarPercentual } from '@/components/telas/formatos';

/* Gráficos de barras em HTML puro (sem biblioteca). Cores validadas para daltonismo: azul para entradas e economia,
   vermelho para saídas e para quando faltou dinheiro. Cada barra mostra os valores ao passar o mouse ou focar, e há
   sempre uma tabela com os mesmos números. */

const COR_ENTRADA = 'bg-[var(--chart-balance)]';
const COR_SAIDA = 'bg-[var(--chart-expense)]';
const ALTURA = 192;
const MOEDA_CURTA = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

export type PontoEntradasSaidas = { label: string; income: number; expense: number };
export type PontoEconomia = PontoEntradasSaidas & { savingsRate: number };

/** "01/12-07/12" vira "01/12" no eixo (o intervalo completo aparece na dica e na tabela). */
function rotuloCurto(rotulo: string) {
  return rotulo.split('-')[0];
}

function Legenda({ itens }: { itens: Array<{ nome: string; cor: string }> }) {
  return (
    <ul className="flex flex-wrap gap-4 text-[0.88rem] text-[var(--text-secondary)]" aria-label="Legenda">
      {itens.map((item) => (
        <li key={item.nome} className="flex items-center gap-2">
          <span className={cn('size-3 rounded-[3px]', item.cor)} aria-hidden="true" />
          {item.nome}
        </li>
      ))}
    </ul>
  );
}

type LadoDica = 'inicio' | 'centro' | 'fim';

/** Nas barras das pontas a dica abre para dentro, para não sair da tela no celular. */
function ladoDaDica(indice: number, total: number): LadoDica {
  if (total > 4 && indice < 2) return 'inicio';
  if (total > 4 && indice >= total - 2) return 'fim';
  return 'centro';
}

const POSICAO_DICA: Record<LadoDica, string> = {
  inicio: 'left-0',
  centro: 'left-1/2 -translate-x-1/2',
  fim: 'right-0',
};

function Dica({ children, lado = 'centro' }: { children: React.ReactNode; lado?: LadoDica }) {
  return (
    <div
      role="tooltip"
      className={cn(
        'pointer-events-none invisible absolute bottom-full z-10 mb-2 w-max max-w-[220px] rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-left text-[0.82rem] leading-snug shadow-[var(--shadow-elevated)] group-hover:visible group-focus-visible:visible',
        POSICAO_DICA[lado]
      )}
    >
      {children}
    </div>
  );
}

function TabelaDados({ legenda, cabecalho, linhas }: { legenda: string; cabecalho: string[]; linhas: React.ReactNode[][] }) {
  return (
    <details className="mt-4 text-[0.9rem]">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-[var(--primary-strong)]">
        Ver em tabela
      </summary>
      <div className="mt-2 overflow-x-auto">
        <table className="cj-tabela w-full">
          <caption className="sr-only">{legenda}</caption>
          <thead>
            <tr>
              {cabecalho.map((coluna, indice) => (
                <th key={coluna} scope="col" className={indice > 0 ? 'text-right' : undefined}>
                  {coluna}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha, indice) => (
              <tr key={indice}>
                {linha.map((celula, coluna) => (
                  <td key={coluna} className={cn(coluna > 0 && 'num text-right tabular-nums')}>
                    {celula}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function GraficoEntradasSaidas({ pontos }: { pontos: PontoEntradasSaidas[] }) {
  const maximo = Math.max(0, ...pontos.flatMap((ponto) => [ponto.income, ponto.expense]));
  if (pontos.length === 0 || maximo <= 0) {
    return <p className="text-[0.95rem] text-[var(--text-secondary)]">Ainda não há entradas nem saídas neste período.</p>;
  }
  const altura = (valor: number) => (valor > 0 ? Math.max(2, (valor / maximo) * ALTURA) : 0);

  return (
    <div>
      <Legenda
        itens={[
          { nome: 'Entradas', cor: COR_ENTRADA },
          { nome: 'Saídas', cor: COR_SAIDA },
        ]}
      />
      <div className="mt-4 flex gap-2">
        <div className="relative w-14 shrink-0 text-right text-[0.75rem] text-[var(--text-muted)]" style={{ height: ALTURA }} aria-hidden="true">
          <span className="absolute right-0 top-0 -translate-y-1/2">{MOEDA_CURTA.format(maximo)}</span>
          <span className="absolute right-0 top-1/2 -translate-y-1/2">{MOEDA_CURTA.format(maximo / 2)}</span>
          <span className="absolute bottom-0 right-0 translate-y-1/2">R$ 0</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: ALTURA }}>
            <div className="absolute inset-x-0 top-0 border-t border-dashed border-[var(--border-default)]" aria-hidden="true" />
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[var(--border-default)]" aria-hidden="true" />
            <div className="absolute inset-x-0 bottom-0 border-t border-[var(--border-strong)]" aria-hidden="true" />
            <ul className="absolute inset-0 flex items-end gap-1 sm:gap-2" aria-label="Entradas e saídas por intervalo">
              {pontos.map((ponto, indice) => (
                <li
                  key={ponto.label}
                  tabIndex={0}
                  aria-label={`${ponto.label}: entradas ${formatarMoeda(ponto.income)}, saídas ${formatarMoeda(ponto.expense)}`}
                  className="group relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center gap-[2px] rounded-[var(--radius-sm)] outline-none hover:bg-[var(--bg-secondary)] focus-visible:ring-2 focus-visible:ring-[var(--foco)]"
                >
                  <span className={cn('w-full max-w-[14px] rounded-t-[4px]', COR_ENTRADA)} style={{ height: altura(ponto.income) }} />
                  <span className={cn('w-full max-w-[14px] rounded-t-[4px]', COR_SAIDA)} style={{ height: altura(ponto.expense) }} />
                  <Dica lado={ladoDaDica(indice, pontos.length)}>
                    <span className="block font-semibold">{ponto.label}</span>
                    <span className="block">Entradas: {formatarMoeda(ponto.income)}</span>
                    <span className="block">Saídas: {formatarMoeda(ponto.expense)}</span>
                  </Dica>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-2 flex gap-1 sm:gap-2" aria-hidden="true">
            {pontos.map((ponto, indice) => (
              <span
                key={ponto.label}
                className={cn(
                  'min-w-0 flex-1 truncate text-center text-[0.72rem] text-[var(--text-muted)]',
                  indice % 2 === 1 && 'invisible sm:visible'
                )}
              >
                {rotuloCurto(ponto.label)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <TabelaDados
        legenda="Entradas e saídas por intervalo do período"
        cabecalho={['Intervalo', 'Entradas', 'Saídas']}
        linhas={pontos.map((ponto) => [ponto.label, formatarMoeda(ponto.income), formatarMoeda(ponto.expense)])}
      />
    </div>
  );
}

/** Quanto sobrou das entradas em cada parte do período (taxa de economia). Barra para baixo = gastou mais do que entrou. */
export function GraficoEconomia({ pontos }: { pontos: PontoEconomia[] }) {
  const comEntrada = pontos.filter((ponto) => ponto.income > 0);
  if (comEntrada.length === 0) {
    return <p className="text-[0.95rem] text-[var(--text-secondary)]">Registre entradas para ver quanto sobrou em cada parte do período.</p>;
  }
  const maiorPositivo = Math.max(0, ...comEntrada.map((ponto) => ponto.savingsRate));
  const maiorNegativo = Math.max(0, ...comEntrada.map((ponto) => -ponto.savingsRate));
  const escala = Math.max(1, maiorPositivo + maiorNegativo);
  const alturaTotal = 160;
  const zero = (maiorPositivo / escala) * alturaTotal;

  return (
    <div>
      <Legenda
        itens={[
          { nome: 'Sobrou', cor: COR_ENTRADA },
          { nome: 'Faltou', cor: COR_SAIDA },
        ]}
      />
      <div className="relative mt-4" style={{ height: alturaTotal }}>
        <span className="absolute inset-x-0 border-t border-[var(--border-strong)]" style={{ top: zero }} aria-hidden="true" />
        <ul className="absolute inset-0 flex gap-2" aria-label="Quanto sobrou por intervalo">
        {pontos.map((ponto, indice) => {
          const semEntrada = ponto.income <= 0;
          const valor = semEntrada ? 0 : ponto.savingsRate;
          const altura = Math.max(valor === 0 ? 0 : 2, (Math.abs(valor) / escala) * alturaTotal);
          const texto = semEntrada ? 'Sem entradas' : formatarPercentual(valor, { sinal: true });
          return (
            <li
              key={ponto.label}
              tabIndex={0}
              aria-label={`${ponto.label}: ${semEntrada ? 'sem entradas' : `sobrou ${formatarPercentual(valor)} das entradas`}`}
              className="group relative min-w-0 flex-1 rounded-[var(--radius-sm)] outline-none hover:bg-[var(--bg-secondary)] focus-visible:ring-2 focus-visible:ring-[var(--foco)]"
            >
              <span
                className={cn(
                  'absolute left-1/2 w-full max-w-[28px] -translate-x-1/2',
                  valor >= 0 ? cn('rounded-t-[4px]', COR_ENTRADA) : cn('rounded-b-[4px]', COR_SAIDA)
                )}
                style={valor >= 0 ? { bottom: alturaTotal - zero, height: altura } : { top: zero, height: altura }}
              />
              <Dica lado={ladoDaDica(indice, pontos.length)}>
                <span className="block font-semibold">{ponto.label}</span>
                <span className="block">Entradas: {formatarMoeda(ponto.income)}</span>
                <span className="block">Saídas: {formatarMoeda(ponto.expense)}</span>
                <span className="block">{semEntrada ? 'Sem entradas' : `Sobrou ${formatarPercentual(valor)}`}</span>
              </Dica>
              <span className="sr-only">{texto}</span>
            </li>
          );
        })}
        </ul>
      </div>
      <div className="mt-2 flex gap-2" aria-hidden="true">
        {pontos.map((ponto) => (
          <span key={ponto.label} className="min-w-0 flex-1 text-center">
            <span className="block truncate text-[0.72rem] text-[var(--text-muted)]">{rotuloCurto(ponto.label)}</span>
            <span className="num block text-[0.8rem] font-semibold tabular-nums">
              {ponto.income > 0 ? formatarPercentual(ponto.savingsRate) : '-'}
            </span>
          </span>
        ))}
      </div>
      <TabelaDados
        legenda="Quanto sobrou das entradas por intervalo do período"
        cabecalho={['Intervalo', 'Entradas', 'Saídas', 'Sobrou']}
        linhas={pontos.map((ponto) => [
          ponto.label,
          formatarMoeda(ponto.income),
          formatarMoeda(ponto.expense),
          ponto.income > 0 ? formatarPercentual(ponto.savingsRate) : 'Sem entradas',
        ])}
      />
    </div>
  );
}

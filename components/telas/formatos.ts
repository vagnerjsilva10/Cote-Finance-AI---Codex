/* Formatação usada pelas telas novas (app e /demo). */

const FUSO = 'America/Sao_Paulo';

export function formatarMoeda(valor: number, opcoes?: { sinal?: boolean }) {
  const texto = Math.abs(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  if (opcoes?.sinal) return `${valor < 0 ? '−' : '+'} ${texto}`;
  return valor < 0 ? `− ${texto}` : texto;
}

const NUMERO_PERCENTUAL = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** "29,3%", com o mesmo sinal de menos que formatarMoeda usa. Com sinal, positivo ganha "+". */
export function formatarPercentual(valor: number, opcoes?: { sinal?: boolean }) {
  const texto = `${NUMERO_PERCENTUAL.format(Math.abs(valor))}%`;
  if (valor < 0) return `−${texto}`;
  return opcoes?.sinal && valor > 0 ? `+${texto}` : texto;
}

/** Converte "2026-12-12" ou ISO completo em Date, tratando data pura como meio-dia de Brasília. A API grava a data
    escolhida no formulário ("2026-12-12") como meia-noite UTC; esse caso também é data pura, senão o dia aparece
    como o anterior no Brasil. */
export function paraData(valor: string | null | undefined) {
  if (!valor) return null;
  const meiaNoiteUtc = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.000)?Z$/.exec(valor);
  const texto = meiaNoiteUtc ? meiaNoiteUtc[1] : valor;
  const data = /^\d{4}-\d{2}-\d{2}$/.test(texto) ? new Date(`${texto}T12:00:00-03:00`) : new Date(texto);
  return Number.isNaN(data.getTime()) ? null : data;
}

export function formatarData(valor: string | null | undefined, estilo: 'curta' | 'longa' | 'diaMes' = 'curta') {
  const data = paraData(valor);
  if (!data) return '—';
  if (estilo === 'diaMes') return data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', timeZone: FUSO }).replace('.', '');
  if (estilo === 'longa') return data.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: FUSO });
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: FUSO });
}

/** Chave AAAA-MM-DD no fuso de Brasília. */
export function chaveDia(data: Date) {
  return data.toLocaleDateString('en-CA', { timeZone: FUSO });
}

/** Dias corridos entre hoje e a data (negativo = já passou). */
export function diasAte(valor: string | null | undefined, hoje = new Date()) {
  const data = paraData(valor);
  if (!data) return null;
  const a = new Date(`${chaveDia(hoje)}T12:00:00-03:00`).getTime();
  const b = new Date(`${chaveDia(data)}T12:00:00-03:00`).getTime();
  return Math.round((b - a) / 86400000);
}

export function textoPrazo(dias: number | null) {
  if (dias === null) return '';
  if (dias < 0) return dias === -1 ? 'Venceu ontem' : `Venceu há ${Math.abs(dias)} dias`;
  if (dias === 0) return 'Vence hoje';
  if (dias === 1) return 'Vence amanhã';
  return `Em ${dias} dias`;
}

export function nomeDoMes(data = new Date()) {
  return data.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: FUSO });
}

/** Paleta dos gráficos (auditoria 7.5): azul, cyan, verde, vermelho e cinza. */
export const CORES_GRAFICO = ['#0A6CFF', '#38BDFF', '#12B76A', '#F04438', '#98A2B3'];

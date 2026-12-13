// Leitura de extrato bancário exportado pelo internet banking (OFX ou CSV), sem depender de serviço externo.
// Tudo roda no navegador: o arquivo vira uma lista de lançamentos que o usuário confere antes de importar.

export type LinhaExtrato = {
  /** identificador estável do lançamento no arquivo (FITID do OFX ou hash de data+valor+descrição) */
  id: string;
  data: string; // AAAA-MM-DD
  descricao: string;
  /** positivo = entrada, negativo = saída */
  valor: number;
};

export type ResultadoExtrato = {
  formato: 'ofx' | 'csv';
  linhas: LinhaExtrato[];
  banco?: string;
  saldoFinal?: number;
  avisos: string[];
};

const limpa = (s: string) => s.replace(/\s+/g, ' ').trim();

// hash curto e determinístico (FNV-1a) para deduplicar lançamentos sem FITID
function hash(txt: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < txt.length; i++) {
    h ^= txt.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** "1.234,56" | "1234.56" | "-R$ 42,90" | "(42,90)" -> número */
export function lerValor(bruto: string): number | null {
  let s = String(bruto || '').trim();
  if (!s) return null;
  let negativo = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s) || /\bD$/i.test(s);
  s = s.replace(/[()R$\s]/g, '').replace(/[CD]$/i, '').replace(/^-|-$/g, '');
  if (s.startsWith('+')) s = s.slice(1);
  if (!/\d/.test(s)) return null;
  const virgula = s.lastIndexOf(',');
  const ponto = s.lastIndexOf('.');
  if (virgula > ponto) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  if (n < 0) negativo = true;
  return Math.round(Math.abs(n) * 100) / 100 * (negativo ? -1 : 1);
}

/** "31/12/2026" | "2026-12-31" | "20261231..." | "31/12/26" -> "2026-12-31" */
export function lerData(bruto: string): string | null {
  const s = String(bruto || '').trim();
  let m = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const ano = m[3].length === 2 ? `20${m[3]}` : m[3];
    const mes = m[2].padStart(2, '0');
    const dia = m[1].padStart(2, '0');
    if (+mes > 12 || +dia > 31) return null;
    return `${ano}-${mes}-${dia}`;
  }
  return null;
}

// ---------- OFX (1.x SGML e 2.x XML) ----------
function tag(bloco: string, nome: string) {
  const m = bloco.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, 'i'));
  return m ? limpa(m[1]) : '';
}

export function lerOfx(texto: string): ResultadoExtrato {
  const avisos: string[] = [];
  const blocos = texto.split(/<STMTTRN>/i).slice(1).map((b) => b.split(/<\/STMTTRN>/i)[0]);
  const linhas: LinhaExtrato[] = [];
  for (const b of blocos) {
    const data = lerData(tag(b, 'DTPOSTED'));
    const valor = lerValor(tag(b, 'TRNAMT'));
    if (!data || valor === null || valor === 0) continue;
    const descricao = limpa([tag(b, 'MEMO'), tag(b, 'NAME')].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ')) || 'Lançamento do extrato';
    const fitid = tag(b, 'FITID');
    linhas.push({ id: fitid ? `ofx:${fitid}` : `ofx:${hash(`${data}|${valor}|${descricao}`)}`, data, descricao, valor });
  }
  if (!blocos.length) avisos.push('Não encontramos lançamentos neste arquivo OFX.');
  const saldo = lerValor(tag(texto.split(/<LEDGERBAL>/i)[1] || '', 'BALAMT'));
  const org = tag(texto, 'ORG') || tag(texto, 'BANKID');
  return { formato: 'ofx', linhas, banco: org || undefined, saldoFinal: saldo ?? undefined, avisos };
}

// ---------- CSV ----------
function separaCsv(linha: string, sep: string) {
  const out: string[] = [];
  let cur = '';
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (aspas && linha[i + 1] === '"') { cur += '"'; i++; } else aspas = !aspas;
    } else if (c === sep && !aspas) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * CSV de banco: acha sozinho as colunas de data, valor e descrição (Nubank, Inter, Itaú, C6, Mercado Pago...).
 * `cartao`: em fatura de cartão o gasto vem positivo; marcado, o sinal é invertido.
 */
export function lerCsv(texto: string, opcoes: { cartao?: boolean } = {}): ResultadoExtrato {
  const avisos: string[] = [];
  const brutas = texto.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (brutas.length < 2) return { formato: 'csv', linhas: [], avisos: ['O arquivo está vazio ou tem só o cabeçalho.'] };
  const amostra = brutas.slice(0, 5).join('\n');
  const sep = (amostra.match(/;/g) || []).length >= (amostra.match(/,/g) || []).length / 2 && amostra.includes(';') ? ';' : amostra.includes('\t') ? '\t' : ',';
  const linhas = brutas.map((l) => separaCsv(l, sep));
  // cabeçalho = primeira linha (entre as 10 primeiras) que não tem data na 1ª coluna parecida com data
  let ini = linhas.findIndex((l, i) => i < 10 && l.some((c) => /data|date/i.test(norm(c))));
  if (ini < 0) ini = 0;
  const cab = linhas[ini].map(norm);
  const corpo = linhas.slice(ini + 1).filter((l) => l.length >= 2);
  const acha = (re: RegExp) => cab.findIndex((c) => re.test(c));
  let iData = acha(/^(data|date)|data (do )?lancamento|data mov/);
  let iValor = acha(/^(valor|amount|value)|valor \(r\$\)|quantia/);
  const iIdent = acha(/^identificador|^id$|^codigo/);
  // descrição pode vir em duas colunas (Inter: Histórico + Descrição): junta as que existirem
  let iDescs = cab.map((c, k) => (/descri|historico|title|titulo|estabelecimento|detalhe|^lancamento$/.test(c) ? k : -1)).filter((k) => k >= 0);
  let iDesc = iDescs[0] ?? -1;
  // sem cabeçalho reconhecível: deduz pelas células
  if (iData < 0) iData = corpo[0]?.findIndex((c) => lerData(c)) ?? -1;
  if (iValor < 0) iValor = corpo[0]?.findIndex((c, k) => k !== iData && /\d/.test(c) && lerValor(c) !== null && !lerData(c)) ?? -1;
  if (iDesc < 0) {
    const medias = (corpo[0] || []).map((_, k) => (k === iData || k === iValor ? -1 : corpo.slice(0, 20).reduce((s, l) => s + (l[k] || '').replace(/[\d.,\s-]/g, '').length, 0)));
    iDesc = medias.indexOf(Math.max(...medias));
    iDescs = [iDesc];
  }
  iDescs = iDescs.filter((k) => k !== iData && k !== iValor && k !== iIdent).slice(0, 2);
  // colunas separadas de crédito e débito (alguns bancos)
  const iCred = acha(/credito|entrada/);
  const iDeb = acha(/debito|saida/);
  if ((iValor < 0 && (iCred < 0 || iDeb < 0)) || iData < 0) {
    return { formato: 'csv', linhas: [], avisos: ['Não reconhecemos as colunas de data e valor. Exporte o extrato em OFX, se o seu banco oferecer.'] };
  }
  const out: LinhaExtrato[] = [];
  const vistos = new Map<string, number>();
  for (const l of corpo) {
    const data = lerData(l[iData] || '');
    let valor: number | null;
    if (iValor >= 0) valor = lerValor(l[iValor] || '');
    else {
      const c = lerValor(l[iCred] || '') || 0;
      const d = lerValor(l[iDeb] || '') || 0;
      valor = Math.abs(c) - Math.abs(d);
    }
    if (!data || valor === null || valor === 0) continue;
    if (opcoes.cartao) valor = -valor;
    const descricao = limpa(iDescs.map((k) => limpa(l[k] || '')).filter(Boolean).join(' · ')) || 'Lançamento do extrato';
    if (/^(saldo|saldo anterior|saldo do dia|saldo final|total)\b/i.test(norm(descricao))) continue;
    // lançamentos idênticos no mesmo dia (dois cafés de R$ 5): numera para não virar um só
    const base = `${data}|${valor}|${norm(descricao)}`;
    const n = (vistos.get(base) || 0) + 1;
    vistos.set(base, n);
    const ident = iIdent >= 0 ? limpa(l[iIdent] || '') : '';
    out.push({ id: ident ? `csv:id:${ident}` : `csv:${hash(base)}:${n}`, data, descricao, valor });
  }
  if (!out.length) avisos.push('Nenhum lançamento com data e valor foi encontrado.');
  return { formato: 'csv', linhas: out, avisos };
}

export function lerExtrato(nome: string, texto: string, opcoes: { cartao?: boolean } = {}): ResultadoExtrato {
  if (/\.ofx$/i.test(nome) || /<OFX>|OFXHEADER/i.test(texto.slice(0, 2000))) return lerOfx(texto);
  return lerCsv(texto, opcoes);
}

/** OFX de banco brasileiro costuma vir em Latin-1: tenta UTF-8 e cai para windows-1252 se aparecer caractere quebrado. */
export async function lerArquivoTexto(arquivo: File): Promise<string> {
  const buf = await arquivo.arrayBuffer();
  const utf8 = new TextDecoder('utf-8').decode(buf);
  if (!utf8.includes('\uFFFD')) return utf8;
  return new TextDecoder('windows-1252').decode(buf);
}

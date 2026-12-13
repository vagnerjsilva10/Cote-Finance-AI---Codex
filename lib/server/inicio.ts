import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import type { InicioPayload, PassoComecar } from '@/lib/inicio-tipos';
import { tipoCarteiraPeloNome } from '@/lib/tipo-carteira';

export type { InicioPayload, PassoComecar };

/*
  Tudo o que a tela Início mostra, calculado no servidor a partir dos dados reais do workspace, numa chamada só.
  Regras:
  - Mês no fuso de Brasília (UTC-3, sem horário de verão desde 2019).
  - "Entradas/Saídas do mês" e "Gastos por categoria" usam o mesmo filtro (confirmados, pela data do lançamento),
    então o gráfico sempre fecha com o total de saídas.
  - "Disponível" = carteiras de dinheiro e banco. Cartão de crédito e investimento ficam à parte.
  - Previsão do fim do mês = disponível + a receber até o fim do mês − a pagar até o fim do mês (inclui vencidas).
  - Livre por dia = previsão ÷ dias que faltam no mês (contando hoje); nunca negativo.
  - "Ajuste de saldo" (diferença entre o app e o banco) muda o saldo, mas não conta como entrada ou saída do mês.
  - Dívidas comuns (tabela Debt) ficam fora da previsão: o app guarda nelas só o saldo devedor e o dia do vencimento,
    sem o valor da parcela, e o lançamento pendente que a sincronização cria ("debt:<id>") leva o saldo inteiro.
    Elas aparecem no cartão de dívidas, com o juro do mês. Contas fixas (RecurringDebt) entram normalmente.
*/

const OFFSET_MS = 3 * 60 * 60 * 1000; // Brasília = UTC-3
const DIA_MS = 24 * 60 * 60 * 1000;

const n = (v: unknown) => {
  const x = typeof v === 'object' && v !== null && 'toNumber' in (v as any) ? (v as any).toNumber() : Number(v ?? 0);
  return Number.isFinite(x) ? Math.round(x * 100) / 100 : 0;
};

/** início do dia (00:00 de Brasília) de uma data, em UTC */
function inicioDoDia(d: Date) {
  const local = new Date(d.getTime() - OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + OFFSET_MS);
}

function limitesDoMes(agora: Date, deslocamento = 0) {
  const local = new Date(agora.getTime() - OFFSET_MS);
  const ano = local.getUTCFullYear();
  const mes = local.getUTCMonth() + deslocamento;
  const inicio = new Date(Date.UTC(ano, mes, 1) + OFFSET_MS);
  const fim = new Date(Date.UTC(ano, mes + 1, 1) + OFFSET_MS - 1);
  return { inicio, fim, diasNoMes: Math.round((fim.getTime() + 1 - inicio.getTime()) / DIA_MS) };
}

const chaveDia = (d: Date) => new Date(d.getTime() - OFFSET_MS).toISOString().slice(0, 10);

type LinhaPendente = { id: string; description: string; amount: unknown; type: string; quando: Date; categoria: string | null };

// Contas lançadas à mão na agenda (FinancialEvent MANUAL), com recorrência simples expandida na janela.
async function contasManuais(workspaceId: string, de: Date, ate: Date) {
  const eventos = await prisma.financialEvent
    .findMany({
      where: {
        workspace_id: workspaceId,
        source_type: 'MANUAL',
        type: { in: ['FIXED_BILL', 'EXPECTED_INCOME', 'CARD_BILL', 'INSTALLMENT', 'SUBSCRIPTION'] },
        status: { notIn: ['CANCELED', 'CANCELLED'] },
        date: { lte: ate },
        OR: [{ end_date: null }, { end_date: { gte: de } }],
      },
      include: { occurrence_overrides: { where: { occurrence_date: { gte: de, lte: ate } } } },
      take: 200,
    })
    .catch(() => []);

  const out: Array<{ id: string; titulo: string; quando: Date; valor: number; fluxo: 'entrada' | 'saida'; categoria: string | null }> = [];
  for (const ev of eventos) {
    const fluxo = ev.type === 'EXPECTED_INCOME' ? 'entrada' : 'saida';
    const datas: Date[] = [];
    if (!ev.is_recurring || ev.recurrence === 'NONE') {
      if (['PENDING', 'OVERDUE'].includes(ev.status) && ev.date >= de && ev.date <= ate) datas.push(ev.date);
    } else {
      const passo = Math.max(1, ev.recurrence_interval || 1);
      let d = new Date(ev.date);
      for (let i = 0; i < 400 && d <= ate; i++) {
        if (d >= de && (!ev.end_date || d <= ev.end_date)) datas.push(new Date(d));
        if (ev.recurrence === 'DAILY') d = new Date(d.getTime() + passo * DIA_MS);
        else if (ev.recurrence === 'WEEKLY') d = new Date(d.getTime() + passo * 7 * DIA_MS);
        else if (ev.recurrence === 'YEARLY') d = new Date(Date.UTC(d.getUTCFullYear() + passo, d.getUTCMonth(), d.getUTCDate(), d.getUTCHours()));
        else d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + passo, d.getUTCDate(), d.getUTCHours()));
      }
    }
    for (const quando of datas) {
      const ov = ev.occurrence_overrides.find((o) => chaveDia(o.occurrence_date) === chaveDia(quando));
      if (ov?.is_deleted) continue;
      const st = String(ov?.status || (ev.is_recurring ? 'PENDING' : ev.status)).toUpperCase();
      if (!['PENDING', 'OVERDUE'].includes(st)) continue;
      out.push({ id: `ev:${ev.id}:${chaveDia(quando)}`, titulo: ov?.title || ev.title, quando, valor: n(ov?.amount ?? ev.amount), fluxo, categoria: ev.category });
    }
  }
  return out;
}

export async function montarInicio(workspaceId: string, agora = new Date()): Promise<InicioPayload> {
  const mes = limitesDoMes(agora);
  const anterior = limitesDoMes(agora, -1);
  const hoje = inicioDoDia(agora);
  const diaDoMes = Math.floor((hoje.getTime() - mes.inicio.getTime()) / DIA_MS) + 1;
  const diasRestantes = Math.max(1, mes.diasNoMes - diaDoMes + 1);
  const janelaFim = new Date(hoje.getTime() + 31 * DIA_MS - 1);
  const atrasoMax = new Date(hoje.getTime() - 120 * DIA_MS); // vencidas dos últimos 4 meses
  const fimComparacao = new Date(anterior.inicio.getTime() + (agora.getTime() - mes.inicio.getTime()));

  const [carteiras, totaisMes, totaisAnterior, categorias, pendentes, ultimos, dividas, metas, preferencia, workspace, contagens, manuais] =
    await Promise.all([
      prisma.wallet.findMany({ where: { workspace_id: workspaceId }, select: { id: true, name: true, type: true, balance: true }, orderBy: { name: 'asc' } }),
      prisma.$queryRaw<Array<{ entradas: unknown; saidas: unknown }>>(Prisma.sql`
        SELECT COALESCE(SUM(CASE WHEN "type" IN ('INCOME','PIX_IN') THEN "amount" ELSE 0 END),0) AS entradas,
               COALESCE(SUM(CASE WHEN "type" IN ('EXPENSE','PIX_OUT') THEN "amount" ELSE 0 END),0) AS saidas
        FROM "Transaction"
        WHERE "workspace_id" = ${workspaceId} AND COALESCE("status",'CONFIRMED') = 'CONFIRMED' AND "description" <> 'Ajuste de saldo'
          AND "date" >= ${mes.inicio} AND "date" <= ${mes.fim}`),
      prisma.$queryRaw<Array<{ saidas: unknown }>>(Prisma.sql`
        SELECT COALESCE(SUM("amount"),0) AS saidas FROM "Transaction"
        WHERE "workspace_id" = ${workspaceId} AND COALESCE("status",'CONFIRMED') = 'CONFIRMED' AND "description" <> 'Ajuste de saldo'
          AND "type" IN ('EXPENSE','PIX_OUT') AND "date" >= ${anterior.inicio} AND "date" <= ${fimComparacao}`),
      prisma.$queryRaw<Array<{ nome: string | null; cor: string | null; total: unknown }>>(Prisma.sql`
        SELECT c."name" AS nome, c."color" AS cor, SUM(t."amount") AS total
        FROM "Transaction" t LEFT JOIN "Category" c ON c."id" = t."category_id"
        WHERE t."workspace_id" = ${workspaceId} AND COALESCE(t."status",'CONFIRMED') = 'CONFIRMED' AND t."description" <> 'Ajuste de saldo'
          AND t."type" IN ('EXPENSE','PIX_OUT') AND t."date" >= ${mes.inicio} AND t."date" <= ${mes.fim}
        GROUP BY c."name", c."color" ORDER BY total DESC`),
      prisma.$queryRaw<LinhaPendente[]>(Prisma.sql`
        SELECT t."id", t."description", t."amount", t."type", COALESCE(t."due_date", t."date") AS quando, c."name" AS categoria
        FROM "Transaction" t LEFT JOIN "Category" c ON c."id" = t."category_id"
        WHERE t."workspace_id" = ${workspaceId} AND t."status" = 'PENDING'
          AND t."type" IN ('INCOME','EXPENSE','PIX_IN','PIX_OUT')
          AND NOT (COALESCE(t."origin_type",'') = 'DEBT' AND COALESCE(t."origin_id",'') LIKE 'debt:%')
          AND COALESCE(t."due_date", t."date") >= ${atrasoMax} AND COALESCE(t."due_date", t."date") <= ${janelaFim}
        ORDER BY quando ASC LIMIT 300`),
      prisma.transaction.findMany({
        where: { workspace_id: workspaceId, status: 'CONFIRMED', type: { in: ['INCOME', 'EXPENSE', 'TRANSFER', 'PIX_IN', 'PIX_OUT'] }, date: { lte: new Date(hoje.getTime() + DIA_MS) } },
        orderBy: [{ date: 'desc' }, { created_at: 'desc' }],
        take: 6,
        select: { id: true, description: true, amount: true, type: true, date: true, status: true, category: { select: { name: true } }, wallet: { select: { name: true } } },
      }),
      prisma.debt.findMany({ where: { workspace_id: workspaceId, status: { notIn: ['PAID'] } }, select: { remaining_amount: true, interest_rate_monthly: true } }),
      prisma.goal.findMany({ where: { workspace_id: workspaceId }, orderBy: { created_at: 'desc' }, take: 6 }),
      prisma.workspacePreference.findUnique({ where: { workspace_id: workspaceId } }).catch(() => null),
      prisma.workspace.findUnique({ where: { id: workspaceId }, select: { whatsapp_status: true } }),
      prisma.$queryRaw<Array<{ despesas: bigint; receitas: bigint; importados: bigint; regras_receita: bigint; contas_fixas: bigint; eventos: bigint; metas: bigint }>>(Prisma.sql`
        SELECT
          (SELECT COUNT(*) FROM "Transaction" WHERE "workspace_id" = ${workspaceId} AND "type" IN ('EXPENSE','PIX_OUT') AND "origin_type" IN ('MANUAL','SYSTEM')) AS despesas,
          (SELECT COUNT(*) FROM "Transaction" WHERE "workspace_id" = ${workspaceId} AND "type" IN ('INCOME','PIX_IN')) AS receitas,
          (SELECT COUNT(*) FROM "Transaction" WHERE "workspace_id" = ${workspaceId} AND "origin_type" IN ('IMPORT','OPEN_FINANCE')) AS importados,
          (SELECT COUNT(*) FROM "RecurrenceRule" WHERE "workspace_id" = ${workspaceId} AND "kind" = 'INCOME' AND "status" = 'ACTIVE') AS regras_receita,
          (SELECT COUNT(*) FROM "RecurringDebt" WHERE "workspace_id" = ${workspaceId} AND "status" = 'ACTIVE') AS contas_fixas,
          (SELECT COUNT(*) FROM "FinancialEvent" WHERE "workspace_id" = ${workspaceId} AND "source_type" = 'MANUAL') AS eventos,
          (SELECT COUNT(*) FROM "Goal" WHERE "workspace_id" = ${workspaceId}) AS metas`),
      contasManuais(workspaceId, atrasoMax, janelaFim),
    ]);

  // ---------- saldo ----------
  // Carteiras antigas foram todas gravadas como BANK (o formulário não tinha tipo): nesse caso vale o nome
  // ("Cartão de crédito", "Reserva"), para o cartão e a reserva não entrarem no disponível.
  const listaCarteiras = carteiras.map((c) => ({
    id: c.id,
    nome: c.name,
    tipo: c.type === 'BANK' || !c.type ? tipoCarteiraPeloNome(c.name) : c.type,
    saldo: n(c.balance),
  }));
  const disponivel = n(listaCarteiras.filter((c) => c.tipo !== 'CREDIT_CARD' && c.tipo !== 'INVESTMENT').reduce((s, c) => s + c.saldo, 0));
  const investido = n(listaCarteiras.filter((c) => c.tipo === 'INVESTMENT').reduce((s, c) => s + c.saldo, 0));
  const cartao = n(listaCarteiras.filter((c) => c.tipo === 'CREDIT_CARD').reduce((s, c) => s + c.saldo, 0));

  // ---------- mês ----------
  const entradas = n(totaisMes[0]?.entradas);
  const saidas = n(totaisMes[0]?.saidas);
  const saidasAnt = n(totaisAnterior[0]?.saidas);

  // ---------- contas (pendentes do sistema + manuais da agenda) ----------
  const todas = [
    ...pendentes.map((p) => ({
      id: p.id,
      titulo: p.description,
      quando: new Date(p.quando),
      valor: Math.abs(n(p.amount)),
      fluxo: (['INCOME', 'PIX_IN'].includes(p.type) ? 'entrada' : 'saida') as 'entrada' | 'saida',
      categoria: p.categoria,
    })),
    ...manuais,
  ].sort((a, b) => a.quando.getTime() - b.quando.getTime());

  const fimMes = mes.fim.getTime();
  let aPagar = 0;
  let aReceber = 0;
  let vencQtd = 0;
  let vencTotal = 0;
  for (const c of todas) {
    const vencida = c.quando.getTime() < hoje.getTime();
    if (c.fluxo === 'saida' && vencida) { vencQtd++; vencTotal += c.valor; }
    if (c.quando.getTime() <= fimMes) {
      if (c.fluxo === 'saida') aPagar += c.valor;
      else if (!vencida) aReceber += c.valor; // entrada atrasada não conta como dinheiro certo
    }
  }
  aPagar = n(aPagar);
  aReceber = n(aReceber);
  const previsao = n(disponivel + aReceber - aPagar);
  const livrePorDia = n(Math.max(0, previsao) / diasRestantes);

  // ---------- dívidas e metas ----------
  const emAberto = n(dividas.reduce((s, d) => s + n(d.remaining_amount), 0));
  const jurosMes = n(dividas.reduce((s, d) => s + n(d.remaining_amount) * (n(d.interest_rate_monthly) / 100), 0));
  const listaMetas = metas.map((m) => {
    const alvo = n(m.target_amount);
    const atual = n(m.current_amount);
    let aporteMensal: number | null = null;
    if (m.deadline && alvo > atual) {
      const meses = Math.max(1, Math.ceil((m.deadline.getTime() - agora.getTime()) / (30.4375 * DIA_MS)));
      aporteMensal = n((alvo - atual) / meses);
    }
    return { id: m.id, nome: m.name, alvo, atual, prazo: m.deadline ? chaveDia(m.deadline) : null, aporteMensal };
  });

  // ---------- como começar (cada passo conferido nos dados) ----------
  const k = contagens[0] || ({} as any);
  const num = (v: unknown) => Number(v ?? 0);
  const temSaldo = listaCarteiras.some((c) => c.saldo !== 0);
  const passos: PassoComecar[] = [
    { id: 'saldo', titulo: 'Informe quanto tem hoje', texto: 'O saldo de cada conta é o ponto de partida de todas as contas do app.', feito: temSaldo, href: '/app/carteiras', acao: 'Informar saldo' },
    { id: 'renda', titulo: 'Diga quanto entra por mês', texto: 'Com o salário cadastrado, o app prevê o fim do mês e quanto você pode gastar por dia.', feito: num(k.receitas) > 0 || num(k.regras_receita) > 0, href: '/app/lancamentos?novo=receita', acao: 'Cadastrar renda' },
    { id: 'contas', titulo: 'Cadastre as contas fixas', texto: 'Aluguel, luz, internet, cartão: o app avisa antes de cada vencimento.', feito: num(k.contas_fixas) > 0 || num(k.eventos) > 0, href: '/app/dividas?novo=conta-fixa', acao: 'Cadastrar contas' },
    { id: 'gasto', titulo: 'Registre o primeiro gasto', texto: 'Pelo botão Novo lançamento, por áudio no WhatsApp ou importando o extrato do banco.', feito: num(k.despesas) > 0 || num(k.importados) > 0, href: '/app/lancamentos?novo=1', acao: 'Registrar gasto' },
    { id: 'extrato', titulo: 'Traga o extrato do banco', texto: 'Importe o arquivo OFX ou CSV do banco, ou conecte o banco pelo Open Finance no plano Pro. O mês se monta com os valores reais.', feito: num(k.importados) > 0, href: '/app/carteiras?importar=1', acao: 'Importar extrato' },
    { id: 'whatsapp', titulo: 'Conecte o WhatsApp', texto: 'Mande "gastei 42 no mercado" e o lançamento entra sozinho.', feito: String(workspace?.whatsapp_status || '').toUpperCase() === 'CONNECTED', href: '/app/whatsapp', acao: 'Conectar' },
    { id: 'meta', titulo: 'Crie uma meta', texto: 'Diga quanto quer juntar e até quando: o app calcula quanto guardar por mês.', feito: num(k.metas) > 0, href: '/app/metas?nova=1', acao: 'Criar meta' },
  ];
  void preferencia;

  return {
    hoje: chaveDia(agora),
    mes: { inicio: chaveDia(mes.inicio), fim: chaveDia(mes.fim), diaDoMes, diasNoMes: mes.diasNoMes, diasRestantes },
    saldo: { disponivel, investido, cartao, carteiras: listaCarteiras },
    mesAtual: { entradas, saidas, resultado: n(entradas - saidas) },
    ritmo: { saidasAteHojeMesPassado: saidasAnt, variacaoPct: saidasAnt > 0 ? Math.round(((saidas - saidasAnt) / saidasAnt) * 1000) / 10 : null },
    aReceberAteFimDoMes: aReceber,
    aPagarAteFimDoMes: aPagar,
    vencidas: { quantidade: vencQtd, total: n(vencTotal) },
    previsaoFimDoMes: previsao,
    livrePorDia,
    categorias: categorias.map((c) => ({ nome: c.nome || 'Sem categoria', cor: c.cor, total: n(c.total) })).filter((c) => c.total > 0),
    proximas: todas.slice(0, 8).map((c) => ({ id: c.id, titulo: c.titulo, data: chaveDia(c.quando), valor: c.valor, fluxo: c.fluxo, vencida: c.quando.getTime() < hoje.getTime(), categoria: c.categoria })),
    ultimos: ultimos.map((t) => ({
      id: t.id,
      descricao: t.description,
      categoria: t.category?.name || 'Sem categoria',
      data: chaveDia(t.date),
      valor: Math.abs(n(t.amount)),
      tipo: t.type,
      carteira: t.wallet?.name || '',
      status: t.status,
    })),
    dividas: { quantidade: dividas.length, emAberto, jurosMes },
    metas: listaMetas,
    comecar: { passos, concluidos: passos.filter((p) => p.feito).length, total: passos.length },
    semDados: !temSaldo && num(k.despesas) + num(k.receitas) + num(k.importados) === 0,
  };
}

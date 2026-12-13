// Formato da tela Início, compartilhado pelo servidor (/api/inicio), pela tela e pela demonstração.

export type PassoComecar = { id: string; titulo: string; texto: string; feito: boolean; href: string; acao: string };

export type InicioPayload = {
  hoje: string;
  mes: { inicio: string; fim: string; diaDoMes: number; diasNoMes: number; diasRestantes: number };
  saldo: { disponivel: number; investido: number; cartao: number; carteiras: Array<{ id: string; nome: string; tipo: string; saldo: number }> };
  mesAtual: { entradas: number; saidas: number; resultado: number };
  ritmo: { saidasAteHojeMesPassado: number; variacaoPct: number | null };
  aReceberAteFimDoMes: number;
  aPagarAteFimDoMes: number;
  vencidas: { quantidade: number; total: number };
  previsaoFimDoMes: number;
  livrePorDia: number;
  categorias: Array<{ nome: string; cor: string | null; total: number }>;
  proximas: Array<{ id: string; titulo: string; data: string; valor: number; fluxo: 'entrada' | 'saida'; vencida: boolean; categoria: string | null }>;
  ultimos: Array<{ id: string; descricao: string; categoria: string; data: string; valor: number; tipo: string; carteira: string; status: string }>;
  dividas: { quantidade: number; emAberto: number; jurosMes: number };
  metas: Array<{ id: string; nome: string; alvo: number; atual: number; prazo: string | null; aporteMensal: number | null }>;
  comecar: { passos: PassoComecar[]; concluidos: number; total: number };
  semDados: boolean;
};


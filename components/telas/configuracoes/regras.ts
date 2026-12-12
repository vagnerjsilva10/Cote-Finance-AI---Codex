/* Tipos, listas e regras da tela de Configurações. Os objetivos e as faixas de lançamentos são os mesmos do
   onboarding (gravados em objective e financialProfile por POST /api/onboarding). */

export const OBJETIVOS_CONTA = [
  'Organizar meus gastos',
  'Economizar mais dinheiro',
  'Sair das dívidas',
  'Acompanhar investimentos',
  'Ter mais controle financeiro',
];

export const VOLUMES_LANCAMENTOS = ['Até 20 lançamentos', '20 a 50 lançamentos', '50 a 100 lançamentos', 'Mais de 100 lançamentos'];

export type PlanoConfig = 'FREE' | 'PRO' | 'PREMIUM';

export const NOME_PLANO: Record<PlanoConfig, string> = { FREE: 'Free', PRO: 'Pro', PREMIUM: 'Premium' };

export type PerfilConfig = { nome: string; email: string; avatarUrl: string | null };

export type ContaFinanceiraConfig = { id: string; nome: string; papel: string };

export type PreferenciasConfig = { nomeConta: string; objetivo: string; volume: string; sugestoesIa: boolean };

export type EventoConfig = { id: string; tipo: string; criadoEm: string; autor: 'voce' | 'outro' | 'sistema' };

export type UsoPlano = { usados: number; limite: number };

export function ehProprietario(conta: ContaFinanceiraConfig | null | undefined) {
  return String(conta?.papel || '').toUpperCase() === 'OWNER';
}

export function papelLegivel(papel: string) {
  const valor = String(papel || '').toUpperCase();
  if (valor === 'OWNER') return 'Proprietário';
  if (valor === 'ADMIN') return 'Administrador';
  return 'Membro';
}

/** Mesma regra do app antigo: só o proprietário exclui, e só quando existe outra conta para abrir depois. */
export function motivoParaNaoExcluir(contaAtiva: ContaFinanceiraConfig | null, totalContas: number) {
  if (!contaAtiva) return 'Abra uma conta financeira para excluir.';
  if (totalContas <= 1) return 'Crie outra conta financeira antes de excluir esta.';
  if (!ehProprietario(contaAtiva)) return 'Só o proprietário pode excluir esta conta financeira.';
  return null;
}

const ROTULOS_EVENTO: Record<string, string> = {
  'transaction.created': 'Lançamento criado',
  'transaction.updated': 'Lançamento alterado',
  'transaction.deleted': 'Lançamento excluído',
  'wallet.created': 'Carteira criada',
  'wallet.deleted': 'Carteira excluída',
  'goal.created': 'Meta criada',
  'goal.updated': 'Meta alterada',
  'goal.deleted': 'Meta excluída',
  'investment.created': 'Investimento cadastrado',
  'investment.updated': 'Investimento alterado',
  'investment.deleted': 'Investimento excluído',
  'debt.updated': 'Dívida alterada',
  'recurring_debt.created': 'Conta fixa cadastrada',
  'recurring_debt.updated': 'Conta fixa alterada',
  'recurring_debt.deleted': 'Conta fixa excluída',
  'recurrence_rule.created': 'Entrada recorrente criada',
  'recurrence_rule.updated': 'Entrada recorrente alterada',
  'recurrence_rule.deleted': 'Entrada recorrente excluída',
  'workspace.created': 'Conta financeira criada',
  'onboarding.completed': 'Preferências da conta salvas',
  'onboarding.dismissed': 'Boas-vindas dispensadas',
  'workspace.whatsapp.connected': 'WhatsApp conectado',
  'whatsapp.disconnected': 'WhatsApp desconectado',
  'whatsapp.connect.requested': 'Código do WhatsApp pedido',
  'whatsapp.test.requested': 'Teste do WhatsApp enviado',
  'whatsapp.transaction.created': 'Lançamento feito pelo WhatsApp',
  'billing.checkout.created': 'Pagamento da assinatura iniciado',
  'billing.checkout.paid': 'Pagamento da assinatura concluído',
  'billing.trial.started': 'Teste grátis iniciado',
  'billing.payment.confirmed': 'Pagamento confirmado',
  'billing.payment.overdue': 'Cobrança vencida',
  'billing.payment.refunded': 'Pagamento estornado',
  'billing.subscription.cancel_requested': 'Renovação cancelada',
  'billing.subscription.canceled': 'Assinatura encerrada',
  'ai.chat.used': 'Assistente usado',
  'ai.classify.used': 'Categoria sugerida pela IA',
};

export function rotuloDoEvento(tipo: string) {
  if (ROTULOS_EVENTO[tipo]) return ROTULOS_EVENTO[tipo];
  if (tipo.startsWith('whatsapp.')) return 'Atividade no WhatsApp';
  if (tipo.startsWith('billing.')) return 'Atualização da assinatura';
  if (tipo.startsWith('superadmin.')) return 'Ajuste feito pelo suporte';
  if (tipo.startsWith('financial_calendar.')) return 'Calendário atualizado';
  return 'Atualização da conta';
}

export function autorDoEvento(autor: EventoConfig['autor']) {
  if (autor === 'voce') return 'Você';
  if (autor === 'outro') return 'Outra pessoa da conta';
  return 'Automático';
}

export function emailValido(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export const TAMANHO_MAXIMO_FOTO = 5 * 1024 * 1024;
const LADO_FOTO = 256;

/** Recorta a foto no centro em 256 x 256 e devolve um JPEG em data URL (mesmo tratamento do app antigo). */
export function prepararFoto(arquivo: File) {
  return new Promise<string>((resolve, reject) => {
    if (!arquivo.type.startsWith('image/')) {
      reject(new Error('Escolha um arquivo de imagem.'));
      return;
    }
    if (arquivo.size > TAMANHO_MAXIMO_FOTO) {
      reject(new Error('Escolha uma imagem de até 5 MB.'));
      return;
    }
    const endereco = URL.createObjectURL(arquivo);
    const imagem = new window.Image();
    imagem.onload = () => {
      try {
        const tela = document.createElement('canvas');
        tela.width = LADO_FOTO;
        tela.height = LADO_FOTO;
        const contexto = tela.getContext('2d');
        if (!contexto) throw new Error('Não foi possível preparar a imagem.');
        const lado = Math.min(imagem.naturalWidth, imagem.naturalHeight);
        // Fundo da cor dos cartões, para imagens com transparência.
        const fundo = getComputedStyle(document.documentElement).getPropertyValue('--bg-surface').trim();
        contexto.fillStyle = fundo || 'white';
        contexto.fillRect(0, 0, LADO_FOTO, LADO_FOTO);
        contexto.drawImage(
          imagem,
          (imagem.naturalWidth - lado) / 2,
          (imagem.naturalHeight - lado) / 2,
          lado,
          lado,
          0,
          0,
          LADO_FOTO,
          LADO_FOTO
        );
        resolve(tela.toDataURL('image/jpeg', 0.82));
      } catch (falha) {
        reject(falha instanceof Error ? falha : new Error('Não foi possível preparar a imagem.'));
      } finally {
        URL.revokeObjectURL(endereco);
      }
    };
    imagem.onerror = () => {
      URL.revokeObjectURL(endereco);
      reject(new Error('Não foi possível ler a imagem escolhida.'));
    };
    imagem.src = endereco;
  });
}

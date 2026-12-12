/* Investimentos de exemplo do /demo. Valores fixos, sem nome de banco ou corretora. A carteira é uma das carteiras de
   exemplo (o app grava o investimento pelo nome da carteira). */

import type { InvestimentoTela } from '@/components/telas/investimentos/regras';

export function criarInvestimentosDemo(): InvestimentoTela[] {
  return [
    { id: 'demo-i-1', nome: 'Reserva de emergência', tipo: 'Renda fixa', carteira: 'Reserva', investido: 5_000, atual: 5_412.8, rendimentoAnual: 10.5 },
    { id: 'demo-i-2', nome: 'CDB de 2 anos', tipo: 'CDB', carteira: 'Reserva', investido: 3_000, atual: 3_186.4, rendimentoAnual: 11.2 },
    { id: 'demo-i-3', nome: 'Fundo de ações', tipo: 'Fundos', carteira: 'Conta corrente', investido: 2_000, atual: 1_874.3, rendimentoAnual: 12 },
    { id: 'demo-i-4', nome: 'Tesouro para a aposentadoria', tipo: 'Tesouro', carteira: 'Conta corrente', investido: 1_500, atual: 1_563.9, rendimentoAnual: 6.5 },
  ];
}

import 'server-only';

import { prisma } from '@/lib/prisma';
import { asaasRequest } from '@/lib/billing/asaas/client';
import { onlyDigits } from '@/lib/billing/document';
import { ASAAS_PROVIDER } from '@/lib/billing/asaas/webhook-processor';

type AsaasCustomer = { id: string; name?: string; cpfCnpj?: string; externalReference?: string | null };

/** Cliente do Asaas já ligado ao usuário (sem chamar a API). */
export async function findBillingCustomer(userId: string) {
  return prisma.billingCustomer.findUnique({
    where: { provider_user_id: { provider: ASAAS_PROVIDER, user_id: userId } },
    select: { provider_customer_id: true },
  });
}

/**
 * Garante o cliente no Asaas para o usuário. Criar cliente exige nome e CPF/CNPJ; externalReference = id do usuário.
 * Se o usuário já tem cliente, devolve o mesmo (o CPF/CNPJ só é pedido na primeira assinatura).
 */
export async function ensureAsaasCustomer(params: {
  userId: string;
  name: string;
  email: string | null;
  cpfCnpj: string | null;
}): Promise<string> {
  const existing = await findBillingCustomer(params.userId);
  if (existing?.provider_customer_id) return existing.provider_customer_id;

  const cpfCnpj = onlyDigits(params.cpfCnpj);
  if (!cpfCnpj) {
    throw new Error('CPF_CNPJ_REQUIRED');
  }

  const created = await asaasRequest<AsaasCustomer>('/customers', {
    method: 'POST',
    body: {
      name: params.name.slice(0, 100),
      cpfCnpj,
      email: params.email ?? undefined,
      externalReference: params.userId,
      notificationDisabled: false,
    },
  });

  await prisma.billingCustomer.upsert({
    where: { provider_user_id: { provider: ASAAS_PROVIDER, user_id: params.userId } },
    update: { provider_customer_id: created.id },
    create: { provider: ASAAS_PROVIDER, user_id: params.userId, provider_customer_id: created.id },
  });

  return created.id;
}

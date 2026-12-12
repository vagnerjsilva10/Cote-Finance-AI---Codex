'use client';

import { supabase } from '@/lib/supabase';

/** Mesma chave usada pelo app (/app) para lembrar o workspace ativo. */
function activeWorkspaceStorageKey(userId: string) {
  return `cote-active-workspace:v1:${userId}`;
}

/**
 * Cabeçalhos autenticados para as rotas /api/billing/* nas páginas fora do app principal
 * (checkout e assinatura). O workspace vem da URL (?workspaceId=) ou do último workspace aberto.
 */
export async function getBillingAuthHeaders(workspaceIdFromUrl?: string | null) {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    return null;
  }

  let workspaceId = workspaceIdFromUrl?.trim() || null;
  if (!workspaceId && typeof window !== 'undefined') {
    try {
      workspaceId = window.localStorage.getItem(activeWorkspaceStorageKey(session.user.id));
    } catch {
      workspaceId = null;
    }
  }

  return {
    Authorization: `Bearer ${session.access_token}`,
    'Content-Type': 'application/json',
    ...(workspaceId ? { 'x-workspace-id': workspaceId } : {}),
  } as Record<string, string>;
}

import 'server-only';
import { after } from 'next/server';

import { syncWorkspaceFinancialCalendarSourcesSafe } from '@/lib/server/financial-calendar';
import { syncWorkspaceDebtLedgerSourcesSafe } from '@/lib/server/debt-ledger';

type FinancialSyncMode = 'off' | 'async' | 'blocking';

type WorkspaceSyncState = {
  running: boolean;
  pending: boolean;
  timer: NodeJS.Timeout | null;
};

const DEFAULT_DEBOUNCE_MS = 700;

const workspaceSyncState = new Map<string, WorkspaceSyncState>();

function resolveSyncMode(): FinancialSyncMode {
  const raw = String(process.env.FINANCIAL_SYNC_MODE || 'async')
    .trim()
    .toLowerCase();

  if (raw === 'off') return 'off';
  if (raw === 'blocking') return 'blocking';
  return 'async';
}

function resolveDebounceMs() {
  const parsed = Number(process.env.FINANCIAL_SYNC_DEBOUNCE_MS || DEFAULT_DEBOUNCE_MS);
  if (!Number.isFinite(parsed)) return DEFAULT_DEBOUNCE_MS;
  return Math.max(0, Math.floor(parsed));
}

function getWorkspaceState(workspaceId: string): WorkspaceSyncState {
  const existing = workspaceSyncState.get(workspaceId);
  if (existing) return existing;

  const created: WorkspaceSyncState = {
    running: false,
    pending: false,
    timer: null,
  };
  workspaceSyncState.set(workspaceId, created);
  return created;
}

async function runWorkspaceSync(workspaceId: string) {
  const state = getWorkspaceState(workspaceId);

  if (state.running) {
    state.pending = true;
    return;
  }

  state.running = true;
  try {
    await syncWorkspaceDebtLedgerSourcesSafe({ workspaceId });
    await syncWorkspaceFinancialCalendarSourcesSafe(workspaceId);
  } finally {
    state.running = false;

    if (state.pending) {
      state.pending = false;
      scheduleWorkspaceSync(workspaceId);
      return;
    }

    if (!state.timer) {
      workspaceSyncState.delete(workspaceId);
    }
  }
}

function scheduleWorkspaceSync(workspaceId: string) {
  const state = getWorkspaceState(workspaceId);

  if (state.running) {
    state.pending = true;
    return;
  }

  if (state.timer) {
    return;
  }

  const debounceMs = resolveDebounceMs();
  state.timer = setTimeout(() => {
    state.timer = null;
    void runWorkspaceSync(workspaceId);
  }, debounceMs);
}

export async function triggerWorkspaceFinancialSync(params: {
  workspaceId: string;
  forceBlocking?: boolean;
  /** Roda depois de a resposta sair (after do Next, que a Vercel mantém viva): salvar fica instantâneo. */
  depoisDaResposta?: boolean;
}) {
  if (params.depoisDaResposta) {
    try {
      after(async () => {
        await syncWorkspaceDebtLedgerSourcesSafe({ workspaceId: params.workspaceId });
        await syncWorkspaceFinancialCalendarSourcesSafe(params.workspaceId);
      });
      return { mode: 'after' as const, scheduled: true };
    } catch {
      // fora de uma requisição (script, teste): cai no modo que espera
    }
  }
  const mode = params.forceBlocking || params.depoisDaResposta ? 'blocking' : resolveSyncMode();

  if (mode === 'off') {
    return {
      mode,
      scheduled: false,
    };
  }

  if (mode === 'blocking') {
    await syncWorkspaceDebtLedgerSourcesSafe({ workspaceId: params.workspaceId });
    await syncWorkspaceFinancialCalendarSourcesSafe(params.workspaceId);
    return {
      mode,
      scheduled: false,
    };
  }

  scheduleWorkspaceSync(params.workspaceId);
  return {
    mode,
    scheduled: true,
  };
}

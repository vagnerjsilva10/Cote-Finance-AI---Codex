export type AuthHeadersResolver = (
  withJsonContentType?: boolean,
  workspaceIdOverride?: string | null
) => Promise<Record<string, string>>;

export class ResourceClientError extends Error {
  readonly status: number;
  readonly path: string;

  constructor(message: string, params: { status: number; path: string }) {
    super(message);
    this.name = 'ResourceClientError';
    this.status = params.status;
    this.path = params.path;
  }
}

/* Guarda em memória (só nesta aba) a última resposta de cada GET por workspace. As telas mostram esse valor na hora ao
   voltar e trocam pelo novo quando a busca termina (mostrar o último e atualizar em seguida). Nada vai para o disco. */
const GUARDADOS = new Map<string, { dados: unknown; em: number }>();
const VALIDADE_GUARDADO_MS = 10 * 60 * 1000;
const MAXIMO_GUARDADOS = 40;
const chaveGuardado = (path: string, workspaceId: string) => `${workspaceId}|${path}`;

export function lerRecursoGuardado<T>(path: string, workspaceId: string | null | undefined): T | null {
  if (!workspaceId) return null;
  const item = GUARDADOS.get(chaveGuardado(path, workspaceId));
  if (!item || Date.now() - item.em > VALIDADE_GUARDADO_MS) return null;
  return item.dados as T;
}

export function limparRecursosGuardados() {
  GUARDADOS.clear();
}

function guardarRecurso(path: string, workspaceId: string | null | undefined, dados: unknown) {
  if (!workspaceId) return;
  const chave = chaveGuardado(path, workspaceId);
  GUARDADOS.delete(chave);
  GUARDADOS.set(chave, { dados, em: Date.now() });
  while (GUARDADOS.size > MAXIMO_GUARDADOS) {
    const maisAntigo = GUARDADOS.keys().next().value;
    if (maisAntigo === undefined) break;
    GUARDADOS.delete(maisAntigo);
  }
}

export async function fetchResourceJson<T>(params: {
  path: string;
  getAuthHeaders: AuthHeadersResolver;
  workspaceIdOverride?: string | null;
  timeoutMs?: number;
}) {
  const timeoutMs = Math.max(1000, Number(params.timeoutMs || 12000));
  const timeoutError = () =>
    new ResourceClientError(`Tempo limite ao buscar recurso (${params.path}).`, {
      status: 408,
      path: params.path,
    });

  let headers: Record<string, string>;
  let headersTimeout: ReturnType<typeof setTimeout> | null = null;
  try {
    headers = await Promise.race([
      params.getAuthHeaders(false, params.workspaceIdOverride ?? null),
      new Promise<Record<string, string>>((_, reject) => {
        headersTimeout = setTimeout(() => reject(timeoutError()), timeoutMs);
      }),
    ]);
  } finally {
    if (headersTimeout) {
      clearTimeout(headersTimeout);
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(params.path, {
      headers,
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timeout);
    if (error instanceof Error && error.name === 'AbortError') {
      throw timeoutError();
    }
    throw error;
  }

  clearTimeout(timeout);

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { message?: string; error?: string }
      | null;
    const message =
      typeof payload?.message === 'string' && payload.message.trim()
        ? payload.message.trim()
        : typeof payload?.error === 'string' && payload.error.trim()
          ? payload.error.trim()
          : `Falha ao buscar recurso (${params.path}) HTTP ${response.status}.`;

    throw new ResourceClientError(message, {
      status: response.status,
      path: params.path,
    });
  }

  const dados = (await response.json()) as T;
  guardarRecurso(params.path, params.workspaceIdOverride, dados);
  return dados;
}

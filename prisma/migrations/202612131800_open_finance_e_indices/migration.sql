-- Open Finance (Pluggy) + dois índices que faltavam (auditoria de desempenho de 12/2026).
-- Só mudanças ADITIVAS e idempotentes: pode rodar mais de uma vez sem erro.
-- NÃO roda sozinho no deploy (o build só migra com PRISMA_RUN_MIGRATIONS=1). Aplicar no editor SQL do Supabase
-- depois da aprovação do dono.

-- 1) Conexões de banco
CREATE TABLE IF NOT EXISTS "BankConnection" (
  "id" TEXT NOT NULL,
  "workspace_id" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'PLUGGY',
  "item_id" TEXT NOT NULL,
  "connector_id" INTEGER,
  "connector_name" TEXT,
  "connector_logo" TEXT,
  "status" TEXT NOT NULL DEFAULT 'UPDATING',
  "error_message" TEXT,
  "contas" JSONB NOT NULL DEFAULT '[]',
  "last_sync_at" TIMESTAMP(3),
  "syncing_until" TIMESTAMP(3),
  "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BankConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BankConnection_provider_item_id_key" ON "BankConnection"("provider", "item_id");
CREATE INDEX IF NOT EXISTS "BankConnection_workspace_id_idx" ON "BankConnection"("workspace_id");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BankConnection_workspace_id_fkey') THEN
    ALTER TABLE "BankConnection"
      ADD CONSTRAINT "BankConnection_workspace_id_fkey"
      FOREIGN KEY ("workspace_id") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- Mesma regra das outras tabelas: RLS ligada, sem política (o app acessa pelo servidor, como dono).
ALTER TABLE "BankConnection" ADD COLUMN IF NOT EXISTS "syncing_until" TIMESTAMP(3);

ALTER TABLE IF EXISTS "BankConnection" ENABLE ROW LEVEL SECURITY;

-- 2) Índices: cada chamada da API procura os workspaces do usuário e o Início lê as metas do workspace.
CREATE INDEX IF NOT EXISTS "WorkspaceMember_user_id_idx" ON "WorkspaceMember"("user_id");
CREATE INDEX IF NOT EXISTS "Goal_workspace_id_idx" ON "Goal"("workspace_id");

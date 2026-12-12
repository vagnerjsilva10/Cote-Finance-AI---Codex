-- Cobrança pelo Asaas (Fase A) + RLS em todas as tabelas do schema public.
-- Só mudanças ADITIVAS e idempotentes: pode rodar mais de uma vez sem erro.
-- Aplicar no editor SQL do Supabase (ou com prisma migrate deploy) DEPOIS de revisar.

-- 1) Colunas novas em "WorkspaceSubscription"
ALTER TABLE "WorkspaceSubscription" ADD COLUMN IF NOT EXISTS "provider" TEXT;
ALTER TABLE "WorkspaceSubscription" ADD COLUMN IF NOT EXISTS "provider_customer_id" TEXT;
ALTER TABLE "WorkspaceSubscription" ADD COLUMN IF NOT EXISTS "provider_subscription_id" TEXT;
ALTER TABLE "WorkspaceSubscription" ADD COLUMN IF NOT EXISTS "billing_type" TEXT;
ALTER TABLE "WorkspaceSubscription" ADD COLUMN IF NOT EXISTS "billing_interval" TEXT;
ALTER TABLE "WorkspaceSubscription" ADD COLUMN IF NOT EXISTS "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "WorkspaceSubscription" ADD COLUMN IF NOT EXISTS "canceled_at" TIMESTAMP(3);
ALTER TABLE "WorkspaceSubscription" ADD COLUMN IF NOT EXISTS "trial_ends_at" TIMESTAMP(3);
ALTER TABLE "WorkspaceSubscription" ADD COLUMN IF NOT EXISTS "past_due_since" TIMESTAMP(3);
ALTER TABLE "WorkspaceSubscription" ADD COLUMN IF NOT EXISTS "last_invoice_url" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "WorkspaceSubscription_provider_subscription_id_key"
  ON "WorkspaceSubscription"("provider_subscription_id");

-- Assinaturas antigas do Stripe ficam marcadas como legado (valem até current_period_end).
UPDATE "WorkspaceSubscription"
   SET "provider" = 'stripe'
 WHERE "provider" IS NULL
   AND "stripe_subscription_id" IS NOT NULL;

-- 2) Cliente no provedor de cobrança (externalReference = id do usuário)
CREATE TABLE IF NOT EXISTS "BillingCustomer" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'asaas',
  "provider_customer_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingCustomer_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BillingCustomer_provider_user_id_key"
  ON "BillingCustomer"("provider", "user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "BillingCustomer_provider_provider_customer_id_key"
  ON "BillingCustomer"("provider", "provider_customer_id");

-- 3) Checkout / assinatura iniciada (liga o id do Asaas ao workspace)
CREATE TABLE IF NOT EXISTS "BillingCheckout" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'asaas',
  "kind" TEXT NOT NULL,
  "workspace_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "plan" TEXT NOT NULL,
  "billing_interval" TEXT NOT NULL,
  "billing_type" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "trial_days" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "provider_subscription_id" TEXT,
  "checkout_url" TEXT,
  "paid_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingCheckout_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BillingCheckout_provider_subscription_id_key"
  ON "BillingCheckout"("provider_subscription_id");
CREATE INDEX IF NOT EXISTS "BillingCheckout_workspace_id_created_at_idx"
  ON "BillingCheckout"("workspace_id", "created_at");

-- 4) Cobranças (pagamentos) recebidas pelo webhook
CREATE TABLE IF NOT EXISTS "BillingPayment" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'asaas',
  "provider_payment_id" TEXT NOT NULL,
  "workspace_id" TEXT NOT NULL,
  "provider_subscription_id" TEXT,
  "status" TEXT NOT NULL,
  "billing_type" TEXT,
  "value" DECIMAL(12,2) NOT NULL,
  "due_date" TIMESTAMP(3),
  "paid_at" TIMESTAMP(3),
  "invoice_url" TEXT,
  "bank_slip_url" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingPayment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BillingPayment_provider_provider_payment_id_key"
  ON "BillingPayment"("provider", "provider_payment_id");
CREATE INDEX IF NOT EXISTS "BillingPayment_workspace_id_due_date_idx"
  ON "BillingPayment"("workspace_id", "due_date");

-- 5) Eventos do webhook (idempotência por provider + event_id)
CREATE TABLE IF NOT EXISTS "BillingEvent" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "event_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processed_at" TIMESTAMP(3),
  "error" TEXT,
  CONSTRAINT "BillingEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BillingEvent_provider_event_id_key"
  ON "BillingEvent"("provider", "event_id");
CREATE INDEX IF NOT EXISTS "BillingEvent_processed_at_received_at_idx"
  ON "BillingEvent"("processed_at", "received_at");

-- 6) Chaves estrangeiras (ADD CONSTRAINT não aceita IF NOT EXISTS)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BillingCustomer_user_id_fkey') THEN
    ALTER TABLE "BillingCustomer"
      ADD CONSTRAINT "BillingCustomer_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BillingCheckout_workspace_id_fkey') THEN
    ALTER TABLE "BillingCheckout"
      ADD CONSTRAINT "BillingCheckout_workspace_id_fkey"
      FOREIGN KEY ("workspace_id") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BillingPayment_workspace_id_fkey') THEN
    ALTER TABLE "BillingPayment"
      ADD CONSTRAINT "BillingPayment_workspace_id_fkey"
      FOREIGN KEY ("workspace_id") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 7) RLS ligada em TODAS as tabelas do schema public, sem políticas.
-- Bloqueia o acesso pela chave anon/authenticated (Data API do Supabase).
-- O app não usa supabase.from(): o banco é acessado só pelo Prisma, que entra como dono das tabelas
-- e por isso não é afetado (o dono ignora RLS, já que não usamos FORCE ROW LEVEL SECURITY).
-- Lista explícita das tabelas conhecidas:
ALTER TABLE IF EXISTS "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "Profile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "Workspace" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "Goal" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "Debt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "RecurringDebt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "RecurrenceRule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "Investment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "SubscriptionEntitlement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "WorkspaceMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "Wallet" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "Transaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "Category" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "DailyCashProjection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "CalendarEventReadModel" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "DashboardReadModel" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "CategorySuggestion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "WorkspaceSubscription" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "WorkspacePreference" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "WorkspaceEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "FinancialEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "FinancialEventOccurrence" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "PlatformSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "MarketingAttribution" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "conversation_memory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "BillingCustomer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "BillingCheckout" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "BillingPayment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "BillingEvent" ENABLE ROW LEVEL SECURITY;

-- E, por garantia, qualquer outra tabela que exista no public (inclusive _prisma_migrations).
DO $$
DECLARE
  t RECORD;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

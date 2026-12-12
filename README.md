# Cote Finance AI

App de finanças pessoais: Next.js 15, Prisma, Supabase Auth, Gemini e cobrança pelo Asaas.

## Rodar localmente

**Pré-requisito:** Node.js

1. Instalar as dependências:
   `npm install`
2. Copiar `.env.example` para `.env.local` e preencher as variáveis
3. Subir o app:
   `npm run dev`
4. Testes de unidade:
   `npm test`

## WhatsApp Cron (Production)

The route `/api/cron/whatsapp-digest` is already scheduled in [vercel.json](vercel.json).
When `CRON_SECRET` is set in Vercel, cron requests include `Authorization: Bearer <CRON_SECRET>`.

1. Define `CRON_SECRET` in production environment (Vercel):
   `npx vercel env add CRON_SECRET production`
2. Redeploy after setting the secret:
   `npx vercel --prod`
3. Trigger a protected manual cron run:
   `curl -X GET "https://<YOUR_DOMAIN>/api/cron/whatsapp-digest" -H "Authorization: Bearer <CRON_SECRET>"`
4. Validate delivery events in database:
   `CRON_BASE_URL=https://<YOUR_DOMAIN> CRON_SECRET=<CRON_SECRET> npm run ops:verify-whatsapp-cron`
5. Strict validation (requires at least one digest event and one alert event in lookback window):
   `CRON_BASE_URL=https://<YOUR_DOMAIN> CRON_SECRET=<CRON_SECRET> npm run ops:verify-whatsapp-cron:strict`

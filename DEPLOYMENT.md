# Guia de Publicação e Produção (Vercel + Supabase)

Este guia consolida todos os passos para manter o sistema **Dona Ivone Butiquim — Reservas** seguro, monitorado e publicado na Vercel de forma 100% independente.

## 1. Migrations no Supabase (`db_reserva_mesas`)

Certifique-se de que todas as 5 migrations foram executadas em ordem no **SQL Editor**:

1. `supabase/migrations/20261228000001_initial_schema.sql`
2. `supabase/migrations/20261228000002_bootstrap_restaurant.sql`
3. `supabase/migrations/20261228000003_storage_and_settings.sql`
4. `supabase/migrations/20261228000004_availability_engine.sql`
5. `supabase/migrations/20261228000005_lgpd_and_security.sql`
6. `supabase/migrations/20261228000006_reasons_and_duration_analytics.sql`

> **Dica de segurança:** após rodar as migrations, abra **Advisors → Security Advisor** no painel do Supabase e confirme que não há alertas de RLS desabilitada ou views expostas.

## 2. Variáveis de Ambiente na Vercel (`donaivonereserva`)

Em **Settings → Environment Variables** (marcar *Production* e *Preview*):

| Variável | Descrição |
| --- | --- |
| `VITE_SUPABASE_URL` | URL do novo projeto Supabase (`https://xxxx.supabase.co`). |
| `VITE_SUPABASE_ANON_KEY` | Chave pública (`anon` / `publishable`) do novo projeto Supabase. |

> Nunca adicione `service_role`, senha do banco ou chaves privadas em variáveis `VITE_*`.

## 3. Configuração de URLs no Supabase Auth

Em **Authentication → URL Configuration**:

- **Site URL:** `https://<seu-dominio-vercel-ou-proprio>`
- **Redirect URLs:**
  - `https://<seu-dominio-vercel-ou-proprio>/**`
  - `http://localhost:5173/**` (desenvolvimento local)

Isso garante que o fluxo de **redefinição de senha** (`/admin/redefinir-senha`) redirecione corretamente.

## 4. Domínio Próprio e HTTPS

1. Na Vercel, acesse **Settings → Domains** e adicione o domínio do restaurante (ex.: `reservas.donaivone.com.br`).
2. Crie o registro DNS (`CNAME` ou `A`) indicado pela Vercel.
3. O certificado SSL/HTTPS é emitido e renovado automaticamente.
4. Atualize **Site URL** e **Redirect URLs** no Supabase com o domínio final.

## 5. Build e Rotas SPA (`vercel.json`)

- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Rotas:** `vercel.json` já redireciona todas as rotas (`/(.*)`) para `/index.html` e aplica headers de segurança (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).

## 6. Monitoramento Básico e Rotinas

- **Vercel:** acompanhe erros de deploy/build em **Deployments** e ative **Analytics / Speed Insights** (opcional) se desejar métricas de acesso.
- **Supabase:** verifique periodicamente **Logs → Postgres / API** e **Security Advisor**.
- **Expiração de reservas pendentes:** já é executada automaticamente antes de cada consulta/escrita do motor. Caso deseje limpeza periódica mesmo sem tráfego, habilite `pg_cron` no Supabase e agende:
  ```sql
  SELECT cron.schedule(
    'expire-pending-reservations',
    '*/5 * * * *',
    $$SELECT public.expire_pending_reservations();$$
  );
  ```

## 7. Smoke Test Pós-Publicação

Execute os 20 cenários de [TESTING_CHECKLIST.md](./TESTING_CHECKLIST.md) antes de divulgar o link aos clientes.

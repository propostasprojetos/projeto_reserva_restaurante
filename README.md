# Sistema Web de Reservas para Restaurantes

Aplicação web independente, moderna, responsiva e preparada para produção para gerenciamento de reservas de mesas em restaurantes, com foco em **flexibilidade no controle de capacidade, horários, localizações e regras de negócio**.

## Stack Tecnológica

- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS v4
- **UI & Acessibilidade:** Componentes inspirados em shadcn/ui (Radix UI), Lucide React, Sonner
- **Roteamento & Dados:** React Router v7, TanStack Query v5, React Hook Form, Zod
- **Datas & Gráficos:** `date-fns`, `date-fns-tz`, `react-day-picker`, `recharts`
- **Backend & Banco:** Supabase (PostgreSQL + Auth + RLS + RPCs transacionais) — **projeto 100% independente**
- **Publicação:** Vercel (SPA com headers de segurança)

## Estrutura de Ambientes

1. **Portal Público (`/`)** — sem login: informações do restaurante, calendário real, escolha de horário/pessoas/localização, solicitação de reserva, protocolo e contato por WhatsApp.
2. **Política de Privacidade (`/privacidade`)** — transparência e direitos do titular (LGPD).
3. **Painel Administrativo (`/admin/*`)** — protegido por Supabase Auth: dashboard, reservas, calendário admin, localizações e mesas, horários, regras de capacidade, bloqueios e exceções, auditoria/LGPD e configurações.

## Pré-requisitos e Instalação Local

1. Instale o **Node.js LTS** (ex.: via `winget install OpenJS.NodeJS.LTS` no Windows).
2. Instale as dependências:
   ```bash
   npm install
   ```
3. Copie `.env.example` para `.env.local` e preencha as variáveis do **novo** projeto Supabase (Etapa 2):
   ```env
   VITE_SUPABASE_URL=https://SEU-PROJETO-SUPABASE.supabase.co
   VITE_SUPABASE_ANON_KEY=SUA_CHAVE_ANON_PUBLICA
   ```
4. Execute em modo desenvolvimento:
   ```bash
   npm run dev
   ```

## Scripts Disponíveis

- `npm run dev` — servidor local Vite
- `npm run typecheck` — verificação de tipos TypeScript
- `npm run build` — checagem TypeScript + build de produção
- `npm run preview` — pré-visualização local do build
- `npm test` — testes automatizados com Vitest

## Documentação do Projeto

- [ARCHITECTURE.md](./ARCHITECTURE.md) — arquitetura e decisões técnicas
- [DATABASE.md](./DATABASE.md) — modelagem PostgreSQL, índices, RLS e RPCs
- [BUSINESS_RULES.md](./BUSINESS_RULES.md) — regras flexíveis de reserva e concorrência
- [PROJECT_STATUS.md](./PROJECT_STATUS.md) — status atual, etapas concluídas e próximos passos
- [CHANGELOG.md](./CHANGELOG.md) — histórico de mudanças
- [TESTING_CHECKLIST.md](./TESTING_CHECKLIST.md) — roteiro dos 20 cenários de teste
- [DEPLOYMENT.md](./DEPLOYMENT.md) — guia de publicação, domínio/HTTPS e monitoramento (Vercel + Supabase)

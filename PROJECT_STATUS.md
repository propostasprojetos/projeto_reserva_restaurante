# Status do Projeto

> Última atualização: 2026-12-28

## Etapa Atual
**Etapa 2: Supabase e Autenticação** — código, tipagem, login/recuperação/logout e migrations SQL concluídos e enviados ao GitHub. Pendente apenas aplicar as 2 migrations no banco remoto `db_reserva_mesas` (a porta `5432` do pooler deu timeout nesta rede) e criar o usuário `devfernandohsilva@gmail.com` no Auth.

## Etapas Concluídas / Em Andamento

- [x] **Etapa 1:** Análise do legado, limpeza, estrutura React+Vite+TS+Tailwind, UI base, layouts e 6 docs (`npm run typecheck` + `npm run build` OK)
- [x] **Etapa 2 (Código & Migrations):** `supabase/config.toml` (PostgreSQL 17), migrations `000001` e `000002`, `database.types.ts`, `AuthProvider`, login/reset/logout reais e `ProtectedRoute` com checagem em `public.admin_users`
- [x] Vínculo local `supabase link --project-ref mzuajnmnxvcxfvolpkbe` (`db_reserva_mesas`)
- [ ] Aplicar migrations no banco remoto (via `supabase db push` em rede com porta `5432` liberada ou SQL Editor) e criar/vincular usuário owner no Supabase Auth

## Roteiro das 16 Etapas

1. **[Concluída]** Análise e estrutura inicial
2. **[Em finalização — falta aplicar migrations remotas]** Supabase e autenticação
3. **[Pendente]** Configurações do restaurante
4. **[Pendente]** Localizações e mesas
5. **[Pendente]** Horários de funcionamento
6. **[Pendente]** Motor de disponibilidade
7. **[Pendente]** Calendário público
8. **[Pendente]** Formulário de reserva
9. **[Pendente]** Gerenciamento de reservas
10. **[Pendente]** Aprovação manual e automática
11. **[Pendente]** Bloqueios e exceções
12. **[Pendente]** Dashboard e relatórios
13. **[Pendente]** WhatsApp
14. **[Pendente]** Segurança e LGPD
15. **[Pendente]** Testes completos
16. **[Pendente]** Publicação na Vercel

## Arquivos Criados na Etapa 1

- Configuração: `.gitignore`, `.env.example`, `package.json`, `tsconfig.json`, `tsconfig.node.json`, `vite.config.ts`, `index.html`, `vercel.json`
- Estilos: `src/styles/index.css`
- Libs: `src/lib/utils.ts`, `env.ts`, `supabase.ts`, `constants.ts`, `formatters.ts`, `whatsapp.ts`
- UI: `src/components/ui/{button,card,input,textarea,label,badge,switch,dialog,table,tabs,skeleton,separator}.tsx`
- Shared: `src/components/shared/{page-header,stat-card,state-views,status-badge}.tsx`
- Layouts: `src/components/layout/{public-layout,admin-layout,protected-route}.tsx`
- Páginas: `src/pages/public/{booking-home-page,privacy-policy-page}.tsx`, `src/pages/admin/{admin-login-page,admin-module-placeholder-page}.tsx`, `src/pages/not-found-page.tsx`
- Entrada: `src/App.tsx`, `src/main.tsx`, `src/vite-env.d.ts`

## Decisões Importantes

- Aplicação 100% independente do SaaS antigo (nenhuma credencial ou arquivo sensível transportado).
- Nomes de arquivo em lowercase em `src/components/ui/` para evitar erros case-sensitive na Vercel.
- Nenhum login simulado ou dado fictício de disponibilidade foi criado.

## Pendências / Bloqueios Atuais

- **Execução remota das migrations da Etapa 2:** `supabase db push` travou em `Initialising login role...` e `Test-NetConnection` para `aws-0-us-west-2.pooler.supabase.com:5432` não respondeu nesta rede. Aplicar via SQL Editor do Supabase ou em rede com porta `5432` liberada.
- **Usuário inicial:** criar `devfernandohsilva@gmail.com` em Supabase Auth → Users e executar `SELECT public.link_initial_owner('devfernandohsilva@gmail.com', 'Fernando');`.
- **Variáveis na Vercel:** cadastrar `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no projeto conectado à Vercel e adicionar a URL da Vercel em Supabase Auth → Redirect URLs.
- **Observação de dependências:** `npm audit` reportou 4 alertas (1 moderado, 1 alto, 2 críticos) e aviso de `recharts@2.x` depreciado; revisar nas Etapas 14/16.

## Próximos Passos

1. Confirmar aplicação das migrations `000001` e `000002` + login real em `/admin/login`.
2. Iniciar a **Etapa 3: Configurações do Restaurante** (nome, logo via Storage, descrição, endereço, WhatsApp, paleta dinâmica, fuso horário e parâmetros gerais).

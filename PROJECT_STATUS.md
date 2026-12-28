# Status do Projeto

> Última atualização: 2026-12-28

## Etapa Atual
**Etapa 6: Motor de Disponibilidade** — concluída no código, com **13/13 testes unitários passando**, `typecheck` e `build` OK. Pendente apenas aplicar a migration `20261228000004_availability_engine.sql` no SQL Editor do Supabase.

## Etapas Concluídas / Em Andamento

- [x] **Etapa 1:** Análise do legado, limpeza, estrutura React+Vite+TS+Tailwind, UI base, layouts e 6 docs
- [x] **Etapa 2:** Migrations `000001` e `000002`, Supabase `db_reserva_mesas` configurado, Vercel (`donaivonereserva`) conectada e **login admin testado e funcionando**
- [x] **Etapa 3:** Página `/admin/configuracoes` + migration `000003` (Storage + RPC pública `get_public_restaurant_info`) + portal público **Dona Ivone Butiquim**
- [x] **Etapa 4:** Página `/admin/localizacoes` (Localizações e Mesas Individuais Modo B)
- [x] **Etapa 5:** Página `/admin/horarios` (múltiplos turnos por dia, validação contra sobreposição e prévia de horários)
- [x] **Etapa 6:** Migration `000004` (motor SQL transacional com `pg_advisory_xact_lock`, sweep-line exato, expiração automática, idempotência e zero exposição de PII), página `/admin/regras` e testes dos cenários A, B e C

## Roteiro das 16 Etapas

1. **[Concluída]** Análise e estrutura inicial
2. **[Concluída]** Supabase e autenticação
3. **[Concluída — aplicar migration 000003 se ainda não rodou]** Configurações do restaurante
4. **[Concluída]** Localizações e mesas
5. **[Concluída]** Horários de funcionamento
6. **[Concluída — aplicar migration 000004]** Motor de disponibilidade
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

- **Migrations pendentes no SQL Editor do Supabase:**
  - `supabase/migrations/20261228000003_storage_and_settings.sql` (caso ainda não aplicada)
  - `supabase/migrations/20261228000004_availability_engine.sql` (motor de disponibilidade e RPCs transacionais)
- **Observação de dependências:** `npm audit` reportou 4 alertas (1 moderado, 1 alto, 2 críticos) e aviso de `recharts@2.x` depreciado; revisar nas Etapas 14/16.

## Próximos Passos

1. Aplicar a migration `000004` no SQL Editor do Supabase.
2. Iniciar a **Etapa 7 (Calendário Público)** e **Etapa 8 (Formulário de Reserva)** conectando diretamente às RPCs `get_public_locations`, `get_month_availability`, `get_available_slots` e `create_public_reservation`.

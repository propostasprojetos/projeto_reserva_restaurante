# Status do Projeto

> Última atualização: 2026-12-28

## Etapa Atual
**Etapa 5: Horários de Funcionamento** — concluída e validada com `typecheck`/`build`. Pronto para iniciar a **Etapa 6: Motor de Disponibilidade** (regras flexíveis, exceções, advisory lock e testes dos casos A, B e C).

## Etapas Concluídas / Em Andamento

- [x] **Etapa 1:** Análise do legado, limpeza, estrutura React+Vite+TS+Tailwind, UI base, layouts e 6 docs
- [x] **Etapa 2:** Migrations `000001` e `000002`, Supabase `db_reserva_mesas` configurado, Vercel (`donaivonereserva`) conectada e **login admin testado e funcionando**
- [x] **Etapa 3:** Página `/admin/configuracoes` (Identidade/Logo/WhatsApp, Cores dinâmicas, Operação, LGPD), `audit_logs`, migration `000003` (Storage + RPC pública `get_public_restaurant_info`) e portal público conectado a **Dona Ivone Butiquim**
- [x] **Etapa 4:** Página `/admin/localizacoes` com abas de **Localizações** e **Mesas Individuais (Modo B)**, KPIs, filtros, validação de reservas futuras ao desativar/arquivar e auditoria real
- [x] **Etapa 5:** Página `/admin/horarios` com múltiplos turnos por dia, validação contra sobreposição, cópia rápida (ter–sex), modelo sugerido, duração/antecedência sincronizadas e prévia ao vivo dos horários

## Roteiro das 16 Etapas

1. **[Concluída]** Análise e estrutura inicial
2. **[Concluída]** Supabase e autenticação
3. **[Concluída — aplicar migration 000003 se ainda não rodou]** Configurações do restaurante
4. **[Concluída]** Localizações e mesas
5. **[Concluída]** Horários de funcionamento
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

- **Migration `000003`:** executar `supabase/migrations/20261228000003_storage_and_settings.sql` no SQL Editor do Supabase (cria o bucket `restaurant-assets` para upload de logotipo, atualiza o nome para `Dona Ivone Butiquim` e cria a RPC pública `get_public_restaurant_info`).
- **Observação de dependências:** `npm audit` reportou 4 alertas (1 moderado, 1 alto, 2 críticos) e aviso de `recharts@2.x` depreciado; revisar nas Etapas 14/16.

## Próximos Passos

1. Iniciar a **Etapa 6: Motor de Disponibilidade** (migration SQL com RPCs transacionais, `pg_advisory_xact_lock`, regras ativáveis individualmente, exceções, pagina de configuração `/admin/regras` e testes dos cenários A, B e C).

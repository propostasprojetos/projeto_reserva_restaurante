# Status do Projeto

> Última atualização: 2026-12-28

## Etapa Atual
**Etapa 14: Segurança e LGPD** — concluída no código, com **code-splitting (`React.lazy`)** nas rotas administrativas, página `/admin/auditoria`, canal de solicitação do titular em `/privacidade` e migration `000005` criada. Pendente aplicar `20261228000005_lgpd_and_security.sql` no SQL Editor do Supabase. Pronto para a **Etapa 15: Testes Completos**.

## Etapas Concluídas / Em Andamento

- [x] **Etapa 1:** Estrutura inicial independente, design system e documentação
- [x] **Etapa 2:** Supabase `db_reserva_mesas`, migrations `000001`/`000002`, Vercel (`donaivonereserva`) e login real
- [x] **Etapa 3:** `/admin/configuracoes` + migration `000003` + portal público **Dona Ivone Butiquim**
- [x] **Etapa 4:** `/admin/localizacoes` (Localizações e Mesas Individuais Modo B)
- [x] **Etapa 5:** `/admin/horarios` (múltiplos turnos por dia, validação e prévia)
- [x] **Etapa 6:** Migration `000004` aplicada + `/admin/regras` + testes A/B/C
- [x] **Etapa 7:** Calendário público real (`AvailabilityCalendar`)
- [x] **Etapa 8:** Formulário público ponta a ponta, protocolo e WhatsApp
- [x] **Etapa 9:** `/admin/reservas` completo
- [x] **Etapa 10:** Aprovação manual e automática com expiração e revalidação
- [x] **Etapa 11:** `/admin/bloqueios` (bloqueios com alerta de impacto + exceções por data)
- [x] **Etapa 12:** `/admin` (KPIs, gráficos Recharts, CSV seguro) + `/admin/calendario` (dia/semana/mês)
- [x] **Etapa 13:** Integração WhatsApp por link internacional e template configurável
- [x] **Etapa 14:** Migration `000005`, `/admin/auditoria` (logs, solicitações LGPD, retenção/anonimização e checklist), formulário do titular em `/privacidade` e code-splitting das rotas admin

## Roteiro das 16 Etapas

1. **[Concluída]** Análise e estrutura inicial
2. **[Concluída]** Supabase e autenticação
3. **[Concluída]** Configurações do restaurante
4. **[Concluída]** Localizações e mesas
5. **[Concluída]** Horários de funcionamento
6. **[Concluída]** Motor de disponibilidade
7. **[Concluída]** Calendário público
8. **[Concluída]** Formulário de reserva
9. **[Concluída]** Gerenciamento de reservas
10. **[Concluída]** Aprovação manual e automática
11. **[Concluída]** Bloqueios e exceções
12. **[Concluída]** Dashboard e relatórios (+ Calendário Admin)
13. **[Concluída]** WhatsApp
14. **[Concluída — aplicar migration 000005]** Segurança e LGPD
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

- **Migration pendente no SQL Editor do Supabase:** `supabase/migrations/20261228000005_lgpd_and_security.sql` (solicitações LGPD públicas + anonimização owner-only por retenção).
- **Observação de dependências:** `npm audit` será detalhado na Etapa 14/16 antes do lançamento final.

## Próximos Passos

1. Aplicar a migration `000005` no SQL Editor do Supabase.
2. Iniciar a **Etapa 15: Testes Completos** (roteiro dos 20 cenários obrigatórios + testes automatizados adicionais de formatters/whatsapp/csv).

# Status do Projeto

> Última atualização: 2026-12-28

## Etapa Atual
**Etapa 8: Formulário de Reserva** — concluída, validada (`13/13` testes, `typecheck` e `build` OK) e enviada ao GitHub! O **fluxo público ponta a ponta** (consulta real → seleção → reserva → protocolo → WhatsApp) já está 100% funcional. Pronto para iniciar a **Etapa 9: Gerenciamento de Reservas (Painel Admin)**.

## Etapas Concluídas / Em Andamento

- [x] **Etapa 1:** Análise do legado, limpeza, estrutura React+Vite+TS+Tailwind, UI base, layouts e 6 docs
- [x] **Etapa 2:** Migrations `000001` e `000002`, Supabase `db_reserva_mesas` configurado, Vercel (`donaivonereserva`) conectada e **login admin testado e funcionando**
- [x] **Etapa 3:** Página `/admin/configuracoes` + migration `000003` (Storage + RPC pública `get_public_restaurant_info`) + portal público **Dona Ivone Butiquim**
- [x] **Etapa 4:** Página `/admin/localizacoes` (Localizações e Mesas Individuais Modo B)
- [x] **Etapa 5:** Página `/admin/horarios` (múltiplos turnos por dia, validação contra sobreposição e prévia de horários)
- [x] **Etapa 6:** Migration `000004` aplicada com sucesso (com fix `gen_random_uuid`), página `/admin/regras` e testes dos cenários A, B e C
- [x] **Etapa 7:** Calendário público real (`AvailabilityCalendar`) com navegação mês/ano, indicadores acessíveis e filtros dinâmicos
- [x] **Etapa 8:** Formulário público de reserva (`ReservationFormCard`) com validação Zod, máscara BR, honeypot anti-spam, consentimento LGPD, `idempotency_key`, persistência via `create_public_reservation` e tela de confirmação (`BookingSuccessCard`) com protocolo e link WhatsApp

## Roteiro das 16 Etapas

1. **[Concluída]** Análise e estrutura inicial
2. **[Concluída]** Supabase e autenticação
3. **[Concluída]** Configurações do restaurante
4. **[Concluída]** Localizações e mesas
5. **[Concluída]** Horários de funcionamento
6. **[Concluída]** Motor de disponibilidade
7. **[Concluída]** Calendário público
8. **[Concluída]** Formulário de reserva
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

- **Observação de dependências:** `npm audit` reportou 4 alertas (1 moderado, 1 alto, 2 críticos) e aviso de `recharts@2.x` depreciado; revisar nas Etapas 14/16.

## Próximos Passos

1. Iniciar a **Etapa 9: Gerenciamento de Reservas** (listagem, busca, filtros, ordenação, paginação, criação manual, edição com revalidação, aprovação/cancelamento, registro de comparecimento e histórico).

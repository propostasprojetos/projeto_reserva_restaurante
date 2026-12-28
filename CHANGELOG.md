# Changelog

Todas as mudanças relevantes deste projeto serão registradas neste arquivo.

## [1.2.0] - 2026-12-28

### Adicionado
- Migration `20261228000006_reasons_and_duration_analytics.sql`:
  - Tabela `reservation_reasons` (gerenciada pelo admin, com duração estimada opcional por ocasião).
  - Colunas em `reservations`: `reason_id`, `checked_in_at`, `checked_out_at` e `actual_duration_min`.
  - RPCs `get_public_reservation_reasons`, `admin_record_checkin`, `admin_record_checkout`, `get_duration_analytics` (média, mediana, mín/máx geral, por motivo e por faixa de pessoas) e `resolve_effective_duration`.
  - Atualização retrocompatível de `get_available_slots`, `create_public_reservation`, `admin_create_reservation` e `admin_update_reservation` para aceitar `p_reason_id` opcional.
- Página `/admin/motivos` (`Motivos e Permanência`) com duas abas: CRUD de motivos e análise inteligente de permanência real com botão de **1 clique** (com confirmação) para aplicar a sugestão como duração padrão ou duração do motivo.
- Seletor opcional de motivo/ocasião no portal público (recalcula horários em tempo real), na tela de confirmação e nos modais de criação/edição admin.
- Painel **Tempo real de permanência** no modal de detalhes de `/admin/reservas` (`Registrar chegada agora`, `Registrar saída agora` e ajuste manual de horários).
- Testes unitários de `duration-utils.ts` (+3 testes).

## [1.1.0] - 2026-12-28

### Adicionado
- Componentes acessíveis `HelpTip`, `FieldLabel` e `TabIntro` (`src/components/shared/help-tip.tsx`), compatíveis com hover/foco no desktop e toque no celular (fecham ao tocar fora ou pressionar `Esc`).
- Faixas explicativas (`TabIntro`) em todas as abas e páginas do painel administrativo (Dashboard, Reservas, Calendário, Localizações, Mesas, Horários, Regras, Bloqueios, Exceções, Auditoria, Solicitações LGPD, Retenção & Segurança e Configurações — Identidade, Cores, Operação e LGPD).
- Balões explicativos (`?`) em todos os campos de formulário do painel administrativo, modais (Localização, Mesa, Reserva, Bloqueio, Exceção e Solicitação LGPD) e formulário público de reserva.

## [1.0.0] - 2026-12-28

### Adicionado
- `DEPLOYMENT.md` com checklist completo de produção (5 migrations Supabase, variáveis Vercel, Redirect URLs, domínio/HTTPS, `pg_cron` opcional e monitoramento).
- Atualização dos metadados de `index.html` para **Dona Ivone Butiquim | Reservas**.
- Links de `TESTING_CHECKLIST.md` e `DEPLOYMENT.md` em `README.md`.
- Conclusão formal das 16 etapas no `PROJECT_STATUS.md`.

## [0.15.0] - 2026-12-28

### Adicionado
- Testes unitários de `formatters.ts` (telefone BR, DDI internacional, data sem deslocamento de fuso, escape CSV contra formula injection) e `whatsapp.ts` (URL `wa.me`, telefone inválido, template padrão e personalizado).
- 3 novos casos de borda em `availability-evaluator.test.ts` (máximo de reservas por horário, bloqueio parcial por horário e edição excluindo a própria reserva).
- `TESTING_CHECKLIST.md` com o roteiro completo dos 20 cenários obrigatórios de homologação.

## [0.14.0] - 2026-12-28

### Adicionado
- Migration `20261228000005_lgpd_and_security.sql` com RPC pública `submit_privacy_request` (sem leitura anônima) e RPC owner-only `admin_anonymize_expired_data` (com simulação dry-run e preservação de métricas).
- Página `/admin/auditoria` (`AdminAuditPage`) com 3 abas: Logs de auditoria (busca, filtro por entidade, detalhes JSON), Solicitações LGPD (cadastro manual e fluxo de status) e Retenção/Checklist de segurança.
- Canal público de solicitação do titular (com honeypot anti-spam) em `/privacidade`.
- Code-splitting (`React.lazy` + `Suspense`) em todas as rotas administrativas em `src/App.tsx`.

## [0.12.0] - 2026-12-28

### Adicionado
- Página `/admin` (`AdminDashboardPage`) com KPIs reais (hoje, semana, mês, pessoas esperadas, pendentes, confirmadas, cancelamentos, taxa de ocupação), filtro por localização, gráficos Recharts (pessoas/dia e por localização) e exportação CSV segura com BOM UTF-8.
- Página `/admin/calendario` (`AdminCalendarPage`) com visões **Diária**, **Semanal** e **Mensal**, barra de ocupação, filtro por localização e criação de reserva diretamente na data selecionada.
- Consolidação da **Etapa 13 (WhatsApp)** com link internacional e template configurável no portal público, tela de sucesso, listagem e detalhes das reservas.

## [0.11.0] - 2026-12-28

### Adicionado
- Página `/admin/bloqueios` com duas abas:
  - **Bloqueios:** dia inteiro, horário específico, intervalo de datas ou localização, motivo, reabertura/reativação/exclusão, alerta automático quando existem reservas ativas impactadas (sem cancelar automaticamente) e invalidação imediata do calendário público.
  - **Exceções por data:** sobrescrita granular de qualquer limite (global ou por localização) com validação de unicidade (`23505`).
- Auditoria de todas as alterações em `public.audit_logs`.

## [0.9.0] - 2026-12-28

### Adicionado
- Página `/admin/reservas` completa com pesquisa (protocolo, nome, telefone, e-mail), filtros por status/localização/período, ordenação e paginação.
- Modal de criação manual e edição com revalidação transacional (`admin_create_reservation` e `admin_update_reservation`) e seleção de mesa individual opcional.
- Modal de detalhes com aprovação/revalidação (`admin_approve_reservation`), registro de comparecimento/no-show, cancelamento com motivo, linha do tempo (`reservation_history`) e botão rápido do WhatsApp com template do restaurante.
- Consolidação da Etapa 10 (modos automático/manual, expiração automática e revalidação sob lock).

## [0.8.0] - 2026-12-28

### Adicionado
- `ReservationFormCard` (`src/features/booking/reservation-form-card.tsx`) com validação Zod, máscara de telefone brasileiro, consentimento LGPD obrigatório, campo honeypot anti-spam, `idempotency_key` contra duplicidade e tratamento de conflito concorrente.
- `BookingSuccessCard` (`src/features/booking/booking-success-card.tsx`) com protocolo copiável, resumo completo, status, aviso de expiração (quando pendente) e link de WhatsApp pré-preenchido.
- Fluxo público completo ponta a ponta em `/`.

## [0.7.0] - 2026-12-28

### Adicionado
- Queries públicas reais (`src/features/booking/use-booking-queries.ts`): `get_public_locations`, `get_month_availability` e `get_available_slots`.
- Componente `AvailabilityCalendar` (`src/features/booking/availability-calendar.tsx`) responsivo e acessível com navegação por mês/ano, destaque do dia atual no fuso do restaurante e indicadores verde/amarelo/vermelho/cinza com legendas.
- Portal público (`/`) atualizado com seletor de quantidade de pessoas, filtro dinâmico de localizações e painel de horários/ambientes disponíveis reais (sem dados simulados).

### Corrigido
- `20261228000004_availability_engine.sql`: substituído `gen_random_bytes` por `gen_random_uuid()` nativo na geração do protocolo.

## [0.6.0] - 2026-12-28

### Adicionado
- Migration `20261228000004_availability_engine.sql` com o motor completo no PostgreSQL:
  - `expire_pending_reservations`, `generate_reservation_protocol`, `get_peak_concurrent_guests` (sweep-line exato), `check_slot_availability`.
  - RPCs públicas seguras (sem PII): `get_public_locations`, `get_available_slots`, `get_month_availability`, `create_public_reservation`.
  - RPCs administrativas transacionais: `admin_create_reservation`, `admin_approve_reservation`, `admin_update_reservation`.
  - Controle de concorrência com `pg_advisory_xact_lock` e idempotência por `idempotency_key`.
- Página `/admin/regras` com ativação/desativação individual de cada regra e resumo de regras ativas.
- Avaliador TypeScript puro (`availability-evaluator.ts`) e 8 novos testes cobrindo os Exemplos A, B, C, sweep-line, expiração, exceções por data, bloqueios e capacidade por localização.
- Tipagem completa das RPCs em `src/lib/database.types.ts`.

## [0.5.0] - 2026-12-28

### Adicionado
- Página `/admin/horarios` com gestão completa de dias e múltiplos turnos por dia (almoço e jantar, por exemplo).
- Validação de abertura < fechamento e detecção de sobreposição entre turnos do mesmo dia.
- Prévia ao vivo dos horários de reserva gerados conforme duração padrão e intervalo.
- Botão para carregar modelo sugerido (sem salvamento automático) e cópia rápida de turnos (terça a sexta).
- Sincronização dos parâmetros globais (`default_duration_min`, `slot_interval_min`, `min_advance_min`, `max_advance_days`) e auditoria em `public.audit_logs`.

## [0.4.0] - 2026-12-28

### Adicionado
- Página `/admin/localizacoes` completa com duas abas:
  - **Localizações:** CRUD, ordem de exibição, capacidade máxima, ativar/desativar/reativar/arquivar, filtros por status e alerta caso existam reservas futuras antes de desativar/arquivar (sem cancelar automaticamente).
  - **Mesas Individuais (Modo B):** CRUD opcional por localização, mínimo/máximo de lugares, prevenção de código duplicado (`23505`), filtros por localização/status e alerta de reservas futuras.
- KPIs de localizações ativas, capacidade total, mesas ativas e lugares somados.
- Registro de todas as operações em `public.audit_logs`.

## [0.3.0] - 2026-12-28

### Adicionado
- Migration `20261228000003_storage_and_settings.sql` com bucket `restaurant-assets` (políticas RLS por pasta do restaurante), atualização inicial para `Dona Ivone Butiquim` e RPC pública segura `get_public_restaurant_info`.
- Tema dinâmico (`src/lib/theme.ts`) com ajuste automático de contraste e aplicação em tempo real.
- Hook `usePublicRestaurant` conectando o portal público (`/`) e `/privacidade` aos dados reais do restaurante.
- Página completa `/admin/configuracoes` com abas: Identidade (upload/remoção de logotipo, telefone, WhatsApp e preview do template), Cores (color pickers + restauração do padrão), Operação (fuso horário, modo de aprovação, expiração, Modo A/B, duração, intervalo, antecedência e limiar de vagas) e LGPD (retenção e texto complementar).
- Registro automático de alterações em `public.audit_logs`.

## [0.2.0] - 2026-12-28

### Adicionado
- `supabase/config.toml` e migrations versionadas em `supabase/migrations/`:
  - `20261228000001_initial_schema.sql`: 12 tabelas, índices, `btree_gist` (`EXCLUDE USING gist` para mesas individuais no Modo B), helpers de autorização e RLS restritiva sem exposição pública de PII.
  - `20261228000002_bootstrap_restaurant.sql`: registro inicial idempotente do restaurante, regras padrão e função protegida `link_initial_owner`.
- Tipagem TypeScript completa do banco em `src/lib/database.types.ts` e cliente tipado em `src/lib/supabase.ts`.
- Contexto real de autenticação (`src/features/auth/auth-context.tsx`) com validação de vínculo ativo em `public.admin_users`.
- Login administrativo real com React Hook Form + Zod, recuperação de senha (`/admin/login`), tela `/admin/redefinir-senha`, `ProtectedRoute` com bloqueio para usuários não autorizados e logout na sidebar/drawer.
- Suporte a `VITE_SUPABASE_ANON_KEY` e `VITE_SUPABASE_PUBLISHABLE_KEY` em `src/lib/env.ts`.

## [0.1.0] - 2026-12-28

### Adicionado
- Estrutura inicial independente em React 18, TypeScript, Vite 6 e Tailwind CSS v4.
- Tokens de design em 2 camadas com paleta inicial `#173D32`, `#C9A45C`, `#FFFFFF` e `#F7F7F2`.
- Primitivos de UI acessíveis e responsivos em `src/components/ui/` (lowercase).
- Componentes compartilhados (`PageHeader`, `StatCard`, `StatusBadge`, `LoadingState`, `EmptyState`, `ErrorState`).
- Layouts `PublicLayout`, `AdminLayout` (sidebar desktop + drawer mobile) e `ProtectedRoute`.
- Páginas iniciais: portal público (`/`), política de privacidade (`/privacidade`), login administrativo (`/admin/login`) e estrutura navegável de `/admin/*`.
- Utilitários base (`supabase.ts`, `env.ts`, `formatters.ts`, `whatsapp.ts`, `constants.ts`).
- Configuração `vercel.json` para SPA e headers de segurança HTTP.
- Documentação inicial: `README.md`, `ARCHITECTURE.md`, `DATABASE.md`, `BUSINESS_RULES.md`, `PROJECT_STATUS.md`, `CHANGELOG.md`.

### Corrigido
- Adicionado `"react-dom": "^18.3.1"` explicitamente em `package.json` para evitar conflito de peer dependency com `react-dom@19`.

### Validado
- `npm install`, `npm run typecheck` e `npm run build` executados com sucesso (Node v26.15.1, npm 11.21.3, Vite v6.4.6).

### Removido
- Arquivos legados do SaaS de referência (com autorização do usuário e backup externo), garantindo independência total do novo projeto e ausência de credenciais antigas.

# Banco de Dados (Supabase / PostgreSQL)

> **Status:** migrations `20261228000001_initial_schema.sql` e `20261228000002_bootstrap_restaurant.sql` criadas em `supabase/migrations/` na **Etapa 2** para o novo projeto Supabase independente.

## 1. Entidades Planejadas

| Tabela | Finalidade |
| --- | --- |
| `restaurants` | Dados do restaurante, logo, endereço, telefone, WhatsApp, cores, fuso horário (`timezone`), `approval_mode`, `pending_expiration_minutes`, `capacity_mode` (`location` \| `table`), duração padrão, antecedência mínima/máxima e texto LGPD. |
| `admin_users` | Vínculo de usuários do `auth.users` ao restaurante, `role` (`owner` \| `manager` \| `staff`) e status `active`. |
| `locations` | Ambientes cadastrados pelo admin (Área interna, Varanda, Jardim etc.), descrição, `max_capacity`, status (`active` \| `inactive` \| `archived`) e ordenação. |
| `tables` | Mesas individuais (opcional, Modo B): `location_id`, `code`, `seats`, `min_seats`, status. |
| `operating_hours` | Horários por dia da semana (0–6) com suporte a **múltiplos turnos por dia** (`open_time`, `close_time`, `slot_step_min`, `active`). |
| `capacity_rules` | Regras flexíveis com toggles individuais (`enable_*`) e limites numéricos. |
| `rule_exceptions` | Exceções de limites para datas específicas (e opcionalmente localização), sobrepondo apenas as colunas preenchidas. |
| `blocks` | Bloqueios de dia inteiro, horário, intervalo de datas ou localização específica com motivo e status. |
| `reservations` | Reservas com `protocol` único, dados do cliente, `party_size`, `reservation_date`, `start_at`/`end_at` (`TIMESTAMPTZ`), `status`, `expires_at`, `source`, `idempotency_key`, `lgpd_consent_at` e `archived_at`. |
| `reservation_history` | Histórico de alterações de status e edições por reserva. |
| `audit_logs` | Registro de ações administrativas relevantes (criação, edição, bloqueios, regras, configurações). |
| `privacy_requests` | Registro de solicitações de titulares de dados (LGPD). |

## 2. Constraints e Índices Críticos

- `btree_gist` habilitada para `EXCLUDE USING gist` em `reservations` no Modo B (`table_id IS NOT NULL AND status IN ('pending', 'confirmed', 'completed')`).
- `UNIQUE (restaurant_id, protocol)` e `UNIQUE (restaurant_id, idempotency_key)`.
- Índices em `(restaurant_id, reservation_date, status)`, `(restaurant_id, start_at, end_at)` e `(location_id, start_at)`.

## 3. RPCs Planejadas (Etapa 6)

- `fn_expire_pending_reservations(p_restaurant_id)`
- `fn_get_public_restaurant_info(p_slug)`
- `fn_get_month_availability(p_restaurant_id, p_year, p_month, p_party_size, p_location_id)`
- `fn_get_available_slots(p_restaurant_id, p_date, p_party_size, p_location_id)`
- `fn_create_reservation(...)` — validação completa + advisory lock + idempotência
- `fn_update_or_approve_reservation(...)` — revalidação sob advisory lock

## 4. Diretrizes de RLS

- Todas as tabelas com `ENABLE ROW LEVEL SECURITY`.
- **Nenhum `SELECT` anônimo em `reservations`, `admin_users`, `audit_logs` ou `privacy_requests`.**
- Helper `public.get_admin_restaurant_id()` validando `active = true`.
- Views administrativas sempre com `WITH (security_invoker = true)`.

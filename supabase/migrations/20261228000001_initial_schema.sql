-- =====================================================================
-- Migration 0001: Schema inicial independente do Sistema de Reservas
-- Projeto: sistema-reservas-restaurante (Supabase / PostgreSQL)
-- Segurança: RLS restritiva desde o início, sem exposição pública de PII.
-- =====================================================================

-- 1. Extensões necessárias
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 2. Trigger helper genérico para updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- =====================================================================
-- TABELA 1: restaurants
-- Configurações gerais, identidade visual, WhatsApp e parâmetros base.
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.restaurants (
    id                          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                        TEXT        NOT NULL UNIQUE,
    name                        TEXT        NOT NULL,
    description                 TEXT,
    logo_url                    TEXT,
    address                     TEXT,
    phone                       TEXT,
    whatsapp_number             TEXT,
    whatsapp_template           TEXT,
    primary_color               TEXT        NOT NULL DEFAULT '#173D32',
    accent_color                TEXT        NOT NULL DEFAULT '#C9A45C',
    background_color            TEXT        NOT NULL DEFAULT '#F7F7F2',
    surface_color               TEXT        NOT NULL DEFAULT '#FFFFFF',
    text_muted_color            TEXT        NOT NULL DEFAULT '#5C6662',
    timezone                    TEXT        NOT NULL DEFAULT 'America/Sao_Paulo',
    approval_mode               TEXT        NOT NULL DEFAULT 'manual'
                                    CHECK (approval_mode IN ('auto', 'manual')),
    pending_expiration_minutes  INTEGER     NOT NULL DEFAULT 60
                                    CHECK (pending_expiration_minutes BETWEEN 5 AND 10080),
    capacity_mode               TEXT        NOT NULL DEFAULT 'location'
                                    CHECK (capacity_mode IN ('location', 'table')),
    default_duration_min        INTEGER     NOT NULL DEFAULT 120
                                    CHECK (default_duration_min BETWEEN 15 AND 720),
    slot_interval_min           INTEGER     NOT NULL DEFAULT 30
                                    CHECK (slot_interval_min BETWEEN 5 AND 240),
    min_advance_min             INTEGER     NOT NULL DEFAULT 60
                                    CHECK (min_advance_min >= 0),
    max_advance_days            INTEGER     NOT NULL DEFAULT 60
                                    CHECK (max_advance_days BETWEEN 1 AND 365),
    low_availability_threshold  INTEGER     NOT NULL DEFAULT 25
                                    CHECK (low_availability_threshold BETWEEN 1 AND 99),
    privacy_policy_text         TEXT,
    data_retention_days         INTEGER     NOT NULL DEFAULT 365
                                    CHECK (data_retention_days BETWEEN 30 AND 3650),
    is_active                   BOOLEAN     NOT NULL DEFAULT true,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_restaurants_updated_at
    BEFORE UPDATE ON public.restaurants
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- TABELA 2: admin_users
-- Vincula usuários do Supabase Auth (auth.users) ao restaurante.
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.admin_users (
    id              UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    restaurant_id   UUID        NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    email           TEXT        NOT NULL,
    full_name       TEXT        NOT NULL,
    role            TEXT        NOT NULL DEFAULT 'owner'
                        CHECK (role IN ('owner', 'manager', 'staff')),
    active          BOOLEAN     NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_users_restaurant_id
    ON public.admin_users(restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_users_restaurant_email
    ON public.admin_users(restaurant_id, lower(email));

CREATE TRIGGER trg_admin_users_updated_at
    BEFORE UPDATE ON public.admin_users
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- Helpers de autorização (usados nas políticas RLS)
-- =====================================================================
CREATE OR REPLACE FUNCTION public.get_admin_restaurant_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT restaurant_id
    FROM public.admin_users
    WHERE id = auth.uid()
      AND active = true
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_restaurant_admin(p_restaurant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE id = auth.uid()
          AND restaurant_id = p_restaurant_id
          AND active = true
    );
$$;

CREATE OR REPLACE FUNCTION public.has_admin_role(p_restaurant_id UUID, p_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE id = auth.uid()
          AND restaurant_id = p_restaurant_id
          AND active = true
          AND role = ANY (p_roles)
    );
$$;

-- =====================================================================
-- TABELA 3: locations (ambientes / localizações)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.locations (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id   UUID        NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    name            TEXT        NOT NULL,
    description     TEXT,
    max_capacity    INTEGER     NOT NULL CHECK (max_capacity > 0),
    status          TEXT        NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'inactive', 'archived')),
    sort_order      INTEGER     NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_locations_restaurant_status
    ON public.locations(restaurant_id, status, sort_order);

CREATE TRIGGER trg_locations_updated_at
    BEFORE UPDATE ON public.locations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- TABELA 4: tables (mesas individuais — opcional, Modo B)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.tables (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id   UUID        NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    location_id     UUID        NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
    code            TEXT        NOT NULL,
    seats           INTEGER     NOT NULL CHECK (seats > 0),
    min_seats       INTEGER     NOT NULL DEFAULT 1 CHECK (min_seats > 0),
    status          TEXT        NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'inactive', 'archived')),
    notes           TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (min_seats <= seats),
    UNIQUE (restaurant_id, location_id, code)
);

CREATE INDEX IF NOT EXISTS idx_tables_location_status
    ON public.tables(location_id, status);

CREATE TRIGGER trg_tables_updated_at
    BEFORE UPDATE ON public.tables
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- TABELA 5: operating_hours (múltiplos turnos por dia da semana)
-- day_of_week: 0 = Domingo, 1 = Segunda, ..., 6 = Sábado
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.operating_hours (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id   UUID        NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    day_of_week     INTEGER     NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    open_time       TIME        NOT NULL,
    close_time      TIME        NOT NULL,
    slot_step_min   INTEGER     CHECK (slot_step_min IS NULL OR slot_step_min BETWEEN 5 AND 240),
    active          BOOLEAN     NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (open_time < close_time)
);

CREATE INDEX IF NOT EXISTS idx_operating_hours_lookup
    ON public.operating_hours(restaurant_id, day_of_week, active);

CREATE TRIGGER trg_operating_hours_updated_at
    BEFORE UPDATE ON public.operating_hours
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- TABELA 6: capacity_rules (regras flexíveis ativáveis individualmente)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.capacity_rules (
    id                              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id                   UUID        NOT NULL UNIQUE REFERENCES public.restaurants(id) ON DELETE CASCADE,
    enable_max_reservations_per_day BOOLEAN     NOT NULL DEFAULT false,
    max_reservations_per_day        INTEGER     CHECK (max_reservations_per_day IS NULL OR max_reservations_per_day > 0),
    enable_max_guests_per_day       BOOLEAN     NOT NULL DEFAULT false,
    max_guests_per_day              INTEGER     CHECK (max_guests_per_day IS NULL OR max_guests_per_day > 0),
    enable_max_guests_per_res       BOOLEAN     NOT NULL DEFAULT true,
    max_guests_per_reservation      INTEGER     NOT NULL DEFAULT 20 CHECK (max_guests_per_reservation > 0),
    enable_max_reservations_per_slot BOOLEAN    NOT NULL DEFAULT false,
    max_reservations_per_slot       INTEGER     CHECK (max_reservations_per_slot IS NULL OR max_reservations_per_slot > 0),
    enable_max_concurrent_guests    BOOLEAN     NOT NULL DEFAULT true,
    max_concurrent_guests           INTEGER     NOT NULL DEFAULT 40 CHECK (max_concurrent_guests > 0),
    enable_location_capacity        BOOLEAN     NOT NULL DEFAULT true,
    enable_table_capacity           BOOLEAN     NOT NULL DEFAULT false,
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_capacity_rules_updated_at
    BEFORE UPDATE ON public.capacity_rules
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- TABELA 7: rule_exceptions (regras personalizadas por data específica)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.rule_exceptions (
    id                          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id               UUID        NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    exception_date              DATE        NOT NULL,
    location_id                 UUID        REFERENCES public.locations(id) ON DELETE CASCADE,
    max_reservations_per_day    INTEGER     CHECK (max_reservations_per_day IS NULL OR max_reservations_per_day > 0),
    max_guests_per_day          INTEGER     CHECK (max_guests_per_day IS NULL OR max_guests_per_day > 0),
    max_guests_per_reservation  INTEGER     CHECK (max_guests_per_reservation IS NULL OR max_guests_per_reservation > 0),
    max_reservations_per_slot   INTEGER     CHECK (max_reservations_per_slot IS NULL OR max_reservations_per_slot > 0),
    max_concurrent_guests       INTEGER     CHECK (max_concurrent_guests IS NULL OR max_concurrent_guests > 0),
    location_max_capacity       INTEGER     CHECK (location_max_capacity IS NULL OR location_max_capacity > 0),
    notes                       TEXT,
    active                      BOOLEAN     NOT NULL DEFAULT true,
    created_by                  UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rule_exceptions_lookup
    ON public.rule_exceptions(restaurant_id, exception_date, active);
CREATE UNIQUE INDEX IF NOT EXISTS idx_rule_exceptions_unique_global
    ON public.rule_exceptions(restaurant_id, exception_date)
    WHERE location_id IS NULL AND active = true;
CREATE UNIQUE INDEX IF NOT EXISTS idx_rule_exceptions_unique_location
    ON public.rule_exceptions(restaurant_id, exception_date, location_id)
    WHERE location_id IS NOT NULL AND active = true;

CREATE TRIGGER trg_rule_exceptions_updated_at
    BEFORE UPDATE ON public.rule_exceptions
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- TABELA 8: blocks (bloqueios de dia, horário, intervalo ou localização)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.blocks (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id   UUID        NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    scope           TEXT        NOT NULL
                        CHECK (scope IN ('full_day', 'time_range', 'date_range', 'location')),
    location_id     UUID        REFERENCES public.locations(id) ON DELETE CASCADE,
    start_date      DATE        NOT NULL,
    end_date        DATE        NOT NULL,
    start_time      TIME,
    end_time        TIME,
    reason          TEXT        NOT NULL,
    active          BOOLEAN     NOT NULL DEFAULT true,
    created_by      UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (start_date <= end_date),
    CHECK (
        (start_time IS NULL AND end_time IS NULL)
        OR (start_time IS NOT NULL AND end_time IS NOT NULL AND start_time < end_time)
    )
);

CREATE INDEX IF NOT EXISTS idx_blocks_lookup
    ON public.blocks(restaurant_id, active, start_date, end_date);

CREATE TRIGGER trg_blocks_updated_at
    BEFORE UPDATE ON public.blocks
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- TABELA 9: reservations
-- Nenhuma leitura pública direta é permitida (proteção LGPD).
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.reservations (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id       UUID        NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    protocol            TEXT        NOT NULL,
    location_id         UUID        NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
    table_id            UUID        REFERENCES public.tables(id) ON DELETE SET NULL,
    customer_name       TEXT        NOT NULL,
    customer_phone      TEXT        NOT NULL,
    customer_email      TEXT,
    notes               TEXT,
    party_size          INTEGER     NOT NULL CHECK (party_size > 0),
    reservation_date    DATE        NOT NULL,
    start_at            TIMESTAMPTZ NOT NULL,
    end_at              TIMESTAMPTZ NOT NULL,
    duration_min        INTEGER     NOT NULL CHECK (duration_min > 0),
    status              TEXT        NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed', 'no_show', 'expired')),
    expires_at          TIMESTAMPTZ,
    source              TEXT        NOT NULL DEFAULT 'public'
                            CHECK (source IN ('public', 'admin')),
    idempotency_key     TEXT,
    cancelled_by        TEXT        CHECK (cancelled_by IS NULL OR cancelled_by IN ('customer', 'admin', 'system')),
    cancellation_reason TEXT,
    lgpd_consent_at     TIMESTAMPTZ,
    created_by          UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    archived_at         TIMESTAMPTZ,
    CHECK (start_at < end_at),
    UNIQUE (restaurant_id, protocol)
);

-- Previne envio duplicado por duplo clique ou falha de rede
CREATE UNIQUE INDEX IF NOT EXISTS idx_reservations_idempotency
    ON public.reservations(restaurant_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reservations_date_status
    ON public.reservations(restaurant_id, reservation_date, status);
CREATE INDEX IF NOT EXISTS idx_reservations_interval
    ON public.reservations(restaurant_id, start_at, end_at)
    WHERE status IN ('pending', 'confirmed', 'completed');
CREATE INDEX IF NOT EXISTS idx_reservations_location_interval
    ON public.reservations(location_id, start_at, end_at)
    WHERE status IN ('pending', 'confirmed', 'completed');
CREATE INDEX IF NOT EXISTS idx_reservations_pending_exp
    ON public.reservations(restaurant_id, expires_at)
    WHERE status = 'pending' AND expires_at IS NOT NULL;

-- Garantia atômica contra sobreposição de mesas individuais (Modo B)
ALTER TABLE public.reservations
    DROP CONSTRAINT IF EXISTS reservations_no_table_overlap;
ALTER TABLE public.reservations
    ADD CONSTRAINT reservations_no_table_overlap
    EXCLUDE USING gist (
        table_id WITH =,
        tstzrange(start_at, end_at, '[)') WITH &&
    )
    WHERE (table_id IS NOT NULL AND status IN ('pending', 'confirmed', 'completed'));

CREATE TRIGGER trg_reservations_updated_at
    BEFORE UPDATE ON public.reservations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- TABELA 10: reservation_history
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.reservation_history (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id  UUID        NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
    restaurant_id   UUID        NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    previous_status TEXT,
    new_status      TEXT        NOT NULL,
    changed_by      UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
    change_summary  TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reservation_history_res
    ON public.reservation_history(reservation_id, created_at DESC);

-- =====================================================================
-- TABELA 11: audit_logs
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id   UUID        NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    user_id         UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
    action          TEXT        NOT NULL,
    entity_type     TEXT        NOT NULL,
    entity_id       UUID,
    metadata        JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_lookup
    ON public.audit_logs(restaurant_id, created_at DESC);

-- =====================================================================
-- TABELA 12: privacy_requests (solicitações LGPD dos titulares)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.privacy_requests (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id       UUID        NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    requester_name      TEXT        NOT NULL,
    requester_contact   TEXT        NOT NULL,
    request_type        TEXT        NOT NULL
                            CHECK (request_type IN ('access', 'correction', 'anonymization', 'deletion', 'other')),
    status              TEXT        NOT NULL DEFAULT 'open'
                            CHECK (status IN ('open', 'in_progress', 'resolved', 'rejected')),
    notes               TEXT,
    handled_by          UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_privacy_requests_lookup
    ON public.privacy_requests(restaurant_id, status, created_at DESC);

-- =====================================================================
-- ROW LEVEL SECURITY (RLS) — Habilitada e restritiva em TODAS as tabelas
-- =====================================================================
ALTER TABLE public.restaurants         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tables              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operating_hours     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.capacity_rules      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rule_exceptions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservation_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_requests    ENABLE ROW LEVEL SECURITY;

-- restaurants: apenas admin autenticado lê/edita seu próprio restaurante.
-- (Portal público usará RPC SECURITY DEFINER com apenas campos públicos.)
CREATE POLICY "restaurants_admin_select" ON public.restaurants
    FOR SELECT TO authenticated
    USING (public.is_restaurant_admin(id));

CREATE POLICY "restaurants_owner_update" ON public.restaurants
    FOR UPDATE TO authenticated
    USING (public.has_admin_role(id, ARRAY['owner', 'manager']))
    WITH CHECK (public.has_admin_role(id, ARRAY['owner', 'manager']));

-- admin_users: usuário vê seu próprio vínculo; owner gerencia equipe do restaurante.
CREATE POLICY "admin_users_self_select" ON public.admin_users
    FOR SELECT TO authenticated
    USING (id = auth.uid() OR public.has_admin_role(restaurant_id, ARRAY['owner']));

CREATE POLICY "admin_users_owner_manage" ON public.admin_users
    FOR ALL TO authenticated
    USING (public.has_admin_role(restaurant_id, ARRAY['owner']))
    WITH CHECK (public.has_admin_role(restaurant_id, ARRAY['owner']));

-- locations: admin gerencia tudo do seu restaurante; público vê via RPC.
CREATE POLICY "locations_admin_all" ON public.locations
    FOR ALL TO authenticated
    USING (public.is_restaurant_admin(restaurant_id))
    WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- tables
CREATE POLICY "tables_admin_all" ON public.tables
    FOR ALL TO authenticated
    USING (public.is_restaurant_admin(restaurant_id))
    WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- operating_hours
CREATE POLICY "operating_hours_admin_all" ON public.operating_hours
    FOR ALL TO authenticated
    USING (public.is_restaurant_admin(restaurant_id))
    WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- capacity_rules
CREATE POLICY "capacity_rules_admin_all" ON public.capacity_rules
    FOR ALL TO authenticated
    USING (public.is_restaurant_admin(restaurant_id))
    WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- rule_exceptions
CREATE POLICY "rule_exceptions_admin_all" ON public.rule_exceptions
    FOR ALL TO authenticated
    USING (public.is_restaurant_admin(restaurant_id))
    WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- blocks
CREATE POLICY "blocks_admin_all" ON public.blocks
    FOR ALL TO authenticated
    USING (public.is_restaurant_admin(restaurant_id))
    WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- reservations: ESTRITAMENTE RESTRITO a admins autenticados do restaurante.
CREATE POLICY "reservations_admin_all" ON public.reservations
    FOR ALL TO authenticated
    USING (public.is_restaurant_admin(restaurant_id))
    WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- reservation_history
CREATE POLICY "reservation_history_admin_select" ON public.reservation_history
    FOR SELECT TO authenticated
    USING (public.is_restaurant_admin(restaurant_id));

CREATE POLICY "reservation_history_admin_insert" ON public.reservation_history
    FOR INSERT TO authenticated
    WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- audit_logs: apenas leitura e inserção pelos admins (logs imutáveis).
CREATE POLICY "audit_logs_admin_select" ON public.audit_logs
    FOR SELECT TO authenticated
    USING (public.is_restaurant_admin(restaurant_id));

CREATE POLICY "audit_logs_admin_insert" ON public.audit_logs
    FOR INSERT TO authenticated
    WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- privacy_requests
CREATE POLICY "privacy_requests_admin_all" ON public.privacy_requests
    FOR ALL TO authenticated
    USING (public.is_restaurant_admin(restaurant_id))
    WITH CHECK (public.is_restaurant_admin(restaurant_id));

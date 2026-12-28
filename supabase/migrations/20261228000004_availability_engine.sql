-- =====================================================================
-- Migration 0004: Motor Transacional de Disponibilidade e Concorrência
-- - Expiração automática de reservas pendentes
-- - Sweep-line exato para capacidade simultânea (geral e por localização)
-- - Regras flexíveis ativáveis individualmente + exceções por data
-- - Bloqueios (dia, horário, intervalo, localização)
-- - Lock transacional (pg_advisory_xact_lock) contra race conditions
-- - Idempotência contra envios duplicados
-- - Zero exposição pública de PII
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Expirar reservas pendentes vencidas
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.expire_pending_reservations(
    p_restaurant_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER := 0;
BEGIN
    WITH expired AS (
        UPDATE public.reservations
        SET status = 'expired'
        WHERE status = 'pending'
          AND expires_at IS NOT NULL
          AND expires_at <= now()
          AND (p_restaurant_id IS NULL OR restaurant_id = p_restaurant_id)
        RETURNING id, restaurant_id
    ),
    hist AS (
        INSERT INTO public.reservation_history (
            reservation_id, restaurant_id, previous_status, new_status, change_summary
        )
        SELECT id, restaurant_id, 'pending', 'expired',
               'Expirada automaticamente após o prazo de confirmação.'
        FROM expired
    )
    SELECT COUNT(*) INTO v_count FROM expired;

    RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_pending_reservations(UUID) FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 2. Gerar protocolo único legível (ex.: RSV-20261228-4F9A2B)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_reservation_protocol(
    p_date DATE
)
RETURNS TEXT
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT 'RSV-' || to_char(p_date, 'YYYYMMDD') || '-' ||
           upper(substring(replace(gen_random_uuid()::text, '-', '') FROM 1 FOR 6));
$$;

REVOKE ALL ON FUNCTION public.generate_reservation_protocol(DATE) FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 3. Cálculo exato (sweep-line) do pico simultâneo de pessoas em [start, end)
--    Considera reservas ativas (pending válida, confirmed, completed).
--    Se p_location_id IS NOT NULL, filtra apenas aquela localização.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_peak_concurrent_guests(
    p_restaurant_id           UUID,
    p_start_at                TIMESTAMPTZ,
    p_end_at                  TIMESTAMPTZ,
    p_location_id             UUID DEFAULT NULL,
    p_exclude_reservation_id  UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    WITH overlapping AS (
        SELECT
            GREATEST(r.start_at, p_start_at) AS ev_start,
            LEAST(r.end_at, p_end_at)        AS ev_end,
            r.party_size
        FROM public.reservations r
        WHERE r.restaurant_id = p_restaurant_id
          AND r.status IN ('pending', 'confirmed', 'completed')
          AND NOT (r.status = 'pending' AND r.expires_at IS NOT NULL AND r.expires_at <= now())
          AND r.start_at < p_end_at
          AND r.end_at > p_start_at
          AND (p_location_id IS NULL OR r.location_id = p_location_id)
          AND (p_exclude_reservation_id IS NULL OR r.id <> p_exclude_reservation_id)
    ),
    events AS (
        -- +party_size no início, -party_size no fim.
        -- Na ordenação, -1 vem antes de +1 no mesmo timestamp,
        -- garantindo que 12:00-14:00 e 14:00-16:00 não se somam!
        SELECT ev_start AS ts, 1 AS kind, party_size AS delta FROM overlapping
        UNION ALL
        SELECT ev_end   AS ts, -1 AS kind, -party_size AS delta FROM overlapping
    ),
    running AS (
        SELECT
            SUM(delta) OVER (ORDER BY ts ASC, kind ASC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS total
        FROM events
    )
    SELECT COALESCE(MAX(total), 0)::INTEGER FROM running;
$$;

REVOKE ALL ON FUNCTION public.get_peak_concurrent_guests(UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID) FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 4. Verificar disponibilidade de um único slot (função central interna)
--    Retorna: is_available, reason_code, reason_message,
--             remaining_guests, available_table_id
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_slot_availability(
    p_restaurant_id           UUID,
    p_date                    DATE,
    p_time                    TIME,
    p_party_size              INTEGER,
    p_location_id             UUID,
    p_duration_min            INTEGER DEFAULT NULL,
    p_exclude_reservation_id  UUID DEFAULT NULL,
    p_bypass_advance          BOOLEAN DEFAULT false,
    p_preferred_table_id      UUID DEFAULT NULL
)
RETURNS TABLE (
    is_available        BOOLEAN,
    reason_code         TEXT,
    reason_message      TEXT,
    remaining_guests    INTEGER,
    available_table_id  UUID
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rest                  public.restaurants%ROWTYPE;
    v_rules                 public.capacity_rules%ROWTYPE;
    v_exc_global            public.rule_exceptions%ROWTYPE;
    v_exc_loc               public.rule_exceptions%ROWTYPE;
    v_loc                   public.locations%ROWTYPE;
    v_duration              INTEGER;
    v_start_at              TIMESTAMPTZ;
    v_end_at                TIMESTAMPTZ;
    v_end_time              TIME;
    v_dow                   INTEGER;
    v_now_local             TIMESTAMP;
    v_today_local           DATE;
    v_res_per_day_limit     INTEGER;
    v_guests_per_day_limit  INTEGER;
    v_guests_per_res_limit  INTEGER;
    v_res_per_slot_limit    INTEGER;
    v_concurrent_limit      INTEGER;
    v_location_cap_limit    INTEGER;
    v_count_day             INTEGER;
    v_sum_guests_day        INTEGER;
    v_count_slot            INTEGER;
    v_peak_global           INTEGER;
    v_peak_location         INTEGER;
    v_min_remaining         INTEGER := NULL;
    v_table_id              UUID := NULL;
    v_use_tables            BOOLEAN := false;
    v_has_shift             BOOLEAN := false;
    v_is_blocked            BOOLEAN := false;
BEGIN
    SELECT * INTO v_rest FROM public.restaurants WHERE id = p_restaurant_id AND is_active = true;
    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'RESTAURANT_INACTIVE', 'Restaurante não encontrado ou inativo.', 0, NULL::UUID;
        RETURN;
    END IF;

    IF p_party_size IS NULL OR p_party_size < 1 THEN
        RETURN QUERY SELECT false, 'INVALID_PARTY_SIZE', 'Informe pelo menos 1 pessoa.', 0, NULL::UUID;
        RETURN;
    END IF;

    SELECT * INTO v_loc
    FROM public.locations
    WHERE id = p_location_id AND restaurant_id = p_restaurant_id AND status = 'active';
    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'LOCATION_UNAVAILABLE', 'Localização indisponível ou desativada.', 0, NULL::UUID;
        RETURN;
    END IF;

    v_duration := COALESCE(p_duration_min, v_rest.default_duration_min);
    v_start_at := ((p_date::TEXT || ' ' || p_time::TEXT)::TIMESTAMP AT TIME ZONE v_rest.timezone);
    v_end_at   := v_start_at + make_interval(mins => v_duration);
    v_end_time := (v_end_at AT TIME ZONE v_rest.timezone)::TIME;

    -- Não permite cruzar a meia-noite fora da janela do dia configurado
    IF (v_end_at AT TIME ZONE v_rest.timezone)::DATE <> p_date AND v_end_time > '00:00:00'::TIME THEN
        RETURN QUERY SELECT false, 'OUTSIDE_HOURS', 'A reserva ultrapassa o horário de funcionamento.', 0, NULL::UUID;
        RETURN;
    END IF;

    -- 1. Antecedência mínima e máxima (no fuso do restaurante)
    IF NOT p_bypass_advance THEN
        v_now_local   := now() AT TIME ZONE v_rest.timezone;
        v_today_local := v_now_local::DATE;

        IF p_date < v_today_local THEN
            RETURN QUERY SELECT false, 'PAST_DATE', 'Não é possível reservar em datas passadas.', 0, NULL::UUID;
            RETURN;
        END IF;

        IF p_date > (v_today_local + v_rest.max_advance_days) THEN
            RETURN QUERY SELECT false, 'MAX_ADVANCE', 'Data fora do limite máximo de antecedência.', 0, NULL::UUID;
            RETURN;
        END IF;

        IF v_start_at < (now() + make_interval(mins => v_rest.min_advance_min)) THEN
            RETURN QUERY SELECT false, 'MIN_ADVANCE', 'Horário abaixo da antecedência mínima exigida.', 0, NULL::UUID;
            RETURN;
        END IF;
    END IF;

    -- 2. Horário de funcionamento (suporta múltiplos turnos por dia)
    v_dow := EXTRACT(DOW FROM p_date)::INTEGER;
    SELECT EXISTS (
        SELECT 1
        FROM public.operating_hours oh
        WHERE oh.restaurant_id = p_restaurant_id
          AND oh.day_of_week = v_dow
          AND oh.active = true
          AND p_time >= oh.open_time
          AND (
              (v_end_at AT TIME ZONE v_rest.timezone)::DATE = p_date AND v_end_time <= oh.close_time
              OR ((v_end_at AT TIME ZONE v_rest.timezone)::DATE = p_date + 1 AND v_end_time = '00:00:00'::TIME AND oh.close_time = '23:59:59'::TIME)
          )
    ) INTO v_has_shift;

    IF NOT v_has_shift THEN
        RETURN QUERY SELECT false, 'OUTSIDE_HOURS', 'Horário fora do funcionamento do restaurante.', 0, NULL::UUID;
        RETURN;
    END IF;

    -- 3. Bloqueios ativos (dia inteiro, intervalo de datas, horário ou localização)
    SELECT EXISTS (
        SELECT 1
        FROM public.blocks b
        WHERE b.restaurant_id = p_restaurant_id
          AND b.active = true
          AND p_date BETWEEN b.start_date AND b.end_date
          AND (b.location_id IS NULL OR b.location_id = p_location_id)
          AND (
              b.start_time IS NULL
              OR (
                  p_time < b.end_time
                  AND (CASE WHEN (v_end_at AT TIME ZONE v_rest.timezone)::DATE > p_date THEN '23:59:59'::TIME ELSE v_end_time END) > b.start_time
              )
          )
    ) INTO v_is_blocked;

    IF v_is_blocked THEN
        RETURN QUERY SELECT false, 'BLOCKED', 'Período ou localização bloqueada pelo restaurante.', 0, NULL::UUID;
        RETURN;
    END IF;

    -- 4. Carrega regras base + exceções (localização sobrepõe global, que sobrepõe base)
    SELECT * INTO v_rules FROM public.capacity_rules WHERE restaurant_id = p_restaurant_id;

    SELECT * INTO v_exc_global
    FROM public.rule_exceptions
    WHERE restaurant_id = p_restaurant_id
      AND exception_date = p_date
      AND location_id IS NULL
      AND active = true
    LIMIT 1;

    SELECT * INTO v_exc_loc
    FROM public.rule_exceptions
    WHERE restaurant_id = p_restaurant_id
      AND exception_date = p_date
      AND location_id = p_location_id
      AND active = true
    LIMIT 1;

    v_res_per_day_limit    := COALESCE(v_exc_loc.max_reservations_per_day,   v_exc_global.max_reservations_per_day,   v_rules.max_reservations_per_day);
    v_guests_per_day_limit := COALESCE(v_exc_loc.max_guests_per_day,         v_exc_global.max_guests_per_day,         v_rules.max_guests_per_day);
    v_guests_per_res_limit := COALESCE(v_exc_loc.max_guests_per_reservation, v_exc_global.max_guests_per_reservation, v_rules.max_guests_per_reservation);
    v_res_per_slot_limit   := COALESCE(v_exc_loc.max_reservations_per_slot,  v_exc_global.max_reservations_per_slot,  v_rules.max_reservations_per_slot);
    v_concurrent_limit     := COALESCE(v_exc_loc.max_concurrent_guests,      v_exc_global.max_concurrent_guests,      v_rules.max_concurrent_guests);
    v_location_cap_limit   := COALESCE(v_exc_loc.location_max_capacity,      v_loc.max_capacity);

    -- Regra: Máximo de pessoas por reserva
    IF COALESCE(v_rules.enable_max_guests_per_res, false) AND v_guests_per_res_limit IS NOT NULL THEN
        IF p_party_size > v_guests_per_res_limit THEN
            RETURN QUERY SELECT false, 'MAX_GUESTS_PER_RESERVATION',
                format('Cada reserva permite no máximo %s pessoa(s).', v_guests_per_res_limit), 0, NULL::UUID;
            RETURN;
        END IF;
    END IF;

    -- Regra: Máximo de reservas por dia
    IF COALESCE(v_rules.enable_max_reservations_per_day, false) AND v_res_per_day_limit IS NOT NULL THEN
        SELECT COUNT(*)::INTEGER INTO v_count_day
        FROM public.reservations r
        WHERE r.restaurant_id = p_restaurant_id
          AND r.reservation_date = p_date
          AND r.status IN ('pending', 'confirmed', 'completed')
          AND NOT (r.status = 'pending' AND r.expires_at IS NOT NULL AND r.expires_at <= now())
          AND (p_exclude_reservation_id IS NULL OR r.id <> p_exclude_reservation_id);

        IF v_count_day >= v_res_per_day_limit THEN
            RETURN QUERY SELECT false, 'MAX_RESERVATIONS_PER_DAY',
                'Limite máximo de reservas do dia atingido.', 0, NULL::UUID;
            RETURN;
        END IF;
    END IF;

    -- Regra: Máximo de pessoas por dia
    IF COALESCE(v_rules.enable_max_guests_per_day, false) AND v_guests_per_day_limit IS NOT NULL THEN
        SELECT COALESCE(SUM(r.party_size), 0)::INTEGER INTO v_sum_guests_day
        FROM public.reservations r
        WHERE r.restaurant_id = p_restaurant_id
          AND r.reservation_date = p_date
          AND r.status IN ('pending', 'confirmed', 'completed')
          AND NOT (r.status = 'pending' AND r.expires_at IS NOT NULL AND r.expires_at <= now())
          AND (p_exclude_reservation_id IS NULL OR r.id <> p_exclude_reservation_id);

        IF (v_sum_guests_day + p_party_size) > v_guests_per_day_limit THEN
            RETURN QUERY SELECT false, 'MAX_GUESTS_PER_DAY',
                format('Restam apenas %s vaga(s) de pessoas para esta data.', GREATEST(v_guests_per_day_limit - v_sum_guests_day, 0)),
                GREATEST(v_guests_per_day_limit - v_sum_guests_day, 0), NULL::UUID;
            RETURN;
        END IF;

        v_min_remaining := GREATEST(v_guests_per_day_limit - v_sum_guests_day, 0);
    END IF;

    -- Regra: Máximo de reservas por horário (slot de início)
    IF COALESCE(v_rules.enable_max_reservations_per_slot, false) AND v_res_per_slot_limit IS NOT NULL THEN
        SELECT COUNT(*)::INTEGER INTO v_count_slot
        FROM public.reservations r
        WHERE r.restaurant_id = p_restaurant_id
          AND r.start_at = v_start_at
          AND r.status IN ('pending', 'confirmed', 'completed')
          AND NOT (r.status = 'pending' AND r.expires_at IS NOT NULL AND r.expires_at <= now())
          AND (p_exclude_reservation_id IS NULL OR r.id <> p_exclude_reservation_id);

        IF v_count_slot >= v_res_per_slot_limit THEN
            RETURN QUERY SELECT false, 'MAX_RESERVATIONS_PER_SLOT',
                'Limite máximo de reservas para este horário atingido.', 0, NULL::UUID;
            RETURN;
        END IF;
    END IF;

    -- Regra: Capacidade simultânea global (sweep-line exato)
    IF COALESCE(v_rules.enable_max_concurrent_guests, false) AND v_concurrent_limit IS NOT NULL THEN
        v_peak_global := public.get_peak_concurrent_guests(
            p_restaurant_id, v_start_at, v_end_at, NULL, p_exclude_reservation_id
        );
        IF (v_peak_global + p_party_size) > v_concurrent_limit THEN
            RETURN QUERY SELECT false, 'MAX_CONCURRENT_GUESTS',
                format('Capacidade simultânea insuficiente neste intervalo (restam %s lugar(es)).',
                       GREATEST(v_concurrent_limit - v_peak_global, 0)),
                GREATEST(v_concurrent_limit - v_peak_global, 0), NULL::UUID;
            RETURN;
        END IF;

        IF v_min_remaining IS NULL OR (v_concurrent_limit - v_peak_global) < v_min_remaining THEN
            v_min_remaining := GREATEST(v_concurrent_limit - v_peak_global, 0);
        END IF;
    END IF;

    -- Regra: Capacidade por localização (Modo A)
    IF COALESCE(v_rules.enable_location_capacity, true) AND v_location_cap_limit IS NOT NULL THEN
        v_peak_location := public.get_peak_concurrent_guests(
            p_restaurant_id, v_start_at, v_end_at, p_location_id, p_exclude_reservation_id
        );
        IF (v_peak_location + p_party_size) > v_location_cap_limit THEN
            RETURN QUERY SELECT false, 'LOCATION_CAPACITY',
                format('A localização "%s" não possui lugares suficientes neste horário (restam %s).',
                       v_loc.name, GREATEST(v_location_cap_limit - v_peak_location, 0)),
                GREATEST(v_location_cap_limit - v_peak_location, 0), NULL::UUID;
            RETURN;
        END IF;

        IF v_min_remaining IS NULL OR (v_location_cap_limit - v_peak_location) < v_min_remaining THEN
            v_min_remaining := GREATEST(v_location_cap_limit - v_peak_location, 0);
        END IF;
    END IF;

    -- Regra: Mesas individuais (Modo B)
    v_use_tables := (v_rest.capacity_mode = 'table') OR COALESCE(v_rules.enable_table_capacity, false);
    IF v_use_tables THEN
        SELECT t.id INTO v_table_id
        FROM public.tables t
        WHERE t.restaurant_id = p_restaurant_id
          AND t.location_id = p_location_id
          AND t.status = 'active'
          AND t.min_seats <= p_party_size
          AND t.seats >= p_party_size
          AND (p_preferred_table_id IS NULL OR t.id = p_preferred_table_id)
          AND NOT EXISTS (
              SELECT 1
              FROM public.reservations r
              WHERE r.table_id = t.id
                AND r.status IN ('pending', 'confirmed', 'completed')
                AND NOT (r.status = 'pending' AND r.expires_at IS NOT NULL AND r.expires_at <= now())
                AND r.start_at < v_end_at
                AND r.end_at > v_start_at
                AND (p_exclude_reservation_id IS NULL OR r.id <> p_exclude_reservation_id)
          )
        ORDER BY t.seats ASC, t.code ASC
        LIMIT 1;

        IF v_table_id IS NULL THEN
            RETURN QUERY SELECT false, 'NO_AVAILABLE_TABLE',
                'Não há mesa individual compatível disponível neste horário.', 0, NULL::UUID;
            RETURN;
        END IF;
    END IF;

    RETURN QUERY SELECT true, 'OK', 'Disponível', COALESCE(v_min_remaining, p_party_size), v_table_id;
END;
$$;

REVOKE ALL ON FUNCTION public.check_slot_availability(UUID, DATE, TIME, INTEGER, UUID, INTEGER, UUID, BOOLEAN, UUID) FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 5. RPC pública: listar localizações ativas (sem dados sensíveis)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_locations(
    p_restaurant_id UUID
)
RETURNS TABLE (
    id            UUID,
    name          TEXT,
    description   TEXT,
    max_capacity  INTEGER,
    sort_order    INTEGER
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT l.id, l.name, l.description, l.max_capacity, l.sort_order
    FROM public.locations l
    JOIN public.restaurants r ON r.id = l.restaurant_id AND r.is_active = true
    WHERE l.restaurant_id = p_restaurant_id
      AND l.status = 'active'
    ORDER BY l.sort_order ASC, l.name ASC;
$$;

REVOKE ALL ON FUNCTION public.get_public_locations(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_locations(UUID) TO anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. RPC pública: slots disponíveis de uma data (com filtro opcional de localização)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_available_slots(
    p_restaurant_id  UUID,
    p_date           DATE,
    p_party_size     INTEGER,
    p_location_id    UUID DEFAULT NULL
)
RETURNS TABLE (
    slot_time          TEXT,
    location_id        UUID,
    location_name      TEXT,
    available          BOOLEAN,
    reason_code        TEXT,
    reason_message     TEXT,
    remaining_guests   INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rest       public.restaurants%ROWTYPE;
    v_dow        INTEGER;
    v_shift      RECORD;
    v_loc        RECORD;
    v_step       INTEGER;
    v_curr_min   INTEGER;
    v_close_min  INTEGER;
    v_time       TIME;
    v_check      RECORD;
BEGIN
    -- Libera capacidade de pendentes vencidas antes de calcular
    PERFORM public.expire_pending_reservations(p_restaurant_id);

    SELECT * INTO v_rest FROM public.restaurants WHERE id = p_restaurant_id AND is_active = true;
    IF NOT FOUND THEN RETURN; END IF;

    v_dow := EXTRACT(DOW FROM p_date)::INTEGER;

    FOR v_shift IN
        SELECT oh.open_time, oh.close_time, oh.slot_step_min
        FROM public.operating_hours oh
        WHERE oh.restaurant_id = p_restaurant_id
          AND oh.day_of_week = v_dow
          AND oh.active = true
        ORDER BY oh.open_time ASC
    LOOP
        v_step := COALESCE(v_shift.slot_step_min, v_rest.slot_interval_min);
        v_curr_min := EXTRACT(HOUR FROM v_shift.open_time)::INTEGER * 60 + EXTRACT(MINUTE FROM v_shift.open_time)::INTEGER;
        v_close_min := EXTRACT(HOUR FROM v_shift.close_time)::INTEGER * 60 + EXTRACT(MINUTE FROM v_shift.close_time)::INTEGER;

        WHILE (v_curr_min + v_rest.default_duration_min) <= v_close_min LOOP
            v_time := make_time(v_curr_min / 60, v_curr_min % 60, 0);

            FOR v_loc IN
                SELECT l.id, l.name
                FROM public.locations l
                WHERE l.restaurant_id = p_restaurant_id
                  AND l.status = 'active'
                  AND (p_location_id IS NULL OR l.id = p_location_id)
                ORDER BY l.sort_order ASC, l.name ASC
            LOOP
                SELECT * INTO v_check
                FROM public.check_slot_availability(
                    p_restaurant_id,
                    p_date,
                    v_time,
                    p_party_size,
                    v_loc.id,
                    v_rest.default_duration_min,
                    NULL,
                    false,
                    NULL
                );

                slot_time        := to_char(v_time, 'HH24:MI');
                location_id      := v_loc.id;
                location_name    := v_loc.name;
                available        := v_check.is_available;
                reason_code      := v_check.reason_code;
                reason_message   := v_check.reason_message;
                remaining_guests := v_check.remaining_guests;
                RETURN NEXT;
            END LOOP;

            v_curr_min := v_curr_min + v_step;
        END LOOP;
    END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.get_available_slots(UUID, DATE, INTEGER, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_available_slots(UUID, DATE, INTEGER, UUID) TO anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. RPC pública: disponibilidade agregada do mês (sem PII)
--    Retorna 1 linha por dia: available | low | full | closed
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_month_availability(
    p_restaurant_id  UUID,
    p_year           INTEGER,
    p_month          INTEGER,
    p_party_size     INTEGER DEFAULT 2,
    p_location_id    UUID DEFAULT NULL
)
RETURNS TABLE (
    day_date           DATE,
    status             TEXT,
    available_slots    INTEGER,
    total_slots        INTEGER,
    availability_pct   INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rest         public.restaurants%ROWTYPE;
    v_first_date   DATE;
    v_last_date    DATE;
    v_d            DATE;
    v_today_local  DATE;
    v_dow          INTEGER;
    v_has_hours    BOOLEAN;
    v_day_blocked  BOOLEAN;
    v_total        INTEGER;
    v_avail        INTEGER;
    v_pct          INTEGER;
    v_distinct_ok  INTEGER;
    v_distinct_all INTEGER;
BEGIN
    PERFORM public.expire_pending_reservations(p_restaurant_id);

    SELECT * INTO v_rest FROM public.restaurants WHERE id = p_restaurant_id AND is_active = true;
    IF NOT FOUND THEN RETURN; END IF;

    v_first_date  := make_date(p_year, p_month, 1);
    v_last_date   := (v_first_date + INTERVAL '1 month - 1 day')::DATE;
    v_today_local := (now() AT TIME ZONE v_rest.timezone)::DATE;

    v_d := v_first_date;
    WHILE v_d <= v_last_date LOOP
        v_dow := EXTRACT(DOW FROM v_d)::INTEGER;

        -- Datas passadas ou além do limite de antecedência
        IF v_d < v_today_local OR v_d > (v_today_local + v_rest.max_advance_days) THEN
            day_date := v_d; status := 'closed'; available_slots := 0; total_slots := 0; availability_pct := 0;
            RETURN NEXT;
            v_d := v_d + 1;
            CONTINUE;
        END IF;

        -- Dia sem turno ativo
        SELECT EXISTS (
            SELECT 1 FROM public.operating_hours oh
            WHERE oh.restaurant_id = p_restaurant_id AND oh.day_of_week = v_dow AND oh.active = true
        ) INTO v_has_hours;

        IF NOT v_has_hours THEN
            day_date := v_d; status := 'closed'; available_slots := 0; total_slots := 0; availability_pct := 0;
            RETURN NEXT;
            v_d := v_d + 1;
            CONTINUE;
        END IF;

        -- Dia inteiro bloqueado (global ou para a localização selecionada)
        SELECT EXISTS (
            SELECT 1 FROM public.blocks b
            WHERE b.restaurant_id = p_restaurant_id
              AND b.active = true
              AND v_d BETWEEN b.start_date AND b.end_date
              AND b.start_time IS NULL
              AND (
                  b.location_id IS NULL
                  OR (p_location_id IS NOT NULL AND b.location_id = p_location_id)
              )
        ) INTO v_day_blocked;

        IF v_day_blocked THEN
            day_date := v_d; status := 'closed'; available_slots := 0; total_slots := 0; availability_pct := 0;
            RETURN NEXT;
            v_d := v_d + 1;
            CONTINUE;
        END IF;

        -- Agrega horários distintos (se existir pelo menos 1 localização livre no horário, conta como disponível)
        SELECT
            COUNT(DISTINCT s.slot_time)::INTEGER,
            COUNT(DISTINCT CASE WHEN s.available THEN s.slot_time END)::INTEGER
        INTO v_distinct_all, v_distinct_ok
        FROM public.get_available_slots(p_restaurant_id, v_d, p_party_size, p_location_id) s;

        v_total := COALESCE(v_distinct_all, 0);
        v_avail := COALESCE(v_distinct_ok, 0);

        IF v_total = 0 THEN
            day_date := v_d; status := 'closed'; available_slots := 0; total_slots := 0; availability_pct := 0;
        ELSIF v_avail = 0 THEN
            day_date := v_d; status := 'full'; available_slots := 0; total_slots := v_total; availability_pct := 0;
        ELSE
            v_pct := ROUND((v_avail::NUMERIC / v_total::NUMERIC) * 100)::INTEGER;
            IF v_pct <= v_rest.low_availability_threshold THEN
                day_date := v_d; status := 'low';
            ELSE
                day_date := v_d; status := 'available';
            END IF;
            available_slots := v_avail;
            total_slots := v_total;
            availability_pct := v_pct;
        END IF;

        RETURN NEXT;
        v_d := v_d + 1;
    END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.get_month_availability(UUID, INTEGER, INTEGER, INTEGER, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_month_availability(UUID, INTEGER, INTEGER, INTEGER, UUID) TO anon, authenticated;

-- ---------------------------------------------------------------------
-- 8. RPC pública: criar reserva com lock transacional e idempotência
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_public_reservation(
    p_restaurant_id    UUID,
    p_date             DATE,
    p_time             TEXT,
    p_party_size       INTEGER,
    p_location_id      UUID,
    p_customer_name    TEXT,
    p_customer_phone   TEXT,
    p_customer_email   TEXT DEFAULT NULL,
    p_notes            TEXT DEFAULT NULL,
    p_idempotency_key  TEXT DEFAULT NULL,
    p_lgpd_consent     BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rest         public.restaurants%ROWTYPE;
    v_loc          public.locations%ROWTYPE;
    v_time         TIME;
    v_start_at     TIMESTAMPTZ;
    v_end_at       TIMESTAMPTZ;
    v_status       TEXT;
    v_expires_at   TIMESTAMPTZ := NULL;
    v_protocol     TEXT;
    v_check        RECORD;
    v_existing     public.reservations%ROWTYPE;
    v_new_id       UUID;
BEGIN
    IF NOT COALESCE(p_lgpd_consent, false) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'LGPD_REQUIRED',
            'message', 'É necessário aceitar a Política de Privacidade para concluir a reserva.');
    END IF;

    IF length(trim(COALESCE(p_customer_name, ''))) < 2 THEN
        RETURN jsonb_build_object('ok', false, 'code', 'INVALID_NAME', 'message', 'Informe seu nome completo.');
    END IF;

    IF length(regexp_replace(COALESCE(p_customer_phone, ''), '\D', '', 'g')) < 10 THEN
        RETURN jsonb_build_object('ok', false, 'code', 'INVALID_PHONE', 'message', 'Informe um telefone/WhatsApp válido.');
    END IF;

    -- Serializa todas as operações desta data para evitar excesso de capacidade em concorrência
    PERFORM pg_advisory_xact_lock(hashtext(p_restaurant_id::TEXT || ':' || p_date::TEXT));

    -- Libera reservas pendentes vencidas dentro do lock
    PERFORM public.expire_pending_reservations(p_restaurant_id);

    -- Idempotência: se a mesma chave já foi usada, devolve o resumo existente
    IF p_idempotency_key IS NOT NULL AND trim(p_idempotency_key) <> '' THEN
        SELECT * INTO v_existing
        FROM public.reservations
        WHERE restaurant_id = p_restaurant_id AND idempotency_key = p_idempotency_key
        LIMIT 1;

        IF FOUND THEN
            SELECT * INTO v_loc FROM public.locations WHERE id = v_existing.location_id;
            RETURN jsonb_build_object(
                'ok', true,
                'duplicate', true,
                'protocol', v_existing.protocol,
                'date', v_existing.reservation_date,
                'time', p_time,
                'party_size', v_existing.party_size,
                'location_name', v_loc.name,
                'status', v_existing.status,
                'expires_at', v_existing.expires_at
            );
        END IF;
    END IF;

    SELECT * INTO v_rest FROM public.restaurants WHERE id = p_restaurant_id AND is_active = true;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'RESTAURANT_INACTIVE', 'message', 'Restaurante indisponível.');
    END IF;

    v_time := p_time::TIME;

    SELECT * INTO v_check
    FROM public.check_slot_availability(
        p_restaurant_id, p_date, v_time, p_party_size, p_location_id,
        v_rest.default_duration_min, NULL, false, NULL
    );

    IF NOT v_check.is_available THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', v_check.reason_code,
            'message', v_check.reason_message
        );
    END IF;

    SELECT * INTO v_loc FROM public.locations WHERE id = p_location_id;
    v_start_at := ((p_date::TEXT || ' ' || v_time::TEXT)::TIMESTAMP AT TIME ZONE v_rest.timezone);
    v_end_at   := v_start_at + make_interval(mins => v_rest.default_duration_min);

    IF v_rest.approval_mode = 'auto' THEN
        v_status := 'confirmed';
    ELSE
        v_status := 'pending';
        v_expires_at := now() + make_interval(mins => v_rest.pending_expiration_minutes);
    END IF;

    v_protocol := public.generate_reservation_protocol(p_date);

    INSERT INTO public.reservations (
        restaurant_id, protocol, location_id, table_id,
        customer_name, customer_phone, customer_email, notes,
        party_size, reservation_date, start_at, end_at, duration_min,
        status, expires_at, source, idempotency_key, lgpd_consent_at
    ) VALUES (
        p_restaurant_id, v_protocol, p_location_id, v_check.available_table_id,
        trim(p_customer_name), trim(p_customer_phone), NULLIF(trim(COALESCE(p_customer_email, '')), ''),
        NULLIF(trim(COALESCE(p_notes, '')), ''),
        p_party_size, p_date, v_start_at, v_end_at, v_rest.default_duration_min,
        v_status, v_expires_at, 'public', NULLIF(trim(COALESCE(p_idempotency_key, '')), ''), now()
    )
    RETURNING id INTO v_new_id;

    INSERT INTO public.reservation_history (
        reservation_id, restaurant_id, previous_status, new_status, change_summary
    ) VALUES (
        v_new_id, p_restaurant_id, NULL, v_status,
        CASE WHEN v_status = 'confirmed'
             THEN 'Reserva confirmada automaticamente pelo portal público.'
             ELSE 'Solicitação criada pelo portal público (aguardando aprovação).'
        END
    );

    RETURN jsonb_build_object(
        'ok', true,
        'duplicate', false,
        'protocol', v_protocol,
        'date', p_date,
        'time', to_char(v_time, 'HH24:MI'),
        'party_size', p_party_size,
        'location_name', v_loc.name,
        'status', v_status,
        'expires_at', v_expires_at
    );

EXCEPTION
    WHEN exclusion_violation THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'TABLE_CONFLICT',
            'message', 'Esta mesa acabou de ser reservada por outra pessoa. Escolha outro horário ou ambiente.'
        );
    WHEN unique_violation THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'CONFLICT',
            'message', 'Não foi possível concluir sua reserva por duplicidade. Tente novamente.'
        );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN) TO anon, authenticated;

-- ---------------------------------------------------------------------
-- 9. RPCs administrativas (exigem auth + vínculo ativo em admin_users)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_reservation(
    p_restaurant_id   UUID,
    p_date            DATE,
    p_time            TEXT,
    p_party_size      INTEGER,
    p_location_id     UUID,
    p_customer_name   TEXT,
    p_customer_phone  TEXT,
    p_customer_email  TEXT DEFAULT NULL,
    p_notes           TEXT DEFAULT NULL,
    p_duration_min    INTEGER DEFAULT NULL,
    p_table_id        UUID DEFAULT NULL,
    p_status          TEXT DEFAULT 'confirmed'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rest       public.restaurants%ROWTYPE;
    v_time       TIME;
    v_duration   INTEGER;
    v_start_at   TIMESTAMPTZ;
    v_end_at     TIMESTAMPTZ;
    v_protocol   TEXT;
    v_check      RECORD;
    v_new_id     UUID;
    v_expires_at TIMESTAMPTZ := NULL;
BEGIN
    IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'UNAUTHORIZED', 'message', 'Acesso não autorizado.');
    END IF;

    IF p_status NOT IN ('pending', 'confirmed') THEN
        RETURN jsonb_build_object('ok', false, 'code', 'INVALID_STATUS', 'message', 'Status inicial inválido.');
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext(p_restaurant_id::TEXT || ':' || p_date::TEXT));
    PERFORM public.expire_pending_reservations(p_restaurant_id);

    SELECT * INTO v_rest FROM public.restaurants WHERE id = p_restaurant_id;
    v_time := p_time::TIME;
    v_duration := COALESCE(p_duration_min, v_rest.default_duration_min);

    SELECT * INTO v_check
    FROM public.check_slot_availability(
        p_restaurant_id, p_date, v_time, p_party_size, p_location_id,
        v_duration, NULL, true, p_table_id
    );

    IF NOT v_check.is_available THEN
        RETURN jsonb_build_object('ok', false, 'code', v_check.reason_code, 'message', v_check.reason_message);
    END IF;

    v_start_at := ((p_date::TEXT || ' ' || v_time::TEXT)::TIMESTAMP AT TIME ZONE v_rest.timezone);
    v_end_at   := v_start_at + make_interval(mins => v_duration);
    v_protocol := public.generate_reservation_protocol(p_date);
    IF p_status = 'pending' THEN
        v_expires_at := now() + make_interval(mins => v_rest.pending_expiration_minutes);
    END IF;

    INSERT INTO public.reservations (
        restaurant_id, protocol, location_id, table_id,
        customer_name, customer_phone, customer_email, notes,
        party_size, reservation_date, start_at, end_at, duration_min,
        status, expires_at, source, created_by
    ) VALUES (
        p_restaurant_id, v_protocol, p_location_id, COALESCE(p_table_id, v_check.available_table_id),
        trim(p_customer_name), trim(p_customer_phone), NULLIF(trim(COALESCE(p_customer_email, '')), ''),
        NULLIF(trim(COALESCE(p_notes, '')), ''),
        p_party_size, p_date, v_start_at, v_end_at, v_duration,
        p_status, v_expires_at, 'admin', auth.uid()
    )
    RETURNING id INTO v_new_id;

    INSERT INTO public.reservation_history (
        reservation_id, restaurant_id, previous_status, new_status, changed_by, change_summary
    ) VALUES (
        v_new_id, p_restaurant_id, NULL, p_status, auth.uid(),
        'Reserva criada manualmente pelo painel administrativo.'
    );

    INSERT INTO public.audit_logs (restaurant_id, user_id, action, entity_type, entity_id, metadata)
    VALUES (p_restaurant_id, auth.uid(), 'reservation.created_admin', 'reservations', v_new_id,
        jsonb_build_object('protocol', v_protocol, 'date', p_date, 'time', p_time, 'party_size', p_party_size));

    RETURN jsonb_build_object('ok', true, 'id', v_new_id, 'protocol', v_protocol, 'status', p_status);
EXCEPTION
    WHEN exclusion_violation THEN
        RETURN jsonb_build_object('ok', false, 'code', 'TABLE_CONFLICT',
            'message', 'Conflito de horário na mesa selecionada.');
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_create_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_approve_reservation(
    p_reservation_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_res   public.reservations%ROWTYPE;
    v_rest  public.restaurants%ROWTYPE;
    v_time  TIME;
    v_check RECORD;
BEGIN
    SELECT * INTO v_res FROM public.reservations WHERE id = p_reservation_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Reserva não encontrada.');
    END IF;

    IF NOT public.is_restaurant_admin(v_res.restaurant_id) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'UNAUTHORIZED', 'message', 'Acesso não autorizado.');
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext(v_res.restaurant_id::TEXT || ':' || v_res.reservation_date::TEXT));
    PERFORM public.expire_pending_reservations(v_res.restaurant_id);

    -- Releitura após expiração
    SELECT * INTO v_res FROM public.reservations WHERE id = p_reservation_id;
    IF v_res.status <> 'pending' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'INVALID_STATUS',
            'message', format('Não é possível aprovar uma reserva com status "%s".', v_res.status));
    END IF;

    SELECT * INTO v_rest FROM public.restaurants WHERE id = v_res.restaurant_id;
    v_time := (v_res.start_at AT TIME ZONE v_rest.timezone)::TIME;

    SELECT * INTO v_check
    FROM public.check_slot_availability(
        v_res.restaurant_id, v_res.reservation_date, v_time, v_res.party_size, v_res.location_id,
        v_res.duration_min, v_res.id, true, v_res.table_id
    );

    IF NOT v_check.is_available THEN
        RETURN jsonb_build_object('ok', false, 'code', v_check.reason_code,
            'message', 'Revalidação falhou: ' || v_check.reason_message);
    END IF;

    UPDATE public.reservations
    SET status = 'confirmed', expires_at = NULL, table_id = COALESCE(v_res.table_id, v_check.available_table_id)
    WHERE id = v_res.id;

    INSERT INTO public.reservation_history (
        reservation_id, restaurant_id, previous_status, new_status, changed_by, change_summary
    ) VALUES (
        v_res.id, v_res.restaurant_id, 'pending', 'confirmed', auth.uid(),
        'Reserva aprovada manualmente após revalidação de disponibilidade.'
    );

    INSERT INTO public.audit_logs (restaurant_id, user_id, action, entity_type, entity_id, metadata)
    VALUES (v_res.restaurant_id, auth.uid(), 'reservation.approved', 'reservations', v_res.id,
        jsonb_build_object('protocol', v_res.protocol));

    RETURN jsonb_build_object('ok', true, 'id', v_res.id, 'status', 'confirmed');
END;
$$;

REVOKE ALL ON FUNCTION public.admin_approve_reservation(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_approve_reservation(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_reservation(
    p_reservation_id  UUID,
    p_date            DATE,
    p_time            TEXT,
    p_party_size      INTEGER,
    p_location_id     UUID,
    p_customer_name   TEXT,
    p_customer_phone  TEXT,
    p_customer_email  TEXT DEFAULT NULL,
    p_notes           TEXT DEFAULT NULL,
    p_duration_min    INTEGER DEFAULT NULL,
    p_table_id        UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_res       public.reservations%ROWTYPE;
    v_rest      public.restaurants%ROWTYPE;
    v_time      TIME;
    v_duration  INTEGER;
    v_start_at          TIMESTAMPTZ;
    v_end_at            TIMESTAMPTZ;
    v_check             RECORD;
    v_assigned_table_id UUID := p_table_id;
BEGIN
    SELECT * INTO v_res FROM public.reservations WHERE id = p_reservation_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Reserva não encontrada.');
    END IF;

    IF NOT public.is_restaurant_admin(v_res.restaurant_id) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'UNAUTHORIZED', 'message', 'Acesso não autorizado.');
    END IF;

    -- Lock determinístico na(s) data(s) afetada(s) para evitar deadlock
    IF v_res.reservation_date <= p_date THEN
        PERFORM pg_advisory_xact_lock(hashtext(v_res.restaurant_id::TEXT || ':' || v_res.reservation_date::TEXT));
        IF v_res.reservation_date <> p_date THEN
            PERFORM pg_advisory_xact_lock(hashtext(v_res.restaurant_id::TEXT || ':' || p_date::TEXT));
        END IF;
    ELSE
        PERFORM pg_advisory_xact_lock(hashtext(v_res.restaurant_id::TEXT || ':' || p_date::TEXT));
        PERFORM pg_advisory_xact_lock(hashtext(v_res.restaurant_id::TEXT || ':' || v_res.reservation_date::TEXT));
    END IF;

    PERFORM public.expire_pending_reservations(v_res.restaurant_id);

    SELECT * INTO v_rest FROM public.restaurants WHERE id = v_res.restaurant_id;
    v_time := p_time::TIME;
    v_duration := COALESCE(p_duration_min, v_res.duration_min);

    -- Revalida somente se a reserva consome capacidade
    IF v_res.status IN ('pending', 'confirmed') THEN
        SELECT * INTO v_check
        FROM public.check_slot_availability(
            v_res.restaurant_id, p_date, v_time, p_party_size, p_location_id,
            v_duration, v_res.id, true, p_table_id
        );

        IF NOT v_check.is_available THEN
            RETURN jsonb_build_object('ok', false, 'code', v_check.reason_code, 'message', v_check.reason_message);
        END IF;

        v_assigned_table_id := COALESCE(p_table_id, v_check.available_table_id);
    END IF;

    v_start_at := ((p_date::TEXT || ' ' || v_time::TEXT)::TIMESTAMP AT TIME ZONE v_rest.timezone);
    v_end_at   := v_start_at + make_interval(mins => v_duration);

    UPDATE public.reservations
    SET reservation_date = p_date,
        start_at         = v_start_at,
        end_at           = v_end_at,
        duration_min     = v_duration,
        party_size       = p_party_size,
        location_id      = p_location_id,
        table_id         = v_assigned_table_id,
        customer_name    = trim(p_customer_name),
        customer_phone   = trim(p_customer_phone),
        customer_email   = NULLIF(trim(COALESCE(p_customer_email, '')), ''),
        notes            = NULLIF(trim(COALESCE(p_notes, '')), '')
    WHERE id = v_res.id;

    INSERT INTO public.reservation_history (
        reservation_id, restaurant_id, previous_status, new_status, changed_by, change_summary
    ) VALUES (
        v_res.id, v_res.restaurant_id, v_res.status, v_res.status, auth.uid(),
        format('Reserva editada (%s às %s, %s pessoas).', p_date, to_char(v_time, 'HH24:MI'), p_party_size)
    );

    INSERT INTO public.audit_logs (restaurant_id, user_id, action, entity_type, entity_id, metadata)
    VALUES (v_res.restaurant_id, auth.uid(), 'reservation.updated', 'reservations', v_res.id,
        jsonb_build_object('protocol', v_res.protocol, 'date', p_date, 'time', p_time, 'party_size', p_party_size));

    RETURN jsonb_build_object('ok', true, 'id', v_res.id);
EXCEPTION
    WHEN exclusion_violation THEN
        RETURN jsonb_build_object('ok', false, 'code', 'TABLE_CONFLICT',
            'message', 'Conflito de horário na mesa selecionada.');
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, UUID) TO authenticated;

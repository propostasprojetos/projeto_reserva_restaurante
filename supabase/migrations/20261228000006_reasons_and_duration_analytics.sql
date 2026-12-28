-- =====================================================================
-- Migration 0006: Motivos de Reserva (Ocasiões) + Chegada/Saída Real
--                 + Análise Inteligente de Duração Média
-- - Tabela reservation_reasons (gerenciada pelo admin, opcional p/ cliente)
-- - Colunas em reservations: reason_id, checked_in_at, checked_out_at,
--   actual_duration_min
-- - RPCs de check-in/check-out e analytics de permanência (média/mediana)
-- - Atualização retrocompatível das RPCs de disponibilidade e reserva
--   para usar suggested_duration_min do motivo quando preenchido
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tabela de Motivos de Reserva (ocasiões cadastradas pelo admin)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reservation_reasons (
    id                      UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id           UUID        NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    name                    TEXT        NOT NULL,
    description             TEXT,
    suggested_duration_min  INTEGER     CHECK (suggested_duration_min IS NULL OR suggested_duration_min BETWEEN 15 AND 720),
    status                  TEXT        NOT NULL DEFAULT 'active'
                                CHECK (status IN ('active', 'inactive', 'archived')),
    sort_order              INTEGER     NOT NULL DEFAULT 0,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reservation_reasons_lookup
    ON public.reservation_reasons(restaurant_id, status, sort_order);

DROP TRIGGER IF EXISTS trg_reservation_reasons_updated_at ON public.reservation_reasons;
CREATE TRIGGER trg_reservation_reasons_updated_at
    BEFORE UPDATE ON public.reservation_reasons
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.reservation_reasons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reservation_reasons_admin_all" ON public.reservation_reasons;
CREATE POLICY "reservation_reasons_admin_all" ON public.reservation_reasons
    FOR ALL TO authenticated
    USING (public.is_restaurant_admin(restaurant_id))
    WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- ---------------------------------------------------------------------
-- 2. Novas colunas em public.reservations (totalmente retrocompatíveis)
-- ---------------------------------------------------------------------
ALTER TABLE public.reservations
    ADD COLUMN IF NOT EXISTS reason_id           UUID REFERENCES public.reservation_reasons(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS checked_in_at       TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS checked_out_at      TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS actual_duration_min INTEGER CHECK (actual_duration_min IS NULL OR actual_duration_min BETWEEN 1 AND 1440);

CREATE INDEX IF NOT EXISTS idx_reservations_reason_duration
    ON public.reservations(restaurant_id, reason_id)
    WHERE actual_duration_min IS NOT NULL;

-- ---------------------------------------------------------------------
-- 3. RPC pública: listar motivos ativos (sem PII)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_reservation_reasons(
    p_restaurant_id UUID
)
RETURNS TABLE (
    id                      UUID,
    name                    TEXT,
    description             TEXT,
    suggested_duration_min  INTEGER,
    sort_order              INTEGER
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT rr.id, rr.name, rr.description, rr.suggested_duration_min, rr.sort_order
    FROM public.reservation_reasons rr
    JOIN public.restaurants r ON r.id = rr.restaurant_id AND r.is_active = true
    WHERE rr.restaurant_id = p_restaurant_id
      AND rr.status = 'active'
    ORDER BY rr.sort_order ASC, rr.name ASC;
$$;

REVOKE ALL ON FUNCTION public.get_public_reservation_reasons(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_reservation_reasons(UUID) TO anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. RPCs administrativas: registrar chegada (check-in) e saída (check-out)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_record_checkin(
    p_reservation_id UUID,
    p_checked_in_at  TIMESTAMPTZ DEFAULT now()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_res public.reservations%ROWTYPE;
    v_in  TIMESTAMPTZ;
BEGIN
    SELECT * INTO v_res FROM public.reservations WHERE id = p_reservation_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Reserva não encontrada.');
    END IF;
    IF NOT public.is_restaurant_admin(v_res.restaurant_id) THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Acesso não autorizado.');
    END IF;

    v_in := COALESCE(p_checked_in_at, now());

    UPDATE public.reservations
    SET checked_in_at = v_in,
        actual_duration_min = CASE
            WHEN checked_out_at IS NOT NULL AND checked_out_at > v_in
                THEN GREATEST(1, LEAST(1440, ROUND(EXTRACT(EPOCH FROM (checked_out_at - v_in)) / 60.0)::INTEGER))
            ELSE actual_duration_min
        END
    WHERE id = v_res.id;

    INSERT INTO public.reservation_history (
        reservation_id, restaurant_id, previous_status, new_status, changed_by, change_summary
    ) VALUES (
        v_res.id, v_res.restaurant_id, v_res.status, v_res.status, auth.uid(),
        format('Chegada registrada às %s.', to_char(v_in AT TIME ZONE (SELECT timezone FROM public.restaurants WHERE id = v_res.restaurant_id), 'HH24:MI'))
    );

    INSERT INTO public.audit_logs (restaurant_id, user_id, action, entity_type, entity_id, metadata)
    VALUES (v_res.restaurant_id, auth.uid(), 'reservation.checkin', 'reservations', v_res.id,
        jsonb_build_object('protocol', v_res.protocol, 'checked_in_at', v_in));

    RETURN jsonb_build_object('ok', true, 'checked_in_at', v_in);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_record_checkin(UUID, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_record_checkin(UUID, TIMESTAMPTZ) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_record_checkout(
    p_reservation_id  UUID,
    p_checked_out_at  TIMESTAMPTZ DEFAULT now(),
    p_checked_in_at   TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_res       public.reservations%ROWTYPE;
    v_in        TIMESTAMPTZ;
    v_out       TIMESTAMPTZ;
    v_dur_min   INTEGER;
    v_tz        TEXT;
BEGIN
    SELECT * INTO v_res FROM public.reservations WHERE id = p_reservation_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Reserva não encontrada.');
    END IF;
    IF NOT public.is_restaurant_admin(v_res.restaurant_id) THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Acesso não autorizado.');
    END IF;

    SELECT timezone INTO v_tz FROM public.restaurants WHERE id = v_res.restaurant_id;
    v_in  := COALESCE(p_checked_in_at, v_res.checked_in_at, v_res.start_at);
    v_out := COALESCE(p_checked_out_at, now());

    IF v_out <= v_in THEN
        RETURN jsonb_build_object('ok', false, 'message', 'O horário de saída deve ser posterior ao horário de chegada.');
    END IF;

    v_dur_min := ROUND(EXTRACT(EPOCH FROM (v_out - v_in)) / 60.0)::INTEGER;
    IF v_dur_min < 1 OR v_dur_min > 1440 THEN
        RETURN jsonb_build_object('ok', false, 'message', 'A duração calculada precisa estar entre 1 minuto e 24 horas.');
    END IF;

    UPDATE public.reservations
    SET checked_in_at       = v_in,
        checked_out_at      = v_out,
        actual_duration_min = v_dur_min,
        status              = CASE WHEN status IN ('pending', 'confirmed') THEN 'completed' ELSE status END,
        expires_at          = NULL
    WHERE id = v_res.id;

    INSERT INTO public.reservation_history (
        reservation_id, restaurant_id, previous_status, new_status, changed_by, change_summary
    ) VALUES (
        v_res.id, v_res.restaurant_id, v_res.status,
        CASE WHEN v_res.status IN ('pending', 'confirmed') THEN 'completed' ELSE v_res.status END,
        auth.uid(),
        format('Saída registrada (%s–%s, permanência real: %s min).',
               to_char(v_in AT TIME ZONE v_tz, 'HH24:MI'),
               to_char(v_out AT TIME ZONE v_tz, 'HH24:MI'),
               v_dur_min)
    );

    INSERT INTO public.audit_logs (restaurant_id, user_id, action, entity_type, entity_id, metadata)
    VALUES (v_res.restaurant_id, auth.uid(), 'reservation.checkout', 'reservations', v_res.id,
        jsonb_build_object('protocol', v_res.protocol, 'checked_in_at', v_in, 'checked_out_at', v_out, 'actual_duration_min', v_dur_min));

    RETURN jsonb_build_object(
        'ok', true,
        'checked_in_at', v_in,
        'checked_out_at', v_out,
        'actual_duration_min', v_dur_min,
        'status', CASE WHEN v_res.status IN ('pending', 'confirmed') THEN 'completed' ELSE v_res.status END
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_record_checkout(UUID, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_record_checkout(UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;

-- ---------------------------------------------------------------------
-- 5. RPC administrativa: estatísticas de permanência real
--    Retorna média, mediana, mín/máx e sugestão arredondada p/ 15 min:
--    - Geral
--    - Por motivo da reserva
--    - Por faixa de pessoas (1–2, 3–4, 5–8, 9+)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_duration_analytics(
    p_restaurant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_overall    JSONB;
    v_by_reason  JSONB;
    v_by_size    JSONB;
BEGIN
    IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Acesso não autorizado.');
    END IF;

    SELECT jsonb_build_object(
        'sample_count', COUNT(*)::INTEGER,
        'avg_min', COALESCE(ROUND(AVG(actual_duration_min))::INTEGER, 0),
        'median_min', COALESCE(ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY actual_duration_min))::INTEGER, 0),
        'min_min', COALESCE(MIN(actual_duration_min)::INTEGER, 0),
        'max_min', COALESCE(MAX(actual_duration_min)::INTEGER, 0),
        'suggested_min', CASE
            WHEN COUNT(*) > 0 THEN GREATEST(15, LEAST(720, (ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY actual_duration_min) / 15.0) * 15)::INTEGER))
            ELSE NULL
        END
    )
    INTO v_overall
    FROM public.reservations
    WHERE restaurant_id = p_restaurant_id
      AND actual_duration_min IS NOT NULL
      AND status <> 'cancelled';

    SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.sample_count DESC, t.reason_name ASC), '[]'::jsonb)
    INTO v_by_reason
    FROM (
        SELECT
            r.reason_id,
            COALESCE(rr.name, 'Sem motivo informado') AS reason_name,
            rr.suggested_duration_min AS configured_duration_min,
            COUNT(*)::INTEGER AS sample_count,
            ROUND(AVG(r.actual_duration_min))::INTEGER AS avg_min,
            ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY r.actual_duration_min))::INTEGER AS median_min,
            MIN(r.actual_duration_min)::INTEGER AS min_min,
            MAX(r.actual_duration_min)::INTEGER AS max_min,
            GREATEST(15, LEAST(720, (ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY r.actual_duration_min) / 15.0) * 15)::INTEGER)) AS suggested_min
        FROM public.reservations r
        LEFT JOIN public.reservation_reasons rr ON rr.id = r.reason_id
        WHERE r.restaurant_id = p_restaurant_id
          AND r.actual_duration_min IS NOT NULL
          AND r.status <> 'cancelled'
        GROUP BY r.reason_id, rr.name, rr.suggested_duration_min
    ) t;

    SELECT COALESCE(jsonb_agg(row_to_json(s) ORDER BY s.sort_idx ASC), '[]'::jsonb)
    INTO v_by_size
    FROM (
        SELECT
            CASE
                WHEN party_size <= 2 THEN '1–2 pessoas'
                WHEN party_size <= 4 THEN '3–4 pessoas'
                WHEN party_size <= 8 THEN '5–8 pessoas'
                ELSE '9+ pessoas'
            END AS bucket_label,
            CASE
                WHEN party_size <= 2 THEN 1
                WHEN party_size <= 4 THEN 2
                WHEN party_size <= 8 THEN 3
                ELSE 4
            END AS sort_idx,
            COUNT(*)::INTEGER AS sample_count,
            ROUND(AVG(actual_duration_min))::INTEGER AS avg_min,
            ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY actual_duration_min))::INTEGER AS median_min,
            GREATEST(15, LEAST(720, (ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY actual_duration_min) / 15.0) * 15)::INTEGER)) AS suggested_min
        FROM public.reservations
        WHERE restaurant_id = p_restaurant_id
          AND actual_duration_min IS NOT NULL
          AND status <> 'cancelled'
        GROUP BY 1, 2
    ) s;

    RETURN jsonb_build_object(
        'ok', true,
        'overall', v_overall,
        'by_reason', v_by_reason,
        'by_party_size', v_by_size
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_duration_analytics(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_duration_analytics(UUID) TO authenticated;

-- ---------------------------------------------------------------------
-- 6. Helper: resolve duração efetiva (override manual > motivo > padrão)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_effective_duration(
    p_restaurant_id       UUID,
    p_reason_id           UUID DEFAULT NULL,
    p_explicit_duration   INTEGER DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        p_explicit_duration,
        (
            SELECT rr.suggested_duration_min
            FROM public.reservation_reasons rr
            WHERE rr.id = p_reason_id
              AND rr.restaurant_id = p_restaurant_id
              AND rr.status = 'active'
            LIMIT 1
        ),
        (
            SELECT r.default_duration_min
            FROM public.restaurants r
            WHERE r.id = p_restaurant_id
            LIMIT 1
        ),
        120
    );
$$;

REVOKE ALL ON FUNCTION public.resolve_effective_duration(UUID, UUID, INTEGER) FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 7. Atualiza RPCs públicas/admin adicionando p_reason_id opcional
--    (mantém compatibilidade com chamadas que não enviam p_reason_id)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_available_slots(
    p_restaurant_id  UUID,
    p_date           DATE,
    p_party_size     INTEGER,
    p_location_id    UUID DEFAULT NULL,
    p_reason_id      UUID DEFAULT NULL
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
    v_duration   INTEGER;
    v_dow        INTEGER;
    v_shift      RECORD;
    v_loc        RECORD;
    v_step       INTEGER;
    v_curr_min   INTEGER;
    v_close_min  INTEGER;
    v_time       TIME;
    v_check      RECORD;
BEGIN
    PERFORM public.expire_pending_reservations(p_restaurant_id);

    SELECT * INTO v_rest FROM public.restaurants WHERE id = p_restaurant_id AND is_active = true;
    IF NOT FOUND THEN RETURN; END IF;

    v_duration := public.resolve_effective_duration(p_restaurant_id, p_reason_id, NULL);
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

        WHILE (v_curr_min + v_duration) <= v_close_min LOOP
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
                    p_restaurant_id, p_date, v_time, p_party_size, v_loc.id,
                    v_duration, NULL, false, NULL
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

DROP FUNCTION IF EXISTS public.get_available_slots(UUID, DATE, INTEGER, UUID);
REVOKE ALL ON FUNCTION public.get_available_slots(UUID, DATE, INTEGER, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_available_slots(UUID, DATE, INTEGER, UUID, UUID) TO anon, authenticated;

-- Remove sobrecarga antiga de create_public_reservation para evitar ambiguidade no PostgREST
DROP FUNCTION IF EXISTS public.create_public_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN);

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
    p_lgpd_consent     BOOLEAN DEFAULT false,
    p_reason_id        UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rest         public.restaurants%ROWTYPE;
    v_loc          public.locations%ROWTYPE;
    v_reason_id    UUID := NULL;
    v_reason_name  TEXT := NULL;
    v_duration     INTEGER;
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

    PERFORM pg_advisory_xact_lock(hashtext(p_restaurant_id::TEXT || ':' || p_date::TEXT));
    PERFORM public.expire_pending_reservations(p_restaurant_id);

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
                'expires_at', v_existing.expires_at,
                'duration_min', v_existing.duration_min
            );
        END IF;
    END IF;

    SELECT * INTO v_rest FROM public.restaurants WHERE id = p_restaurant_id AND is_active = true;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'RESTAURANT_INACTIVE', 'message', 'Restaurante indisponível.');
    END IF;

    -- Valida motivo opcional (apenas se pertencer ao restaurante e estiver ativo)
    IF p_reason_id IS NOT NULL THEN
        SELECT id, name INTO v_reason_id, v_reason_name
        FROM public.reservation_reasons
        WHERE id = p_reason_id AND restaurant_id = p_restaurant_id AND status = 'active'
        LIMIT 1;
    END IF;

    v_duration := public.resolve_effective_duration(p_restaurant_id, v_reason_id, NULL);
    v_time := p_time::TIME;

    SELECT * INTO v_check
    FROM public.check_slot_availability(
        p_restaurant_id, p_date, v_time, p_party_size, p_location_id,
        v_duration, NULL, false, NULL
    );

    IF NOT v_check.is_available THEN
        RETURN jsonb_build_object('ok', false, 'code', v_check.reason_code, 'message', v_check.reason_message);
    END IF;

    SELECT * INTO v_loc FROM public.locations WHERE id = p_location_id;
    v_start_at := ((p_date::TEXT || ' ' || v_time::TEXT)::TIMESTAMP AT TIME ZONE v_rest.timezone);
    v_end_at   := v_start_at + make_interval(mins => v_duration);

    IF v_rest.approval_mode = 'auto' THEN
        v_status := 'confirmed';
    ELSE
        v_status := 'pending';
        v_expires_at := now() + make_interval(mins => v_rest.pending_expiration_minutes);
    END IF;

    v_protocol := public.generate_reservation_protocol(p_date);

    INSERT INTO public.reservations (
        restaurant_id, protocol, location_id, table_id, reason_id,
        customer_name, customer_phone, customer_email, notes,
        party_size, reservation_date, start_at, end_at, duration_min,
        status, expires_at, source, idempotency_key, lgpd_consent_at
    ) VALUES (
        p_restaurant_id, v_protocol, p_location_id, v_check.available_table_id, v_reason_id,
        trim(p_customer_name), trim(p_customer_phone), NULLIF(trim(COALESCE(p_customer_email, '')), ''),
        NULLIF(trim(COALESCE(p_notes, '')), ''),
        p_party_size, p_date, v_start_at, v_end_at, v_duration,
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
        || CASE WHEN v_reason_name IS NOT NULL THEN ' Motivo: ' || v_reason_name || '.' ELSE '' END
    );

    RETURN jsonb_build_object(
        'ok', true,
        'duplicate', false,
        'protocol', v_protocol,
        'date', p_date,
        'time', to_char(v_time, 'HH24:MI'),
        'party_size', p_party_size,
        'location_name', v_loc.name,
        'reason_name', v_reason_name,
        'duration_min', v_duration,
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

REVOKE ALL ON FUNCTION public.create_public_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, UUID) TO anon, authenticated;

-- Sobrecargas admin com p_reason_id opcional
DROP FUNCTION IF EXISTS public.admin_create_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, UUID, TEXT);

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
    p_status          TEXT DEFAULT 'confirmed',
    p_reason_id       UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rest       public.restaurants%ROWTYPE;
    v_reason_id  UUID := NULL;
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

    IF p_reason_id IS NOT NULL THEN
        SELECT id INTO v_reason_id
        FROM public.reservation_reasons
        WHERE id = p_reason_id AND restaurant_id = p_restaurant_id AND status = 'active'
        LIMIT 1;
    END IF;

    v_time := p_time::TIME;
    v_duration := public.resolve_effective_duration(p_restaurant_id, v_reason_id, p_duration_min);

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
        restaurant_id, protocol, location_id, table_id, reason_id,
        customer_name, customer_phone, customer_email, notes,
        party_size, reservation_date, start_at, end_at, duration_min,
        status, expires_at, source, created_by
    ) VALUES (
        p_restaurant_id, v_protocol, p_location_id, COALESCE(p_table_id, v_check.available_table_id), v_reason_id,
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
        jsonb_build_object('protocol', v_protocol, 'date', p_date, 'time', p_time, 'party_size', p_party_size, 'reason_id', v_reason_id));

    RETURN jsonb_build_object('ok', true, 'id', v_new_id, 'protocol', v_protocol, 'status', p_status);
EXCEPTION
    WHEN exclusion_violation THEN
        RETURN jsonb_build_object('ok', false, 'code', 'TABLE_CONFLICT', 'message', 'Conflito de horário na mesa selecionada.');
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, UUID, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_create_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, UUID, TEXT, UUID) TO authenticated;

DROP FUNCTION IF EXISTS public.admin_update_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, UUID);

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
    p_table_id        UUID DEFAULT NULL,
    p_reason_id       UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_res               public.reservations%ROWTYPE;
    v_rest              public.restaurants%ROWTYPE;
    v_reason_id         UUID := NULL;
    v_time              TIME;
    v_duration          INTEGER;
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

    IF p_reason_id IS NOT NULL THEN
        SELECT id INTO v_reason_id
        FROM public.reservation_reasons
        WHERE id = p_reason_id AND restaurant_id = v_res.restaurant_id
        LIMIT 1;
    END IF;

    v_time := p_time::TIME;
    v_duration := COALESCE(p_duration_min, v_res.duration_min);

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
        reason_id        = v_reason_id,
        customer_name    = trim(p_customer_name),
        customer_phone   = trim(p_customer_phone),
        customer_email   = NULLIF(trim(COALESCE(p_customer_email, '')), ''),
        notes            = NULLIF(trim(COALESCE(p_notes, '')), '')
    WHERE id = v_res.id;

    INSERT INTO public.reservation_history (
        reservation_id, restaurant_id, previous_status, new_status, changed_by, change_summary
    ) VALUES (
        v_res.id, v_res.restaurant_id, v_res.status, v_res.status, auth.uid(),
        format('Reserva editada (%s às %s, %s pessoas, %s min).', p_date, to_char(v_time, 'HH24:MI'), p_party_size, v_duration)
    );

    INSERT INTO public.audit_logs (restaurant_id, user_id, action, entity_type, entity_id, metadata)
    VALUES (v_res.restaurant_id, auth.uid(), 'reservation.updated', 'reservations', v_res.id,
        jsonb_build_object('protocol', v_res.protocol, 'date', p_date, 'time', p_time, 'party_size', p_party_size, 'reason_id', v_reason_id));

    RETURN jsonb_build_object('ok', true, 'id', v_res.id);
EXCEPTION
    WHEN exclusion_violation THEN
        RETURN jsonb_build_object('ok', false, 'code', 'TABLE_CONFLICT', 'message', 'Conflito de horário na mesa selecionada.');
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_reservation(UUID, DATE, TEXT, INTEGER, UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, UUID, UUID) TO authenticated;

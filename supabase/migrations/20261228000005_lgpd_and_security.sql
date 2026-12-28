-- =====================================================================
-- Migration 0005: Segurança e LGPD
-- - RPC pública segura para registro de solicitação do titular (sem expor leitura)
-- - RPC administrativa (somente owner) para simulação/anonimização de dados
--   de reservas encerradas fora do prazo de retenção (preservando métricas)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. RPC pública: registrar solicitação de titular de dados (LGPD)
--    Não permite SELECT público em privacy_requests.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_privacy_request(
    p_restaurant_id  UUID,
    p_requester_name TEXT,
    p_contact        TEXT,
    p_request_type   TEXT,
    p_notes          TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_new_id UUID;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.restaurants WHERE id = p_restaurant_id AND is_active = true
    ) THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Restaurante não encontrado.');
    END IF;

    IF length(trim(COALESCE(p_requester_name, ''))) < 3 THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Informe seu nome completo.');
    END IF;

    IF length(trim(COALESCE(p_contact, ''))) < 6 THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Informe um e-mail ou telefone de contato válido.');
    END IF;

    IF p_request_type NOT IN ('access', 'correction', 'anonymization', 'deletion', 'other') THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Tipo de solicitação inválido.');
    END IF;

    INSERT INTO public.privacy_requests (
        restaurant_id,
        requester_name,
        requester_contact,
        request_type,
        status,
        notes
    ) VALUES (
        p_restaurant_id,
        left(trim(p_requester_name), 120),
        left(trim(p_contact), 150),
        p_request_type,
        'open',
        NULLIF(left(trim(COALESCE(p_notes, '')), 1000), '')
    )
    RETURNING id INTO v_new_id;

    RETURN jsonb_build_object(
        'ok', true,
        'id', v_new_id,
        'message', 'Solicitação registrada com sucesso. O restaurante retornará pelo contato informado.'
    );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_privacy_request(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_privacy_request(UUID, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. RPC administrativa (somente owner): anonimizar reservas encerradas
--    que ultrapassaram o prazo configurado em restaurants.data_retention_days.
--    Preserva data, horário, party_size, location_id e status para relatórios.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_anonymize_expired_data(
    p_restaurant_id UUID,
    p_dry_run       BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_retention_days INTEGER;
    v_cutoff_date    DATE;
    v_count          INTEGER := 0;
BEGIN
    IF NOT public.has_admin_role(p_restaurant_id, ARRAY['owner']) THEN
        RETURN jsonb_build_object(
            'ok', false,
            'message', 'Apenas o proprietário (owner) pode executar a anonimização de dados.'
        );
    END IF;

    SELECT data_retention_days INTO v_retention_days
    FROM public.restaurants
    WHERE id = p_restaurant_id;

    IF v_retention_days IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Restaurante não encontrado.');
    END IF;

    v_cutoff_date := current_date - v_retention_days;

    IF p_dry_run THEN
        SELECT COUNT(*)::INTEGER INTO v_count
        FROM public.reservations r
        WHERE r.restaurant_id = p_restaurant_id
          AND r.reservation_date < v_cutoff_date
          AND r.status IN ('cancelled', 'completed', 'no_show', 'expired')
          AND r.customer_name <> 'Titular anonimizado';

        RETURN jsonb_build_object(
            'ok', true,
            'dry_run', true,
            'retention_days', v_retention_days,
            'cutoff_date', v_cutoff_date,
            'affected_count', v_count
        );
    END IF;

    WITH updated AS (
        UPDATE public.reservations r
        SET customer_name  = 'Titular anonimizado',
            customer_phone = 'ANONIMIZADO',
            customer_email = NULL,
            notes          = NULL,
            archived_at    = COALESCE(r.archived_at, now())
        WHERE r.restaurant_id = p_restaurant_id
          AND r.reservation_date < v_cutoff_date
          AND r.status IN ('cancelled', 'completed', 'no_show', 'expired')
          AND r.customer_name <> 'Titular anonimizado'
        RETURNING r.id
    )
    SELECT COUNT(*)::INTEGER INTO v_count FROM updated;

    INSERT INTO public.audit_logs (
        restaurant_id, user_id, action, entity_type, entity_id, metadata
    ) VALUES (
        p_restaurant_id,
        auth.uid(),
        'lgpd.anonymization_executed',
        'reservations',
        NULL,
        jsonb_build_object(
            'retention_days', v_retention_days,
            'cutoff_date', v_cutoff_date,
            'affected_count', v_count
        )
    );

    RETURN jsonb_build_object(
        'ok', true,
        'dry_run', false,
        'retention_days', v_retention_days,
        'cutoff_date', v_cutoff_date,
        'affected_count', v_count
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_anonymize_expired_data(UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_anonymize_expired_data(UUID, BOOLEAN) TO authenticated;

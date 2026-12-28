-- =====================================================================
-- Migration 0002: Registro inicial do restaurante + vínculo seguro do admin
-- Idempotente: pode ser executada com segurança mais de uma vez.
-- =====================================================================

-- 1. Cria o restaurante inicial caso ainda não exista
INSERT INTO public.restaurants (slug, name, description, timezone)
VALUES (
    'principal',
    'Restaurante Principal',
    'Configure nome, logotipo, endereço, WhatsApp e cores no painel administrativo.',
    'America/Sao_Paulo'
)
ON CONFLICT (slug) DO NOTHING;

-- 2. Cria as regras de capacidade padrão vinculadas ao restaurante
INSERT INTO public.capacity_rules (
    restaurant_id,
    enable_max_reservations_per_day,
    max_reservations_per_day,
    enable_max_guests_per_day,
    max_guests_per_day,
    enable_max_guests_per_res,
    max_guests_per_reservation,
    enable_max_reservations_per_slot,
    max_reservations_per_slot,
    enable_max_concurrent_guests,
    max_concurrent_guests,
    enable_location_capacity,
    enable_table_capacity
)
SELECT
    r.id,
    false, 20,
    false, 80,
    true,  20,
    false, 4,
    true,  40,
    true,
    false
FROM public.restaurants r
WHERE r.slug = 'principal'
ON CONFLICT (restaurant_id) DO NOTHING;

-- 3. Vincula o primeiro administrador (se o usuário já existir em auth.users)
--    Quando criar o usuário no painel Auth do Supabase com o e-mail abaixo,
--    esta função pode ser chamada uma única vez: SELECT public.link_initial_owner();
CREATE OR REPLACE FUNCTION public.link_initial_owner(
    p_email TEXT DEFAULT 'devfernandohsilva@gmail.com',
    p_full_name TEXT DEFAULT 'Proprietário'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id       UUID;
    v_restaurant_id UUID;
    v_existing      INTEGER;
BEGIN
    -- Segurança: impede uso caso já exista algum owner ativo cadastrado
    SELECT COUNT(*) INTO v_existing
    FROM public.admin_users
    WHERE role = 'owner' AND active = true;

    IF v_existing > 0 THEN
        RETURN false;
    END IF;

    SELECT id INTO v_user_id
    FROM auth.users
    WHERE lower(email) = lower(p_email)
    LIMIT 1;

    IF v_user_id IS NULL THEN
        RETURN false;
    END IF;

    SELECT id INTO v_restaurant_id
    FROM public.restaurants
    WHERE slug = 'principal'
    LIMIT 1;

    IF v_restaurant_id IS NULL THEN
        RETURN false;
    END IF;

    INSERT INTO public.admin_users (id, restaurant_id, email, full_name, role, active)
    VALUES (v_user_id, v_restaurant_id, lower(p_email), p_full_name, 'owner', true)
    ON CONFLICT (id) DO NOTHING;

    RETURN true;
END;
$$;

-- Restringe execução da função de bootstrap apenas a roles privilegiadas (não pública)
REVOKE ALL ON FUNCTION public.link_initial_owner(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.link_initial_owner(TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.link_initial_owner(TEXT, TEXT) FROM authenticated;

-- Tenta vincular automaticamente se o usuário já estiver criado em auth.users
SELECT public.link_initial_owner('devfernandohsilva@gmail.com', 'Proprietário');

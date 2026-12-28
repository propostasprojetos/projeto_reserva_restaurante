-- =====================================================================
-- Migration 0003: Bucket de Storage para logotipo + RPC pública segura
--                 + ajuste inicial de nome (Dona Ivone Butiquim)
-- =====================================================================

-- 1. Atualiza o nome padrão apenas se ainda estiver com o placeholder inicial
UPDATE public.restaurants
SET name = 'Dona Ivone Butiquim'
WHERE slug = 'principal'
  AND name = 'Restaurante Principal';

-- 2. Bucket público apenas para imagens institucionais (logotipo)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'restaurant-assets',
    'restaurant-assets',
    true,
    2097152, -- 2 MB
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Políticas de Storage (somente admins do restaurante alteram sua pasta)
DROP POLICY IF EXISTS "restaurant_assets_public_read" ON storage.objects;
CREATE POLICY "restaurant_assets_public_read"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'restaurant-assets');

DROP POLICY IF EXISTS "restaurant_assets_admin_insert" ON storage.objects;
CREATE POLICY "restaurant_assets_admin_insert"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'restaurant-assets'
        AND (storage.foldername(name))[1] = public.get_admin_restaurant_id()::text
    );

DROP POLICY IF EXISTS "restaurant_assets_admin_update" ON storage.objects;
CREATE POLICY "restaurant_assets_admin_update"
    ON storage.objects FOR UPDATE TO authenticated
    USING (
        bucket_id = 'restaurant-assets'
        AND (storage.foldername(name))[1] = public.get_admin_restaurant_id()::text
    )
    WITH CHECK (
        bucket_id = 'restaurant-assets'
        AND (storage.foldername(name))[1] = public.get_admin_restaurant_id()::text
    );

DROP POLICY IF EXISTS "restaurant_assets_admin_delete" ON storage.objects;
CREATE POLICY "restaurant_assets_admin_delete"
    ON storage.objects FOR DELETE TO authenticated
    USING (
        bucket_id = 'restaurant-assets'
        AND (storage.foldername(name))[1] = public.get_admin_restaurant_id()::text
    );

-- 3. RPC pública segura: retorna SOMENTE dados institucionais não sensíveis
--    (Nunca expõe admin_users, reservas ou dados pessoais.)
CREATE OR REPLACE FUNCTION public.get_public_restaurant_info(
    p_slug TEXT DEFAULT 'principal'
)
RETURNS TABLE (
    id                          UUID,
    slug                        TEXT,
    name                        TEXT,
    description                 TEXT,
    logo_url                    TEXT,
    address                     TEXT,
    phone                       TEXT,
    whatsapp_number             TEXT,
    primary_color               TEXT,
    accent_color                TEXT,
    background_color            TEXT,
    surface_color               TEXT,
    text_muted_color            TEXT,
    timezone                    TEXT,
    approval_mode               TEXT,
    capacity_mode               TEXT,
    default_duration_min        INTEGER,
    min_advance_min             INTEGER,
    max_advance_days            INTEGER,
    privacy_policy_text         TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        r.id,
        r.slug,
        r.name,
        r.description,
        r.logo_url,
        r.address,
        r.phone,
        r.whatsapp_number,
        r.primary_color,
        r.accent_color,
        r.background_color,
        r.surface_color,
        r.text_muted_color,
        r.timezone,
        r.approval_mode,
        r.capacity_mode,
        r.default_duration_min,
        r.min_advance_min,
        r.max_advance_days,
        r.privacy_policy_text
    FROM public.restaurants r
    WHERE r.slug = p_slug
      AND r.is_active = true
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_public_restaurant_info(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_restaurant_info(TEXT) TO anon, authenticated;

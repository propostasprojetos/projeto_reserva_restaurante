import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { PublicRestaurantInfo } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { applyRestaurantTheme } from '@/lib/theme';

export const PUBLIC_RESTAURANT_QUERY_KEY = ['public-restaurant', 'principal'] as const;

export function usePublicRestaurant(slug = 'principal') {
  const query = useQuery<PublicRestaurantInfo | null>({
    queryKey: ['public-restaurant', slug],
    enabled: Boolean(supabase),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (!supabase) return null;
      const { data, error } = await supabase.rpc('get_public_restaurant_info', {
        p_slug: slug,
      });
      if (error) {
        // Se a migration 0003 ainda não tiver sido aplicada, não quebra o portal público
        console.warn('[usePublicRestaurant] Falha ao carregar dados públicos:', error.message);
        return null;
      }
      return data?.[0] ?? null;
    },
  });

  useEffect(() => {
    if (query.data) {
      applyRestaurantTheme(query.data);
      document.title = `${query.data.name} | Reservas`;
    }
  }, [query.data]);

  return query;
}

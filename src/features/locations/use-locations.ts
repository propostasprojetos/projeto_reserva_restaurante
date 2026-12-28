import { useQuery } from '@tanstack/react-query';
import type { LocationRow, TableRow } from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';

export function useLocations(restaurantId: string | undefined) {
  return useQuery<LocationRow[]>({
    queryKey: ['locations', restaurantId],
    enabled: Boolean(restaurantId),
    queryFn: async () => {
      if (!restaurantId) return [];
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('locations')
        .select('*')
        .eq('restaurant_id', restaurantId)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useTables(restaurantId: string | undefined) {
  return useQuery<TableRow[]>({
    queryKey: ['tables', restaurantId],
    enabled: Boolean(restaurantId),
    queryFn: async () => {
      if (!restaurantId) return [];
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('tables')
        .select('*')
        .eq('restaurant_id', restaurantId)
        .order('code', { ascending: true });

      if (error) throw error;
      return data ?? [];
    },
  });
}

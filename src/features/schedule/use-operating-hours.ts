import { useQuery } from '@tanstack/react-query';
import type { OperatingHourRow } from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';

export function useOperatingHours(restaurantId: string | undefined) {
  return useQuery<OperatingHourRow[]>({
    queryKey: ['operating-hours', restaurantId],
    enabled: Boolean(restaurantId),
    queryFn: async () => {
      if (!restaurantId) return [];
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('operating_hours')
        .select('*')
        .eq('restaurant_id', restaurantId)
        .order('day_of_week', { ascending: true })
        .order('open_time', { ascending: true });

      if (error) throw error;
      return data ?? [];
    },
  });
}

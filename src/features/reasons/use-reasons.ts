import { useQuery } from '@tanstack/react-query';
import type {
  DurationAnalytics,
  PublicReservationReason,
  ReservationReasonRow,
} from '@/lib/database.types';
import { requireSupabase, supabase } from '@/lib/supabase';

export function useReservationReasons(restaurantId: string | undefined) {
  return useQuery<ReservationReasonRow[]>({
    queryKey: ['reservation-reasons', restaurantId],
    enabled: Boolean(restaurantId),
    queryFn: async () => {
      if (!restaurantId) return [];
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('reservation_reasons')
        .select('*')
        .eq('restaurant_id', restaurantId)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function usePublicReservationReasons(restaurantId: string | undefined) {
  return useQuery<PublicReservationReason[]>({
    queryKey: ['public-reservation-reasons', restaurantId],
    enabled: Boolean(restaurantId && supabase),
    staleTime: 2 * 60_000,
    queryFn: async () => {
      if (!restaurantId) return [];
      const sb = requireSupabase();
      const { data, error } = await sb.rpc('get_public_reservation_reasons', {
        p_restaurant_id: restaurantId,
      });
      if (error) {
        // Caso a migration 0006 ainda não tenha sido aplicada, não bloqueia o portal público
        console.warn('[usePublicReservationReasons]', error.message);
        return [];
      }
      return data ?? [];
    },
  });
}

export function useDurationAnalytics(restaurantId: string | undefined) {
  return useQuery<DurationAnalytics | null>({
    queryKey: ['duration-analytics', restaurantId],
    enabled: Boolean(restaurantId),
    queryFn: async () => {
      if (!restaurantId) return null;
      const sb = requireSupabase();
      const { data, error } = await sb.rpc('get_duration_analytics', {
        p_restaurant_id: restaurantId,
      });
      if (error) throw error;
      return data ?? null;
    },
  });
}

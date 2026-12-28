import { useQuery } from '@tanstack/react-query';
import type {
  AvailableSlot,
  MonthAvailabilityDay,
  PublicLocation,
} from '@/lib/database.types';
import { requireSupabase, supabase } from '@/lib/supabase';

export function usePublicLocations(restaurantId: string | undefined) {
  return useQuery<PublicLocation[]>({
    queryKey: ['public-locations', restaurantId],
    enabled: Boolean(restaurantId && supabase),
    staleTime: 2 * 60_000,
    queryFn: async () => {
      if (!restaurantId) return [];
      const sb = requireSupabase();
      const { data, error } = await sb.rpc('get_public_locations', {
        p_restaurant_id: restaurantId,
      });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useMonthAvailability(params: {
  restaurantId: string | undefined;
  year: number;
  month: number; // 1-12
  partySize: number;
  locationId: string | null;
}) {
  const { restaurantId, year, month, partySize, locationId } = params;
  return useQuery<MonthAvailabilityDay[]>({
    queryKey: ['month-availability', restaurantId, year, month, partySize, locationId],
    enabled: Boolean(restaurantId && supabase && partySize >= 1),
    staleTime: 20_000,
    queryFn: async () => {
      if (!restaurantId) return [];
      const sb = requireSupabase();
      const { data, error } = await sb.rpc('get_month_availability', {
        p_restaurant_id: restaurantId,
        p_year: year,
        p_month: month,
        p_party_size: partySize,
        p_location_id: locationId,
      });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useAvailableSlots(params: {
  restaurantId: string | undefined;
  date: string | null; // YYYY-MM-DD
  partySize: number;
  locationId: string | null;
  reasonId?: string | null;
}) {
  const { restaurantId, date, partySize, locationId, reasonId = null } = params;
  return useQuery<AvailableSlot[]>({
    queryKey: ['available-slots', restaurantId, date, partySize, locationId, reasonId],
    enabled: Boolean(restaurantId && date && supabase && partySize >= 1),
    staleTime: 10_000,
    queryFn: async () => {
      if (!restaurantId || !date) return [];
      const sb = requireSupabase();
      const { data, error } = await sb.rpc('get_available_slots', {
        p_restaurant_id: restaurantId,
        p_date: date,
        p_party_size: partySize,
        p_location_id: locationId,
        p_reason_id: reasonId,
      });
      if (error) throw error;
      return data ?? [];
    },
  });
}

import { useQuery } from '@tanstack/react-query';
import type {
  ReservationHistoryRow,
  ReservationRow,
  ReservationStatus,
} from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';

export interface ReservationFilters {
  restaurantId: string | undefined;
  status: 'all' | ReservationStatus;
  locationId: string;
  dateFrom: string;
  dateTo: string;
  search: string;
  sortBy: 'start_asc' | 'start_desc' | 'created_desc' | 'party_desc';
  page: number;
  pageSize: number;
}

export interface ReservationsPageResult {
  items: ReservationRow[];
  totalCount: number;
}

export function useReservations(filters: ReservationFilters) {
  return useQuery<ReservationsPageResult>({
    queryKey: ['admin-reservations', filters],
    enabled: Boolean(filters.restaurantId),
    queryFn: async () => {
      if (!filters.restaurantId) return { items: [], totalCount: 0 };
      const sb = requireSupabase();

      let query = sb
        .from('reservations')
        .select('*', { count: 'exact' })
        .eq('restaurant_id', filters.restaurantId);

      if (filters.status !== 'all') {
        query = query.eq('status', filters.status);
      }
      if (filters.locationId !== 'all') {
        query = query.eq('location_id', filters.locationId);
      }
      if (filters.dateFrom) {
        query = query.gte('reservation_date', filters.dateFrom);
      }
      if (filters.dateTo) {
        query = query.lte('reservation_date', filters.dateTo);
      }

      const trimmedSearch = filters.search.trim().replaceAll(',', ' ');
      if (trimmedSearch) {
        const pattern = `%${trimmedSearch}%`;
        query = query.or(
          `protocol.ilike.${pattern},customer_name.ilike.${pattern},customer_phone.ilike.${pattern},customer_email.ilike.${pattern}`
        );
      }

      if (filters.sortBy === 'start_asc') {
        query = query.order('start_at', { ascending: true });
      } else if (filters.sortBy === 'start_desc') {
        query = query.order('start_at', { ascending: false });
      } else if (filters.sortBy === 'party_desc') {
        query = query.order('party_size', { ascending: false }).order('start_at', { ascending: true });
      } else {
        query = query.order('created_at', { ascending: false });
      }

      const from = (filters.page - 1) * filters.pageSize;
      const to = from + filters.pageSize - 1;
      const { data, error, count } = await query.range(from, to);

      if (error) throw error;
      return {
        items: data ?? [],
        totalCount: count ?? 0,
      };
    },
  });
}

export function useReservationHistory(reservationId: string | null) {
  return useQuery<ReservationHistoryRow[]>({
    queryKey: ['reservation-history', reservationId],
    enabled: Boolean(reservationId),
    queryFn: async () => {
      if (!reservationId) return [];
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('reservation_history')
        .select('*')
        .eq('reservation_id', reservationId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data ?? [];
    },
  });
}

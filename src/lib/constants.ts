export type ReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'cancelled'
  | 'completed'
  | 'no_show'
  | 'expired';

export type DayAvailabilityStatus = 'available' | 'low' | 'full' | 'closed';

export const RESERVATION_STATUS_META: Record<
  ReservationStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: 'Pendente',
    badgeClass: 'bg-low-bg text-low-text border-low-border',
  },
  confirmed: {
    label: 'Confirmada',
    badgeClass: 'bg-available-bg text-available-text border-available-border',
  },
  cancelled: {
    label: 'Cancelada',
    badgeClass: 'bg-full-bg text-full-text border-full-border',
  },
  completed: {
    label: 'Concluída',
    badgeClass: 'bg-primary/10 text-primary border-primary/20',
  },
  no_show: {
    label: 'Não compareceu',
    badgeClass: 'bg-closed-bg text-closed-text border-closed-border',
  },
  expired: {
    label: 'Expirada',
    badgeClass: 'bg-closed-bg text-closed-text border-closed-border',
  },
};

export const AVAILABILITY_STATUS_META: Record<
  DayAvailabilityStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  available: {
    label: 'Disponível',
    dotClass: 'bg-[#1f8a5b]',
    badgeClass: 'bg-available-bg text-available-text border-available-border',
  },
  low: {
    label: 'Poucas vagas',
    dotClass: 'bg-[#d99b1e]',
    badgeClass: 'bg-low-bg text-low-text border-low-border',
  },
  full: {
    label: 'Esgotado',
    dotClass: 'bg-[#c0392b]',
    badgeClass: 'bg-full-bg text-full-text border-full-border',
  },
  closed: {
    label: 'Restaurante fechado',
    dotClass: 'bg-[#7d8682]',
    badgeClass: 'bg-closed-bg text-closed-text border-closed-border',
  },
};

export const DEFAULT_THEME_COLORS = {
  primary: '#173D32',
  accent: '#C9A45C',
  background: '#F7F7F2',
  surface: '#FFFFFF',
  textMuted: '#5C6662',
} as const;

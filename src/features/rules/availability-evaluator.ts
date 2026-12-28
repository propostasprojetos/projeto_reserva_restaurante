import type { ReservationStatus } from '@/lib/database.types';

export interface RuleConfig {
  enableMaxReservationsPerDay: boolean;
  maxReservationsPerDay: number | null;
  enableMaxGuestsPerDay: boolean;
  maxGuestsPerDay: number | null;
  enableMaxGuestsPerRes: boolean;
  maxGuestsPerReservation: number;
  enableMaxReservationsPerSlot: boolean;
  maxReservationsPerSlot: number | null;
  enableMaxConcurrentGuests: boolean;
  maxConcurrentGuests: number;
  enableLocationCapacity: boolean;
}

export interface RuleExceptionOverride {
  locationId: string | null;
  maxReservationsPerDay?: number | null;
  maxGuestsPerDay?: number | null;
  maxGuestsPerReservation?: number | null;
  maxReservationsPerSlot?: number | null;
  maxConcurrentGuests?: number | null;
  locationMaxCapacity?: number | null;
}

export interface BlockEntry {
  locationId: string | null;
  startMin: number | null;
  endMin: number | null;
}

export interface ExistingReservation {
  id: string;
  locationId: string;
  partySize: number;
  startMin: number;
  endMin: number;
  status: ReservationStatus;
  expiresAtMs?: number | null;
}

export interface SlotCheckInput {
  startMin: number;
  durationMin: number;
  partySize: number;
  locationId: string;
  locationMaxCapacity: number;
  rules: RuleConfig;
  globalException?: RuleExceptionOverride | null;
  locationException?: RuleExceptionOverride | null;
  blocks?: BlockEntry[];
  reservations: ExistingReservation[];
  nowMs?: number;
  excludeReservationId?: string;
}

export interface SlotCheckResult {
  available: boolean;
  code:
    | 'OK'
    | 'BLOCKED'
    | 'MAX_GUESTS_PER_RESERVATION'
    | 'MAX_RESERVATIONS_PER_DAY'
    | 'MAX_GUESTS_PER_DAY'
    | 'MAX_RESERVATIONS_PER_SLOT'
    | 'MAX_CONCURRENT_GUESTS'
    | 'LOCATION_CAPACITY';
  remainingGuests: number | null;
}

function isOccupyingCapacity(r: ExistingReservation, nowMs: number): boolean {
  if (r.status === 'cancelled' || r.status === 'expired' || r.status === 'no_show') {
    return false;
  }
  if (r.status === 'pending' && r.expiresAtMs != null && r.expiresAtMs <= nowMs) {
    return false;
  }
  return true;
}

/**
 * Calcula o pico exato de pessoas simultâneas em [startMin, endMin) usando sweep-line.
 * Eventos de saída (-partySize) são ordenados antes de entradas (+partySize) no mesmo minuto,
 * garantindo que reservas adjacentes (12:00–14:00 e 14:00–16:00) não se sobreponham.
 */
export function computePeakConcurrentGuests(
  reservations: ExistingReservation[],
  startMin: number,
  endMin: number,
  options?: { locationId?: string; excludeId?: string; nowMs?: number }
): number {
  const nowMs = options?.nowMs ?? Date.now();
  const events: Array<{ minute: number; kind: -1 | 1; delta: number }> = [];

  for (const r of reservations) {
    if (options?.excludeId && r.id === options.excludeId) continue;
    if (options?.locationId && r.locationId !== options.locationId) continue;
    if (!isOccupyingCapacity(r, nowMs)) continue;
    if (!(r.startMin < endMin && r.endMin > startMin)) continue;

    events.push({ minute: Math.max(r.startMin, startMin), kind: 1, delta: r.partySize });
    events.push({ minute: Math.min(r.endMin, endMin), kind: -1, delta: -r.partySize });
  }

  events.sort((a, b) => a.minute - b.minute || a.kind - b.kind);

  let current = 0;
  let peak = 0;
  for (const ev of events) {
    current += ev.delta;
    if (current > peak) peak = current;
  }
  return peak;
}

/**
 * Espelho TypeScript puro da lógica de `public.check_slot_availability` (Migration 0004)
 * para testes unitários determinísticos dos cenários A, B, C e bordas.
 */
export function evaluateSlotRules(input: SlotCheckInput): SlotCheckResult {
  const nowMs = input.nowMs ?? Date.now();
  const endMin = input.startMin + input.durationMin;

  // Bloqueios ativos
  for (const b of input.blocks ?? []) {
    if (b.locationId !== null && b.locationId !== input.locationId) continue;
    if (b.startMin === null || b.endMin === null) {
      return { available: false, code: 'BLOCKED', remainingGuests: 0 };
    }
    if (input.startMin < b.endMin && endMin > b.startMin) {
      return { available: false, code: 'BLOCKED', remainingGuests: 0 };
    }
  }

  const gExc = input.globalException;
  const lExc = input.locationException;
  const r = input.rules;

  const resPerDayLimit =
    lExc?.maxReservationsPerDay ?? gExc?.maxReservationsPerDay ?? r.maxReservationsPerDay;
  const guestsPerDayLimit =
    lExc?.maxGuestsPerDay ?? gExc?.maxGuestsPerDay ?? r.maxGuestsPerDay;
  const guestsPerResLimit =
    lExc?.maxGuestsPerReservation ?? gExc?.maxGuestsPerReservation ?? r.maxGuestsPerReservation;
  const resPerSlotLimit =
    lExc?.maxReservationsPerSlot ?? gExc?.maxReservationsPerSlot ?? r.maxReservationsPerSlot;
  const concurrentLimit =
    lExc?.maxConcurrentGuests ?? gExc?.maxConcurrentGuests ?? r.maxConcurrentGuests;
  const locationCapLimit = lExc?.locationMaxCapacity ?? input.locationMaxCapacity;

  const active = input.reservations.filter(
    (res) =>
      res.id !== input.excludeReservationId && isOccupyingCapacity(res, nowMs)
  );

  let minRemaining: number | null = null;
  const trackRemaining = (val: number) => {
    const safe = Math.max(0, val);
    minRemaining = minRemaining === null ? safe : Math.min(minRemaining, safe);
  };

  if (r.enableMaxGuestsPerRes && guestsPerResLimit != null && input.partySize > guestsPerResLimit) {
    return { available: false, code: 'MAX_GUESTS_PER_RESERVATION', remainingGuests: 0 };
  }

  if (r.enableMaxReservationsPerDay && resPerDayLimit != null && active.length >= resPerDayLimit) {
    return { available: false, code: 'MAX_RESERVATIONS_PER_DAY', remainingGuests: 0 };
  }

  if (r.enableMaxGuestsPerDay && guestsPerDayLimit != null) {
    const usedGuests = active.reduce((sum, item) => sum + item.partySize, 0);
    const remaining = guestsPerDayLimit - usedGuests;
    if (usedGuests + input.partySize > guestsPerDayLimit) {
      return {
        available: false,
        code: 'MAX_GUESTS_PER_DAY',
        remainingGuests: Math.max(0, remaining),
      };
    }
    trackRemaining(remaining);
  }

  if (r.enableMaxReservationsPerSlot && resPerSlotLimit != null) {
    const countSlot = active.filter((item) => item.startMin === input.startMin).length;
    if (countSlot >= resPerSlotLimit) {
      return { available: false, code: 'MAX_RESERVATIONS_PER_SLOT', remainingGuests: 0 };
    }
  }

  if (r.enableMaxConcurrentGuests && concurrentLimit != null) {
    const peakGlobal = computePeakConcurrentGuests(active, input.startMin, endMin, { nowMs });
    const remaining = concurrentLimit - peakGlobal;
    if (peakGlobal + input.partySize > concurrentLimit) {
      return {
        available: false,
        code: 'MAX_CONCURRENT_GUESTS',
        remainingGuests: Math.max(0, remaining),
      };
    }
    trackRemaining(remaining);
  }

  if (r.enableLocationCapacity && locationCapLimit != null) {
    const peakLoc = computePeakConcurrentGuests(active, input.startMin, endMin, {
      locationId: input.locationId,
      nowMs,
    });
    const remaining = locationCapLimit - peakLoc;
    if (peakLoc + input.partySize > locationCapLimit) {
      return {
        available: false,
        code: 'LOCATION_CAPACITY',
        remainingGuests: Math.max(0, remaining),
      };
    }
    trackRemaining(remaining);
  }

  return {
    available: true,
    code: 'OK',
    remainingGuests: minRemaining,
  };
}

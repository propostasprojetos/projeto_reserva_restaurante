import { describe, expect, it } from 'vitest';
import {
  computePeakConcurrentGuests,
  evaluateSlotRules,
  type ExistingReservation,
  type RuleConfig,
} from '@/features/rules/availability-evaluator';

const BASE_RULES: RuleConfig = {
  enableMaxReservationsPerDay: true,
  maxReservationsPerDay: 4,
  enableMaxGuestsPerDay: true,
  maxGuestsPerDay: 40,
  enableMaxGuestsPerRes: true,
  maxGuestsPerReservation: 20,
  enableMaxReservationsPerSlot: false,
  maxReservationsPerSlot: null,
  enableMaxConcurrentGuests: true,
  maxConcurrentGuests: 40,
  enableLocationCapacity: false,
};

const h = (hour: number, minute = 0) => hour * 60 + minute;

describe('Motor de Disponibilidade — Cenários obrigatórios', () => {
  it('Exemplo A: 4 reservas somando 40 pessoas bloqueia a 5ª', () => {
    const reservations: ExistingReservation[] = [
      { id: '1', locationId: 'loc-a', partySize: 20, startMin: h(12), endMin: h(14), status: 'confirmed' },
      { id: '2', locationId: 'loc-a', partySize: 10, startMin: h(14), endMin: h(16), status: 'confirmed' },
      { id: '3', locationId: 'loc-a', partySize: 5, startMin: h(18), endMin: h(20), status: 'confirmed' },
      { id: '4', locationId: 'loc-a', partySize: 5, startMin: h(20), endMin: h(22), status: 'confirmed' },
    ];

    const res = evaluateSlotRules({
      startMin: h(16),
      durationMin: 120,
      partySize: 2,
      locationId: 'loc-a',
      locationMaxCapacity: 40,
      rules: BASE_RULES,
      reservations,
    });

    expect(res.available).toBe(false);
    expect(res.code).toBe('MAX_RESERVATIONS_PER_DAY');
  });

  it('Exemplo B: 20 + 10 = 30 pessoas rejeita +15 e aceita +10', () => {
    const reservations: ExistingReservation[] = [
      { id: '1', locationId: 'loc-a', partySize: 20, startMin: h(12), endMin: h(14), status: 'confirmed' },
      { id: '2', locationId: 'loc-a', partySize: 10, startMin: h(18), endMin: h(20), status: 'confirmed' },
    ];

    const rejected = evaluateSlotRules({
      startMin: h(14),
      durationMin: 120,
      partySize: 15,
      locationId: 'loc-a',
      locationMaxCapacity: 40,
      rules: BASE_RULES,
      reservations,
    });
    expect(rejected.available).toBe(false);
    expect(rejected.code).toBe('MAX_GUESTS_PER_DAY');
    expect(rejected.remainingGuests).toBe(10);

    const accepted = evaluateSlotRules({
      startMin: h(14),
      durationMin: 120,
      partySize: 10,
      locationId: 'loc-a',
      locationMaxCapacity: 40,
      rules: BASE_RULES,
      reservations,
    });
    expect(accepted.available).toBe(true);
    expect(accepted.code).toBe('OK');
  });

  it('Exemplo C: capacidade simultânea 40 rejeita 12h30 e aceita 14h', () => {
    const rules: RuleConfig = {
      ...BASE_RULES,
      enableMaxReservationsPerDay: false,
      enableMaxGuestsPerDay: false,
    };
    const reservations: ExistingReservation[] = [
      { id: '1', locationId: 'loc-a', partySize: 20, startMin: h(12), endMin: h(14), status: 'confirmed' },
      { id: '2', locationId: 'loc-a', partySize: 20, startMin: h(12), endMin: h(14), status: 'confirmed' },
    ];

    const rejected = evaluateSlotRules({
      startMin: h(12, 30),
      durationMin: 120,
      partySize: 2,
      locationId: 'loc-a',
      locationMaxCapacity: 40,
      rules,
      reservations,
    });
    expect(rejected.available).toBe(false);
    expect(rejected.code).toBe('MAX_CONCURRENT_GUESTS');

    const accepted = evaluateSlotRules({
      startMin: h(14),
      durationMin: 120,
      partySize: 20,
      locationId: 'loc-a',
      locationMaxCapacity: 40,
      rules,
      reservations,
    });
    expect(accepted.available).toBe(true);
  });

  it('Sweep-line não soma reservas sequenciais que não se sobrepõem', () => {
    const reservations: ExistingReservation[] = [
      { id: '1', locationId: 'loc-a', partySize: 20, startMin: h(12), endMin: h(13), status: 'confirmed' },
      { id: '2', locationId: 'loc-a', partySize: 20, startMin: h(13), endMin: h(14), status: 'confirmed' },
    ];

    expect(computePeakConcurrentGuests(reservations, h(12), h(14))).toBe(20);
  });

  it('Ignora reservas canceladas e pendentes expiradas, mas mantém pendentes válidas', () => {
    const nowMs = 1_000_000;
    const reservations: ExistingReservation[] = [
      { id: '1', locationId: 'loc-a', partySize: 20, startMin: h(12), endMin: h(14), status: 'cancelled' },
      {
        id: '2',
        locationId: 'loc-a',
        partySize: 20,
        startMin: h(12),
        endMin: h(14),
        status: 'pending',
        expiresAtMs: nowMs - 1000,
      },
      {
        id: '3',
        locationId: 'loc-a',
        partySize: 15,
        startMin: h(12),
        endMin: h(14),
        status: 'pending',
        expiresAtMs: nowMs + 60_000,
      },
    ];

    expect(computePeakConcurrentGuests(reservations, h(12), h(14), { nowMs })).toBe(15);
  });

  it('Exceção por data aumenta o limite diário de 40 para 60 sem afetar outras regras', () => {
    const reservations: ExistingReservation[] = [
      { id: '1', locationId: 'loc-a', partySize: 20, startMin: h(12), endMin: h(14), status: 'confirmed' },
      { id: '2', locationId: 'loc-a', partySize: 20, startMin: h(15), endMin: h(17), status: 'confirmed' },
    ];

    const res = evaluateSlotRules({
      startMin: h(18),
      durationMin: 120,
      partySize: 20,
      locationId: 'loc-a',
      locationMaxCapacity: 40,
      rules: BASE_RULES,
      globalException: { locationId: null, maxGuestsPerDay: 60 },
      reservations,
    });
    expect(res.available).toBe(true);

    const overPerRes = evaluateSlotRules({
      startMin: h(18),
      durationMin: 120,
      partySize: 21,
      locationId: 'loc-a',
      locationMaxCapacity: 40,
      rules: BASE_RULES,
      globalException: { locationId: null, maxGuestsPerDay: 60 },
      reservations,
    });
    expect(overPerRes.available).toBe(false);
    expect(overPerRes.code).toBe('MAX_GUESTS_PER_RESERVATION');
  });

  it('Bloqueio de localização impede apenas a localização bloqueada', () => {
    const blocked = evaluateSlotRules({
      startMin: h(12),
      durationMin: 120,
      partySize: 4,
      locationId: 'varanda',
      locationMaxCapacity: 20,
      rules: BASE_RULES,
      blocks: [{ locationId: 'varanda', startMin: null, endMin: null }],
      reservations: [],
    });
    expect(blocked.available).toBe(false);
    expect(blocked.code).toBe('BLOCKED');

    const otherLoc = evaluateSlotRules({
      startMin: h(12),
      durationMin: 120,
      partySize: 4,
      locationId: 'interna',
      locationMaxCapacity: 20,
      rules: BASE_RULES,
      blocks: [{ locationId: 'varanda', startMin: null, endMin: null }],
      reservations: [],
    });
    expect(otherLoc.available).toBe(true);
  });

  it('Respeita capacidade por localização quando ativada', () => {
    const res = evaluateSlotRules({
      startMin: h(12),
      durationMin: 120,
      partySize: 6,
      locationId: 'varanda',
      locationMaxCapacity: 15,
      rules: { ...BASE_RULES, enableLocationCapacity: true },
      reservations: [
        { id: '1', locationId: 'varanda', partySize: 10, startMin: h(12), endMin: h(14), status: 'confirmed' },
      ],
    });
    expect(res.available).toBe(false);
    expect(res.code).toBe('LOCATION_CAPACITY');
    expect(res.remainingGuests).toBe(5);
  });

  it('Respeita limite máximo de reservas por horário de início', () => {
    const res = evaluateSlotRules({
      startMin: h(12),
      durationMin: 120,
      partySize: 2,
      locationId: 'loc-a',
      locationMaxCapacity: 40,
      rules: {
        ...BASE_RULES,
        enableMaxReservationsPerDay: false,
        enableMaxReservationsPerSlot: true,
        maxReservationsPerSlot: 2,
      },
      reservations: [
        { id: '1', locationId: 'loc-a', partySize: 4, startMin: h(12), endMin: h(14), status: 'confirmed' },
        { id: '2', locationId: 'loc-a', partySize: 4, startMin: h(12), endMin: h(14), status: 'confirmed' },
      ],
    });
    expect(res.available).toBe(false);
    expect(res.code).toBe('MAX_RESERVATIONS_PER_SLOT');
  });

  it('Bloqueio parcial por horário afeta apenas intervalos sobrepostos', () => {
    const blocked = evaluateSlotRules({
      startMin: h(19),
      durationMin: 120,
      partySize: 2,
      locationId: 'loc-a',
      locationMaxCapacity: 40,
      rules: BASE_RULES,
      blocks: [{ locationId: null, startMin: h(18), endMin: h(20) }],
      reservations: [],
    });
    expect(blocked.available).toBe(false);
    expect(blocked.code).toBe('BLOCKED');

    const allowed = evaluateSlotRules({
      startMin: h(20),
      durationMin: 120,
      partySize: 2,
      locationId: 'loc-a',
      locationMaxCapacity: 40,
      rules: BASE_RULES,
      blocks: [{ locationId: null, startMin: h(18), endMin: h(20) }],
      reservations: [],
    });
    expect(allowed.available).toBe(true);
  });

  it('Edição exclui a própria reserva ao revalidar capacidade', () => {
    const res = evaluateSlotRules({
      startMin: h(12),
      durationMin: 120,
      partySize: 20,
      locationId: 'loc-a',
      locationMaxCapacity: 20,
      rules: { ...BASE_RULES, enableLocationCapacity: true },
      excludeReservationId: '1',
      reservations: [
        { id: '1', locationId: 'loc-a', partySize: 18, startMin: h(12), endMin: h(14), status: 'confirmed' },
      ],
    });
    expect(res.available).toBe(true);
  });
});

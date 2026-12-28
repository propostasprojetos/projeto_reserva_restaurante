export interface DayShift {
  localId: string;
  id?: string;
  day_of_week: number;
  open_time: string; // HH:MM
  close_time: string; // HH:MM
  slot_step_min: number | null;
  active: boolean;
}

export const WEEKDAYS = [
  { day: 1, short: 'Seg', label: 'Segunda-feira' },
  { day: 2, short: 'Ter', label: 'Terça-feira' },
  { day: 3, short: 'Qua', label: 'Quarta-feira' },
  { day: 4, short: 'Qui', label: 'Quinta-feira' },
  { day: 5, short: 'Sex', label: 'Sexta-feira' },
  { day: 6, short: 'Sáb', label: 'Sábado' },
  { day: 0, short: 'Dom', label: 'Domingo' },
] as const;

export function normalizeTimeHHMM(value: string): string {
  return value.slice(0, 5);
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = normalizeTimeHHMM(hhmm).split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function minutesToHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Gera a prévia dos horários iniciais disponíveis para um turno,
 * respeitando a duração padrão (a reserva precisa encerrar até close_time).
 */
export function previewShiftSlots(
  shift: Pick<DayShift, 'open_time' | 'close_time' | 'slot_step_min' | 'active'>,
  defaultStepMin: number,
  defaultDurationMin: number
): string[] {
  if (!shift.active) return [];
  const open = timeToMinutes(shift.open_time);
  const close = timeToMinutes(shift.close_time);
  const step = shift.slot_step_min && shift.slot_step_min >= 5 ? shift.slot_step_min : defaultStepMin;
  if (open >= close || step <= 0 || defaultDurationMin <= 0) return [];

  const slots: string[] = [];
  for (let current = open; current + defaultDurationMin <= close; current += step) {
    slots.push(minutesToHHMM(current));
    if (slots.length >= 60) break;
  }
  return slots;
}

/**
 * Valida todos os turnos ativos: abertura < fechamento e sem sobreposição no mesmo dia.
 */
export function validateShifts(shifts: DayShift[]): string | null {
  for (const shift of shifts) {
    if (!shift.active) continue;
    const open = timeToMinutes(shift.open_time);
    const close = timeToMinutes(shift.close_time);
    if (Number.isNaN(open) || Number.isNaN(close)) {
      return 'Preencha corretamente os horários de abertura e fechamento.';
    }
    if (open >= close) {
      const dayLabel = WEEKDAYS.find((w) => w.day === shift.day_of_week)?.label ?? 'Dia';
      return `${dayLabel}: o horário de abertura (${shift.open_time}) deve ser anterior ao fechamento (${shift.close_time}).`;
    }
    if (shift.slot_step_min !== null && (shift.slot_step_min < 5 || shift.slot_step_min > 240)) {
      return 'O intervalo personalizado entre horários deve ficar entre 5 e 240 minutos.';
    }
  }

  for (const { day, label } of WEEKDAYS) {
    const activeForDay = shifts
      .filter((s) => s.day_of_week === day && s.active)
      .sort((a, b) => timeToMinutes(a.open_time) - timeToMinutes(b.open_time));

    for (let i = 1; i < activeForDay.length; i++) {
      const prev = activeForDay[i - 1]!;
      const curr = activeForDay[i]!;
      if (timeToMinutes(curr.open_time) < timeToMinutes(prev.close_time)) {
        return `${label}: os turnos ${prev.open_time}–${prev.close_time} e ${curr.open_time}–${curr.close_time} se sobrepõem.`;
      }
    }
  }

  return null;
}

/**
 * Modelo sugerido para facilitar a configuração inicial (não é salvo automaticamente).
 */
export function buildSuggestedSchedule(): DayShift[] {
  const mk = (day_of_week: number, open_time: string, close_time: string): DayShift => ({
    localId: crypto.randomUUID(),
    day_of_week,
    open_time,
    close_time,
    slot_step_min: null,
    active: true,
  });

  return [
    mk(2, '11:00', '15:00'),
    mk(3, '11:00', '15:00'),
    mk(4, '11:00', '15:00'),
    mk(5, '11:00', '15:00'),
    mk(5, '18:00', '23:00'),
    mk(6, '11:00', '23:00'),
    mk(0, '11:00', '16:00'),
  ];
}

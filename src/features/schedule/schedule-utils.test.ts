import { describe, expect, it } from 'vitest';
import {
  previewShiftSlots,
  validateShifts,
  type DayShift,
} from '@/features/schedule/schedule-utils';

const baseShift: DayShift = {
  localId: '1',
  day_of_week: 5,
  open_time: '11:00',
  close_time: '15:00',
  slot_step_min: null,
  active: true,
};

describe('schedule-utils', () => {
  it('gera slots respeitando a duração padrão até o fechamento', () => {
    const slots = previewShiftSlots(baseShift, 30, 120);
    expect(slots).toEqual(['11:00', '11:30', '12:00', '12:30', '13:00']);
  });

  it('usa o intervalo personalizado do turno quando definido', () => {
    const slots = previewShiftSlots({ ...baseShift, slot_step_min: 60 }, 30, 120);
    expect(slots).toEqual(['11:00', '12:00', '13:00']);
  });

  it('não gera slots para turno pausado', () => {
    expect(previewShiftSlots({ ...baseShift, active: false }, 30, 120)).toEqual([]);
  });

  it('rejeita abertura maior ou igual ao fechamento', () => {
    const error = validateShifts([{ ...baseShift, open_time: '18:00', close_time: '18:00' }]);
    expect(error).toContain('anterior ao fechamento');
  });

  it('aceita dois turnos distintos no mesmo dia e rejeita sobreposição', () => {
    const ok = validateShifts([
      baseShift,
      { ...baseShift, localId: '2', open_time: '18:00', close_time: '23:00' },
    ]);
    expect(ok).toBeNull();

    const overlap = validateShifts([
      baseShift,
      { ...baseShift, localId: '2', open_time: '14:30', close_time: '23:00' },
    ]);
    expect(overlap).toContain('se sobrepõem');
  });
});

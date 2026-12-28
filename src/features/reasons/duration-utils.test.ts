import { describe, expect, it } from 'vitest';
import {
  formatDurationLabel,
  localDateTimeToIso,
  suggestRoundedDuration,
} from '@/features/reasons/duration-utils';

describe('duration-utils', () => {
  it('formata minutos em rótulos legíveis', () => {
    expect(formatDurationLabel(45)).toBe('45 min');
    expect(formatDurationLabel(120)).toBe('2h');
    expect(formatDurationLabel(210)).toBe('3h30');
    expect(formatDurationLabel(null)).toBe('—');
  });

  it('arredonda durações medidas para múltiplos de 15 min com limites seguros', () => {
    expect(suggestRoundedDuration(137)).toBe(135);
    expect(suggestRoundedDuration(205)).toBe(210);
    expect(suggestRoundedDuration(5)).toBe(15);
    expect(suggestRoundedDuration(900)).toBe(720);
  });

  it('converte data/hora local de São Paulo (UTC-3) corretamente para ISO UTC', () => {
    const iso = localDateTimeToIso('2026-12-28T14:00', 'America/Sao_Paulo');
    expect(iso).toBe('2026-12-28T17:00:00.000Z');
  });
});

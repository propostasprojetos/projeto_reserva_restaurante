import { describe, expect, it } from 'vitest';
import {
  escapeCsvCell,
  formatBrazilianPhone,
  formatDateBR,
  normalizeInternationalPhone,
} from '@/lib/formatters';

describe('formatters', () => {
  it('formata celular brasileiro com 11 dígitos e fixo com 10', () => {
    expect(formatBrazilianPhone('11987654321')).toBe('(11) 98765-4321');
    expect(formatBrazilianPhone('3133334444')).toBe('(31) 3333-4444');
    expect(formatBrazilianPhone('119876')).toBe('(11) 9876');
  });

  it('normaliza telefone para formato internacional com DDI 55', () => {
    expect(normalizeInternationalPhone('(11) 98765-4321')).toBe('5511987654321');
    expect(normalizeInternationalPhone('+55 31 99999-8888')).toBe('5531999998888');
    expect(normalizeInternationalPhone('')).toBe('');
  });

  it('formata data ISO em pt-BR sem deslocamento de fuso', () => {
    expect(formatDateBR('2026-12-28')).toBe('28/12/2026');
    expect(formatDateBR('2026-01-05')).toBe('05/01/2026');
  });

  it('escapa células CSV e neutraliza formula injection', () => {
    expect(escapeCsvCell('Maria "Silva"')).toBe('"Maria ""Silva"""');
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"');
    expect(escapeCsvCell('+5511999999999')).toBe('"\'+5511999999999"');
    expect(escapeCsvCell('@cmd')).toBe('"\'@cmd"');
    expect(escapeCsvCell(null)).toBe('""');
  });
});

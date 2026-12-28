/**
 * Formata telefone brasileiro para exibição: (11) 99999-9999 ou (11) 3333-4444.
 */
export function formatBrazilianPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/**
 * Normaliza telefone para formato internacional (somente dígitos, com DDI padrão 55).
 */
export function normalizeInternationalPhone(value: string, defaultCountryCode = '55'): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) {
    return `${defaultCountryCode}${digits}`;
  }
  return digits;
}

/**
 * Formata data ISO (YYYY-MM-DD) para pt-BR (DD/MM/YYYY) sem risco de deslocamento por fuso.
 */
export function formatDateBR(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

/**
 * Escapa valores para exportação CSV segura (incluindo proteção contra formula injection).
 */
export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const sanitized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

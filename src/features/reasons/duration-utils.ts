/**
 * Formata minutos em texto legível para restaurante (ex.: 90 -> "1h30", 120 -> "2h", 45 -> "45 min").
 */
export function formatDurationLabel(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, '0')}`;
}

/**
 * Arredonda uma duração medida para o múltiplo de 15 minutos mais próximo (entre 15 e 720 min),
 * ideal para sugerir uma nova duração padrão sem valores quebrados como 137 min.
 */
export function suggestRoundedDuration(minutes: number): number {
  const rounded = Math.round(minutes / 15) * 15;
  return Math.max(15, Math.min(720, rounded));
}

/**
 * Converte timestamp ISO para valor aceito por <input type="datetime-local">
 * no fuso horário do restaurante.
 */
export function toDateTimeLocalValue(iso: string, timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(iso));

    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
    const hour = get('hour') === '24' ? '00' : get('hour');
    return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
  } catch {
    return iso.slice(0, 16);
  }
}

/**
 * Converte um valor HH:MM + data YYYY-MM-DD (no fuso do restaurante) para Date ISO aproximado
 * usando offset dinâmico do fuso.
 */
export function localDateTimeToIso(dateLocalValue: string, timezone: string): string | null {
  if (!dateLocalValue || !dateLocalValue.includes('T')) return null;
  const [datePart, timePart] = dateLocalValue.split('T');
  if (!datePart || !timePart) return null;

  // Calcula o offset do timezone na data informada via Intl
  const probeUtc = new Date(`${datePart}T${timePart.slice(0, 5)}:00Z`);
  if (Number.isNaN(probeUtc.getTime())) return null;

  const tzParts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    timeZoneName: 'shortOffset',
  }).formatToParts(probeUtc);

  const offsetText = tzParts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const match = offsetText.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  if (!match) return probeUtc.toISOString();

  const sign = match[1] === '-' ? '-' : '+';
  const hh = String(match[2] ?? '0').padStart(2, '0');
  const mm = String(match[3] ?? '0').padStart(2, '0');
  return new Date(`${datePart}T${timePart.slice(0, 5)}:00${sign}${hh}:${mm}`).toISOString();
}

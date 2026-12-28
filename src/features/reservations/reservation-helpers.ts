export function formatTimeInTimezone(isoTimestamp: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(isoTimestamp));
  } catch {
    return isoTimestamp.slice(11, 16);
  }
}

export function formatDateTimeInTimezone(isoTimestamp: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: timezone,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(isoTimestamp));
  } catch {
    return isoTimestamp;
  }
}

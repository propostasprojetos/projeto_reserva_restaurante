import { normalizeInternationalPhone } from './formatters';

export interface ReservationWhatsAppData {
  protocol: string;
  customerName: string;
  dateLabel: string;
  timeLabel: string;
  partySize: number;
  locationName: string;
  statusLabel: string;
}

/**
 * Gera link `https://wa.me/...` com mensagem preenchida.
 * Importante: este link apenas abre a conversa no WhatsApp — não realiza envio automático.
 */
export function buildWhatsAppLink(phone: string, message: string): string | null {
  const normalized = normalizeInternationalPhone(phone);
  if (normalized.length < 10) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildReservationWhatsAppMessage(
  data: ReservationWhatsAppData,
  template?: string | null
): string {
  const defaultTemplate = [
    'Olá! Gostaria de falar sobre a minha reserva:',
    '• Protocolo: {{protocolo}}',
    '• Nome: {{nome}}',
    '• Data: {{data}}',
    '• Horário: {{horario}}',
    '• Pessoas: {{pessoas}}',
    '• Localização: {{localizacao}}',
    '• Status: {{status}}',
  ].join('\n');

  const source = template?.trim() ? template : defaultTemplate;
  return source
    .replaceAll('{{protocolo}}', data.protocol)
    .replaceAll('{{nome}}', data.customerName)
    .replaceAll('{{data}}', data.dateLabel)
    .replaceAll('{{horario}}', data.timeLabel)
    .replaceAll('{{pessoas}}', String(data.partySize))
    .replaceAll('{{localizacao}}', data.locationName)
    .replaceAll('{{status}}', data.statusLabel);
}

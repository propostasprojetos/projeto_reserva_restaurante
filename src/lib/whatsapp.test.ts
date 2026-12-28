import { describe, expect, it } from 'vitest';
import {
  buildReservationWhatsAppMessage,
  buildWhatsAppLink,
} from '@/lib/whatsapp';

describe('whatsapp', () => {
  it('gera link wa.me com número internacional e texto codificado', () => {
    const url = buildWhatsAppLink('(31) 99999-8888', 'Olá, reserva RSV-123!');
    expect(url).toBe('https://wa.me/5531999998888?text=Ol%C3%A1%2C%20reserva%20RSV-123!');
  });

  it('retorna null para telefone inválido', () => {
    expect(buildWhatsAppLink('1234', 'Teste')).toBeNull();
    expect(buildWhatsAppLink('', 'Teste')).toBeNull();
  });

  it('preenche placeholders no modelo padrão e em template personalizado', () => {
    const data = {
      protocol: 'RSV-20261228-ABC123',
      customerName: 'Ana Costa',
      dateLabel: '28/12/2026',
      timeLabel: '20:00',
      partySize: 4,
      locationName: 'Varanda',
      statusLabel: 'Confirmada',
    };

    const defaultMsg = buildReservationWhatsAppMessage(data);
    expect(defaultMsg).toContain('RSV-20261228-ABC123');
    expect(defaultMsg).toContain('Ana Costa');
    expect(defaultMsg).toContain('Varanda');
    expect(defaultMsg).toContain('Confirmada');

    const customMsg = buildReservationWhatsAppMessage(
      data,
      'Reserva {{protocolo}} para {{pessoas}} pessoas ({{status}}).'
    );
    expect(customMsg).toBe('Reserva RSV-20261228-ABC123 para 4 pessoas (Confirmada).');
  });
});

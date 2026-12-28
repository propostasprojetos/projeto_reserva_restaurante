import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  MapPin,
  MessageCircle,
  RotateCcw,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ReservationStatusBadge } from '@/components/shared/status-badge';
import type { CompletedReservationSummary } from '@/features/booking/reservation-form-card';
import { RESERVATION_STATUS_META } from '@/lib/constants';
import { formatDateBR } from '@/lib/formatters';
import { buildReservationWhatsAppMessage, buildWhatsAppLink } from '@/lib/whatsapp';

interface BookingSuccessCardProps {
  summary: CompletedReservationSummary;
  restaurantName: string;
  whatsappNumber: string | null;
  timezone: string;
  onNewReservation: () => void;
}

export function BookingSuccessCard({
  summary,
  restaurantName,
  whatsappNumber,
  timezone,
  onNewReservation,
}: BookingSuccessCardProps) {
  const statusLabel = RESERVATION_STATUS_META[summary.status].label;

  const whatsappMessage = buildReservationWhatsAppMessage({
    protocol: summary.protocol,
    customerName: summary.customerName,
    dateLabel: formatDateBR(summary.date),
    timeLabel: summary.time,
    partySize: summary.partySize,
    locationName: summary.locationName,
    statusLabel,
  });

  const whatsappUrl = whatsappNumber ? buildWhatsAppLink(whatsappNumber, whatsappMessage) : null;

  const expiresLabel = (() => {
    if (summary.status !== 'pending' || !summary.expiresAt) return null;
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        timeZone: timezone,
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(summary.expiresAt));
    } catch {
      return null;
    }
  })();

  const copyProtocol = async () => {
    try {
      await navigator.clipboard.writeText(summary.protocol);
      toast.success('Protocolo copiado!');
    } catch {
      toast.info(`Seu protocolo é: ${summary.protocol}`);
    }
  };

  return (
    <Card className="mx-auto max-w-2xl border-available-border shadow-sm">
      <CardHeader className="items-center text-center pb-4">
        <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-available-bg text-available-text border border-available-border">
          <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
        </div>
        <CardTitle className="font-serif text-2xl sm:text-3xl">
          {summary.status === 'confirmed'
            ? 'Reserva confirmada!'
            : 'Solicitação recebida com sucesso!'}
        </CardTitle>
        <CardDescription className="max-w-md">
          {summary.status === 'confirmed'
            ? `Sua mesa no ${restaurantName} está garantida. Guarde seu protocolo para referência.`
            : `Sua vaga está reservada provisoriamente no ${restaurantName} aguardando aprovação da equipe.`}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Protocolo em destaque */}
        <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:flex-row">
          <div className="text-center sm:text-left">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              Número do protocolo
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tracking-wider text-primary">
              {summary.protocol}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => void copyProtocol()}>
            <Copy className="h-4 w-4" aria-hidden="true" />
            Copiar protocolo
          </Button>
        </div>

        {/* Detalhes da reserva */}
        <div className="grid gap-3 rounded-2xl border border-border bg-background p-4 sm:grid-cols-2">
          <div className="flex items-center gap-3">
            <CalendarDays className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[11px] text-muted-foreground">Data</p>
              <p className="text-sm font-semibold text-foreground">{formatDateBR(summary.date)}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Clock className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[11px] text-muted-foreground">Horário</p>
              <p className="text-sm font-semibold text-foreground">{summary.time}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Users className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[11px] text-muted-foreground">Quantidade de pessoas</p>
              <p className="text-sm font-semibold text-foreground">
                {summary.partySize} pessoa(s)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <MapPin className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[11px] text-muted-foreground">Localização</p>
              <p className="text-sm font-semibold text-foreground">{summary.locationName}</p>
            </div>
          </div>

          {summary.reasonName && (
            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 mt-1 text-xs">
              <span className="text-muted-foreground">Ocasião / motivo</span>
              <span className="font-semibold text-foreground">{summary.reasonName}</span>
            </div>
          )}

          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 mt-1">
            <span className="text-xs text-muted-foreground">Status atual</span>
            <ReservationStatusBadge status={summary.status} />
          </div>
        </div>

        {expiresLabel && (
          <p className="rounded-xl border border-low-border bg-low-bg px-4 py-3 text-xs leading-relaxed text-low-text">
            Prazo provisório para confirmação do restaurante: até <strong>{expiresLabel}</strong>.
            Se preferir agilizar, entre em contato pelo WhatsApp abaixo.
          </p>
        )}

        {/* Ações */}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          {whatsappUrl && (
            <Button asChild size="lg" variant="accent">
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Abrir conversa no WhatsApp
              </a>
            </Button>
          )}
          <Button type="button" size="lg" variant="outline" onClick={onNewReservation}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Fazer nova reserva
          </Button>
        </div>

        {whatsappUrl && (
          <p className="text-center text-[11px] text-muted-foreground">
            O botão do WhatsApp abre uma conversa com os dados da reserva preenchidos; a mensagem é
            enviada apenas quando você confirmar no aplicativo.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

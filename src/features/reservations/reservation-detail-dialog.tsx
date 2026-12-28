import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  History,
  Loader2,
  LogIn,
  LogOut,
  MessageCircle,
  Timer,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FieldLabel } from '@/components/shared/help-tip';
import { ReservationStatusBadge } from '@/components/shared/status-badge';
import { LoadingState } from '@/components/shared/state-views';
import {
  formatDurationLabel,
  localDateTimeToIso,
  toDateTimeLocalValue,
} from '@/features/reasons/duration-utils';
import {
  formatDateTimeInTimezone,
  formatTimeInTimezone,
} from '@/features/reservations/reservation-helpers';
import { useReservationHistory } from '@/features/reservations/use-reservations';
import { RESERVATION_STATUS_META } from '@/lib/constants';
import type { ReservationRow, ReservationStatus } from '@/lib/database.types';
import { formatDateBR } from '@/lib/formatters';
import { requireSupabase } from '@/lib/supabase';
import { buildReservationWhatsAppMessage, buildWhatsAppLink } from '@/lib/whatsapp';

interface ReservationDetailDialogProps {
  reservation: ReservationRow | null;
  locationName: string;
  reasonName?: string | null;
  tableCode?: string;
  timezone: string;
  whatsappTemplate?: string | null;
  onClose: () => void;
  onApprove: (res: ReservationRow) => Promise<void>;
  onChangeStatus: (
    res: ReservationRow,
    status: ReservationStatus,
    reason?: string
  ) => Promise<void>;
  onUpdated: (updatedPatch: Partial<ReservationRow>) => Promise<void>;
  onEdit: (res: ReservationRow) => void;
}

export function ReservationDetailDialog({
  reservation,
  locationName,
  reasonName,
  tableCode,
  timezone,
  whatsappTemplate,
  onClose,
  onApprove,
  onChangeStatus,
  onUpdated,
  onEdit,
}: ReservationDetailDialogProps) {
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [showManualStay, setShowManualStay] = useState(false);
  const [manualIn, setManualIn] = useState('');
  const [manualOut, setManualOut] = useState('');
  const [busy, setBusy] = useState(false);

  const historyQuery = useReservationHistory(reservation?.id ?? null);

  useEffect(() => {
    if (!reservation) return;
    setManualIn(
      toDateTimeLocalValue(reservation.checked_in_at ?? reservation.start_at, timezone)
    );
    setManualOut(
      toDateTimeLocalValue(reservation.checked_out_at ?? new Date().toISOString(), timezone)
    );
    setShowManualStay(false);
  }, [reservation, timezone]);

  if (!reservation) return null;

  const timeLabel = formatTimeInTimezone(reservation.start_at, timezone);
  const endTimeLabel = formatTimeInTimezone(reservation.end_at, timezone);
  const statusLabel = RESERVATION_STATUS_META[reservation.status].label;

  const waUrl = buildWhatsAppLink(
    reservation.customer_phone,
    buildReservationWhatsAppMessage(
      {
        protocol: reservation.protocol,
        customerName: reservation.customer_name,
        dateLabel: formatDateBR(reservation.reservation_date),
        timeLabel,
        partySize: reservation.party_size,
        locationName,
        statusLabel,
      },
      whatsappTemplate
    )
  );

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      setShowCancelBox(false);
      setCancelReason('');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckInNow = async () => {
    await runAction(async () => {
      const sb = requireSupabase();
      const { data, error } = await sb.rpc('admin_record_checkin', {
        p_reservation_id: reservation.id,
      });
      if (error || !data?.ok) {
        toast.error(data?.message ?? 'Erro ao registrar chegada.');
        return;
      }
      toast.success('Chegada registrada!');
      await onUpdated({ checked_in_at: data.checked_in_at ?? new Date().toISOString() });
    });
  };

  const handleCheckOutNow = async () => {
    await runAction(async () => {
      const sb = requireSupabase();
      const { data, error } = await sb.rpc('admin_record_checkout', {
        p_reservation_id: reservation.id,
      });
      if (error || !data?.ok) {
        toast.error(data?.message ?? 'Erro ao registrar saída.');
        return;
      }
      toast.success(
        `Saída registrada! Permanência real: ${formatDurationLabel(data.actual_duration_min)}.`
      );
      await onUpdated({
        checked_in_at: data.checked_in_at ?? reservation.checked_in_at,
        checked_out_at: data.checked_out_at ?? new Date().toISOString(),
        actual_duration_min: data.actual_duration_min ?? null,
        status: data.status ?? reservation.status,
      });
    });
  };

  const handleSaveManualStay = async () => {
    const inIso = localDateTimeToIso(manualIn, timezone);
    const outIso = localDateTimeToIso(manualOut, timezone);
    if (!inIso || !outIso) {
      toast.error('Informe horários válidos de chegada e saída.');
      return;
    }

    await runAction(async () => {
      const sb = requireSupabase();
      const { data, error } = await sb.rpc('admin_record_checkout', {
        p_reservation_id: reservation.id,
        p_checked_in_at: inIso,
        p_checked_out_at: outIso,
      });
      if (error || !data?.ok) {
        toast.error(data?.message ?? 'Erro ao salvar horários reais.');
        return;
      }
      toast.success(
        `Permanência registrada: ${data.actual_duration_min} min (${formatDurationLabel(data.actual_duration_min)}).`
      );
      setShowManualStay(false);
      await onUpdated({
        checked_in_at: data.checked_in_at ?? inIso,
        checked_out_at: data.checked_out_at ?? outIso,
        actual_duration_min: data.actual_duration_min ?? null,
        status: data.status ?? reservation.status,
      });
    });
  };

  return (
    <Dialog
      open={Boolean(reservation)}
      onOpenChange={(open) => {
        if (!open) {
          setShowCancelBox(false);
          setCancelReason('');
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="font-mono text-lg">{reservation.protocol}</DialogTitle>
            <ReservationStatusBadge status={reservation.status} />
          </div>
          <DialogDescription>
            Criada em {formatDateTimeInTimezone(reservation.created_at, timezone)} • Origem:{' '}
            {reservation.source === 'public' ? 'Portal público' : 'Painel admin'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* Dados principais */}
          <div className="grid gap-3 rounded-2xl border border-border bg-background p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-[11px] text-muted-foreground">Cliente</p>
              <p className="font-semibold">{reservation.customer_name}</p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Telefone / WhatsApp</p>
              <p className="font-medium">{reservation.customer_phone}</p>
            </div>
            {reservation.customer_email && (
              <div className="sm:col-span-2">
                <p className="text-[11px] text-muted-foreground">E-mail</p>
                <p className="font-medium">{reservation.customer_email}</p>
              </div>
            )}
            <div>
              <p className="text-[11px] text-muted-foreground">Data e horário previsto</p>
              <p className="font-semibold">
                {formatDateBR(reservation.reservation_date)} • {timeLabel}–{endTimeLabel} (
                {formatDurationLabel(reservation.duration_min)})
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Pessoas / Localização</p>
              <p className="font-semibold">
                {reservation.party_size} pess. • {locationName}
                {tableCode ? ` (Mesa ${tableCode})` : ''}
              </p>
            </div>
            {reasonName && (
              <div className="sm:col-span-2">
                <p className="text-[11px] text-muted-foreground">Motivo / ocasião</p>
                <p className="font-semibold text-primary">{reasonName}</p>
              </div>
            )}
            {reservation.notes && (
              <div className="sm:col-span-2 border-t border-border pt-2">
                <p className="text-[11px] text-muted-foreground">Observações</p>
                <p className="text-xs leading-relaxed">{reservation.notes}</p>
              </div>
            )}
            {reservation.cancellation_reason && (
              <div className="sm:col-span-2 border-t border-border pt-2">
                <p className="text-[11px] text-full-text">Motivo do cancelamento</p>
                <p className="text-xs">{reservation.cancellation_reason}</p>
              </div>
            )}
            {reservation.status === 'pending' && reservation.expires_at && (
              <div className="sm:col-span-2 flex items-center gap-2 rounded-lg bg-low-bg px-3 py-2 text-xs text-low-text border border-low-border">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Prazo provisório até{' '}
                  <strong>{formatDateTimeInTimezone(reservation.expires_at, timezone)}</strong>
                </span>
              </div>
            )}
          </div>

          {/* Chegada e Saída Real (alimenta o cálculo inteligente de duração) */}
          {reservation.status !== 'cancelled' && reservation.status !== 'expired' && (
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <Timer className="h-4 w-4" aria-hidden="true" />
                  Tempo real de permanência (alimenta a média inteligente)
                </div>
                <button
                  type="button"
                  onClick={() => setShowManualStay((v) => !v)}
                  className="text-[11px] font-medium text-primary underline underline-offset-2 cursor-pointer"
                >
                  {showManualStay ? 'Ocultar ajuste manual' : 'Informar horários manualmente'}
                </button>
              </div>

              <div className="grid gap-2 text-xs sm:grid-cols-3">
                <div className="rounded-xl bg-card border border-border px-3 py-2">
                  <p className="text-[10px] text-muted-foreground">Chegada real</p>
                  <p className="font-semibold">
                    {reservation.checked_in_at
                      ? formatTimeInTimezone(reservation.checked_in_at, timezone)
                      : 'Não registrada'}
                  </p>
                </div>
                <div className="rounded-xl bg-card border border-border px-3 py-2">
                  <p className="text-[10px] text-muted-foreground">Saída real</p>
                  <p className="font-semibold">
                    {reservation.checked_out_at
                      ? formatTimeInTimezone(reservation.checked_out_at, timezone)
                      : 'Não registrada'}
                  </p>
                </div>
                <div className="rounded-xl bg-card border border-border px-3 py-2">
                  <p className="text-[10px] text-muted-foreground">Duração medida</p>
                  <p className="font-semibold text-primary">
                    {reservation.actual_duration_min
                      ? `${reservation.actual_duration_min} min (${formatDurationLabel(reservation.actual_duration_min)})`
                      : '—'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {!reservation.checked_in_at && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void handleCheckInNow()}
                    className="bg-card"
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    Registrar chegada agora
                  </Button>
                )}
                {!reservation.checked_out_at && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleCheckOutNow()}
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Registrar saída agora
                  </Button>
                )}
              </div>

              {showManualStay && (
                <div className="grid gap-3 pt-2 border-t border-primary/15 sm:grid-cols-2">
                  <div className="space-y-1">
                    <FieldLabel
                      htmlFor="manual-in"
                      className="text-xs"
                      tip="Horário real em que o grupo chegou ao restaurante (ex.: 14:00)."
                    >
                      Chegada real
                    </FieldLabel>
                    <Input
                      id="manual-in"
                      type="datetime-local"
                      value={manualIn}
                      onChange={(e) => setManualIn(e.target.value)}
                      className="bg-card text-xs h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <FieldLabel
                      htmlFor="manual-out"
                      className="text-xs"
                      tip="Horário real em que o grupo deixou a mesa (ex.: 17:30)."
                      tipAlign="right"
                    >
                      Saída real
                    </FieldLabel>
                    <Input
                      id="manual-out"
                      type="datetime-local"
                      value={manualOut}
                      onChange={(e) => setManualOut(e.target.value)}
                      className="bg-card text-xs h-9"
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleSaveManualStay()}
                    >
                      Salvar permanência real
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Ações rápidas */}
          <div className="flex flex-wrap gap-2">
            {reservation.status === 'pending' && (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void runAction(() => onApprove(reservation))}
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Aprovar (revalidar)
              </Button>
            )}

            {reservation.status === 'confirmed' && (
              <>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => void runAction(() => onChangeStatus(reservation, 'completed'))}
                >
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Compareceu
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void runAction(() => onChangeStatus(reservation, 'no_show'))}
                >
                  <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                  Não compareceu
                </Button>
              </>
            )}

            {(reservation.status === 'pending' || reservation.status === 'confirmed') && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    onClose();
                    onEdit(reservation);
                  }}
                >
                  Editar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => setShowCancelBox((v) => !v)}
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancelar
                </Button>
              </>
            )}

            {waUrl && (
              <Button asChild type="button" size="sm" variant="accent">
                <a href={waUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  WhatsApp
                </a>
              </Button>
            )}
          </div>

          {showCancelBox && (
            <div className="rounded-xl border border-full-border bg-full-bg p-3.5 space-y-2.5">
              <Label htmlFor="cancel-reason" className="text-xs text-full-text">
                Motivo do cancelamento (opcional)
              </Label>
              <Input
                id="cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Ex.: solicitação do cliente..."
                className="bg-card"
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowCancelBox(false)}
                  className="bg-card"
                >
                  Voltar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  onClick={() =>
                    void runAction(() =>
                      onChangeStatus(reservation, 'cancelled', cancelReason.trim() || undefined)
                    )
                  }
                >
                  Confirmar cancelamento
                </Button>
              </div>
            </div>
          )}

          {/* Histórico */}
          <div className="space-y-2.5 border-t border-border pt-4">
            <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Histórico de alterações
            </h4>
            {historyQuery.isLoading ? (
              <LoadingState label="Carregando histórico..." />
            ) : (historyQuery.data ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">Nenhum registro no histórico.</p>
            ) : (
              <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {(historyQuery.data ?? []).map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {item.previous_status
                          ? `${item.previous_status} → ${item.new_status}`
                          : item.new_status}
                      </span>
                      <span>{formatDateTimeInTimezone(item.created_at, timezone)}</span>
                    </div>
                    {item.change_summary && (
                      <p className="mt-1 text-muted-foreground">{item.change_summary}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

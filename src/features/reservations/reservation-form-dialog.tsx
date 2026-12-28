import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FieldLabel } from '@/components/shared/help-tip';
import { Button } from '@/components/ui/button';
import type {
  LocationRow,
  ReservationReasonRow,
  ReservationRow,
  TableRow,
} from '@/lib/database.types';
import { formatDurationLabel } from '@/features/reasons/duration-utils';
import { formatBrazilianPhone } from '@/lib/formatters';
import { requireSupabase } from '@/lib/supabase';
import { getTodayIsoInTimezone } from '@/features/booking/availability-calendar';
import { formatTimeInTimezone } from '@/features/reservations/reservation-helpers';

const adminResSchema = z.object({
  reservation_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida.'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Informe um horário válido (HH:MM).'),
  party_size: z.coerce.number().int().min(1, 'Mínimo 1 pessoa.').max(200),
  duration_min: z.coerce.number().int().min(15, 'Mínimo 15 min.').max(720),
  location_id: z.string().uuid('Selecione uma localização.'),
  table_id: z.string().optional().or(z.literal('')),
  reason_id: z.string().optional().or(z.literal('')),
  status: z.enum(['confirmed', 'pending']),
  customer_name: z.string().trim().min(2, 'Informe o nome do cliente.').max(120),
  customer_phone: z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, '').length >= 10, 'Informe um telefone válido.'),
  customer_email: z.string().trim().email('E-mail inválido.').optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

type AdminResFormValues = z.infer<typeof adminResSchema>;

interface ReservationFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantId: string;
  timezone: string;
  defaultDurationMin: number;
  locations: LocationRow[];
  tables: TableRow[];
  reasons?: ReservationReasonRow[];
  editingReservation: ReservationRow | null;
  defaultDate?: string;
  onSaved: () => Promise<void>;
}

export function ReservationFormDialog({
  open,
  onOpenChange,
  restaurantId,
  timezone,
  defaultDurationMin,
  locations,
  tables,
  reasons = [],
  editingReservation,
  defaultDate,
  onSaved,
}: ReservationFormDialogProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const activeLocations = locations.filter((l) => l.status === 'active');
  const activeReasons = reasons.filter((r) => r.status === 'active');

  const form = useForm<AdminResFormValues>({
    resolver: zodResolver(adminResSchema),
    defaultValues: {
      reservation_date: defaultDate ?? getTodayIsoInTimezone(timezone),
      time: '19:00',
      party_size: 2,
      duration_min: defaultDurationMin,
      location_id: activeLocations[0]?.id ?? '',
      table_id: '',
      reason_id: '',
      status: 'confirmed',
      customer_name: '',
      customer_phone: '',
      customer_email: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    if (editingReservation) {
      form.reset({
        reservation_date: editingReservation.reservation_date,
        time: formatTimeInTimezone(editingReservation.start_at, timezone),
        party_size: editingReservation.party_size,
        duration_min: editingReservation.duration_min,
        location_id: editingReservation.location_id,
        table_id: editingReservation.table_id ?? '',
        reason_id: editingReservation.reason_id ?? '',
        status: editingReservation.status === 'pending' ? 'pending' : 'confirmed',
        customer_name: editingReservation.customer_name,
        customer_phone: editingReservation.customer_phone,
        customer_email: editingReservation.customer_email ?? '',
        notes: editingReservation.notes ?? '',
      });
    } else {
      form.reset({
        reservation_date: defaultDate ?? getTodayIsoInTimezone(timezone),
        time: '19:00',
        party_size: 2,
        duration_min: defaultDurationMin,
        location_id: activeLocations[0]?.id ?? '',
        table_id: '',
        reason_id: '',
        status: 'confirmed',
        customer_name: '',
        customer_phone: '',
        customer_email: '',
        notes: '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingReservation, defaultDate, defaultDurationMin, timezone]);

  const watchedLocationId = form.watch('location_id');
  const locationTables = tables.filter(
    (t) => t.location_id === watchedLocationId && t.status === 'active'
  );

  const onSubmit = async (values: AdminResFormValues) => {
    setServerError(null);
    const sb = requireSupabase();

    if (editingReservation) {
      const { data, error } = await sb.rpc('admin_update_reservation', {
        p_reservation_id: editingReservation.id,
        p_date: values.reservation_date,
        p_time: values.time,
        p_party_size: values.party_size,
        p_location_id: values.location_id,
        p_customer_name: values.customer_name,
        p_customer_phone: values.customer_phone,
        p_customer_email: values.customer_email || null,
        p_notes: values.notes || null,
        p_duration_min: values.duration_min,
        p_table_id: values.table_id || null,
        p_reason_id: values.reason_id || null,
      });

      if (error) {
        setServerError('Erro ao atualizar reserva.');
        return;
      }
      if (!data?.ok) {
        setServerError(data?.message ?? 'A reserva não pôde ser atualizada.');
        return;
      }
      toast.success('Reserva atualizada e revalidada com sucesso.');
    } else {
      const { data, error } = await sb.rpc('admin_create_reservation', {
        p_restaurant_id: restaurantId,
        p_date: values.reservation_date,
        p_time: values.time,
        p_party_size: values.party_size,
        p_location_id: values.location_id,
        p_customer_name: values.customer_name,
        p_customer_phone: values.customer_phone,
        p_customer_email: values.customer_email || null,
        p_notes: values.notes || null,
        p_duration_min: values.duration_min,
        p_table_id: values.table_id || null,
        p_status: values.status,
        p_reason_id: values.reason_id || null,
      });

      if (error) {
        setServerError('Erro ao criar reserva manual.');
        return;
      }
      if (!data?.ok) {
        setServerError(data?.message ?? 'Não foi possível criar a reserva neste horário.');
        return;
      }
      toast.success(`Reserva criada! Protocolo: ${data.protocol ?? ''}`);
    }

    await onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {editingReservation
              ? `Editar reserva ${editingReservation.protocol}`
              : 'Nova reserva manual'}
          </DialogTitle>
          <DialogDescription>
            Todas as regras de capacidade, bloqueios e horários são validadas pelo backend sob
            controle de concorrência.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
          className="space-y-4"
          noValidate
        >
          {serverError && (
            <div
              role="alert"
              className="rounded-xl border border-full-border bg-full-bg p-3 text-xs font-medium text-full-text"
            >
              {serverError}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="adm-res-date"
                tip="Data da reserva no fuso horário do restaurante."
              >
                Data *
              </FieldLabel>
              <Input id="adm-res-date" type="date" {...form.register('reservation_date')} />
              {form.formState.errors.reservation_date && (
                <p className="text-xs text-full-text">
                  {form.formState.errors.reservation_date.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="adm-res-time"
                tip="Horário de chegada do grupo. Precisa estar dentro de um turno ativo."
                tipAlign="right"
              >
                Horário *
              </FieldLabel>
              <Input id="adm-res-time" type="time" {...form.register('time')} />
              {form.formState.errors.time && (
                <p className="text-xs text-full-text">{form.formState.errors.time.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="adm-res-party"
                tip="Total de pessoas da reserva. Validado contra os limites diário, simultâneo e por reserva."
              >
                Pessoas *
              </FieldLabel>
              <Input id="adm-res-party" type="number" min={1} {...form.register('party_size')} />
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="adm-res-dur"
                tip="Tempo previsto de permanência (em minutos). Usado para calcular a capacidade simultânea."
                tipAlign="right"
              >
                Duração (min) *
              </FieldLabel>
              <Input id="adm-res-dur" type="number" min={15} {...form.register('duration_min')} />
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="adm-res-loc"
                tip="Ambiente escolhido para esta reserva (somente localizações ativas)."
              >
                Localização *
              </FieldLabel>
              <select
                id="adm-res-loc"
                className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...form.register('location_id')}
              >
                <option value="">Selecione...</option>
                {activeLocations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} (cap. {loc.max_capacity})
                  </option>
                ))}
              </select>
              {form.formState.errors.location_id && (
                <p className="text-xs text-full-text">
                  {form.formState.errors.location_id.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="adm-res-table"
                tip="Opcional no Modo A. No Modo B, o sistema aloca uma mesa automaticamente se deixar em branco."
                tipAlign="right"
              >
                Mesa (opcional / Modo B)
              </FieldLabel>
              <select
                id="adm-res-table"
                className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...form.register('table_id')}
              >
                <option value="">Automático / não especificada</option>
                {locationTables.map((t) => (
                  <option key={t.id} value={t.id}>
                    Mesa {t.code} ({t.min_seats}–{t.seats} lug.)
                  </option>
                ))}
              </select>
            </div>

            {activeReasons.length > 0 && (
              <div className="space-y-1.5 sm:col-span-2">
                <FieldLabel
                  htmlFor="adm-res-reason"
                  tip="Motivo opcional da reserva. Se possuir duração estimada própria, o campo Duração é atualizado automaticamente."
                >
                  Motivo / ocasião (opcional)
                </FieldLabel>
                <select
                  id="adm-res-reason"
                  className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...form.register('reason_id', {
                    onChange: (e) => {
                      const chosen = activeReasons.find((r) => r.id === e.target.value);
                      if (chosen?.suggested_duration_min) {
                        form.setValue('duration_min', chosen.suggested_duration_min);
                      }
                    },
                  })}
                >
                  <option value="">Não informado</option>
                  {activeReasons.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                      {r.suggested_duration_min
                        ? ` (${formatDurationLabel(r.suggested_duration_min)})`
                        : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!editingReservation && (
              <div className="space-y-1.5 sm:col-span-2">
                <FieldLabel
                  htmlFor="adm-res-status"
                  tip="Confirmada ocupa vaga definitivamente. Pendente aguarda aprovação e respeita o prazo de expiração configurado."
                >
                  Status inicial
                </FieldLabel>
                <select
                  id="adm-res-status"
                  className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...form.register('status')}
                >
                  <option value="confirmed">Confirmada</option>
                  <option value="pending">Pendente (aguardando aprovação)</option>
                </select>
              </div>
            )}

            <div className="space-y-1.5 sm:col-span-2">
              <FieldLabel
                htmlFor="adm-res-name"
                tip="Nome completo do responsável pela reserva."
              >
                Nome completo *
              </FieldLabel>
              <Input id="adm-res-name" {...form.register('customer_name')} />
              {form.formState.errors.customer_name && (
                <p className="text-xs text-full-text">
                  {form.formState.errors.customer_name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="adm-res-phone"
                tip="Telefone/WhatsApp usado para contato rápido e geração do link de conversa."
              >
                Telefone / WhatsApp *
              </FieldLabel>
              <Input
                id="adm-res-phone"
                type="tel"
                {...form.register('customer_phone', {
                  onChange: (e) => {
                    form.setValue('customer_phone', formatBrazilianPhone(e.target.value));
                  },
                })}
              />
              {form.formState.errors.customer_phone && (
                <p className="text-xs text-full-text">
                  {form.formState.errors.customer_phone.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="adm-res-email"
                tip="E-mail opcional do cliente para referência interna."
                tipAlign="right"
              >
                E-mail (opcional)
              </FieldLabel>
              <Input id="adm-res-email" type="email" {...form.register('customer_email')} />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <FieldLabel
                htmlFor="adm-res-notes"
                tip="Pedidos especiais do cliente (aniversário, cadeira infantil, restrições alimentares etc.)."
              >
                Observações
              </FieldLabel>
              <Textarea id="adm-res-notes" className="min-h-20" {...form.register('notes')} />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={form.formState.isSubmitting}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {editingReservation ? 'Salvar e revalidar' : 'Criar reserva'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertTriangle, Loader2 } from 'lucide-react';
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
import type { BlockScope, LocationRow } from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';
import { getTodayIsoInTimezone } from '@/features/booking/availability-calendar';

const blockSchema = z
  .object({
    scope: z.enum(['full_day', 'time_range', 'date_range', 'location']),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data inicial.'),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data final.'),
    start_time: z.string().optional().or(z.literal('')),
    end_time: z.string().optional().or(z.literal('')),
    location_id: z.string().optional().or(z.literal('')),
    reason: z.string().trim().min(3, 'Informe o motivo do bloqueio.').max(250),
  })
  .refine((d) => d.start_date <= d.end_date, {
    message: 'A data final deve ser igual ou posterior à inicial.',
    path: ['end_date'],
  })
  .refine(
    (d) =>
      d.scope !== 'time_range' ||
      (Boolean(d.start_time) && Boolean(d.end_time) && d.start_time! < d.end_time!),
    {
      message: 'Informe horário inicial anterior ao horário final.',
      path: ['end_time'],
    }
  )
  .refine((d) => d.scope !== 'location' || Boolean(d.location_id), {
    message: 'Selecione a localização a bloquear.',
    path: ['location_id'],
  });

export type BlockFormValues = z.infer<typeof blockSchema>;

export const BLOCK_SCOPE_LABELS: Record<BlockScope, string> = {
  full_day: 'Dia inteiro',
  time_range: 'Horário específico',
  date_range: 'Intervalo de datas',
  location: 'Localização',
};

interface BlockDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantId: string;
  timezone: string;
  locations: LocationRow[];
  onSave: (values: BlockFormValues) => Promise<void>;
}

export function BlockDialog({
  open,
  onOpenChange,
  restaurantId,
  timezone,
  locations,
  onSave,
}: BlockDialogProps) {
  const [impactCount, setImpactCount] = useState<number | null>(null);
  const [pendingValues, setPendingValues] = useState<BlockFormValues | null>(null);
  const [checking, setChecking] = useState(false);

  const form = useForm<BlockFormValues>({
    resolver: zodResolver(blockSchema),
    defaultValues: {
      scope: 'full_day',
      start_date: getTodayIsoInTimezone(timezone),
      end_date: getTodayIsoInTimezone(timezone),
      start_time: '18:00',
      end_time: '23:00',
      location_id: '',
      reason: '',
    },
  });

  useEffect(() => {
    if (!open) {
      setImpactCount(null);
      setPendingValues(null);
      return;
    }
    const today = getTodayIsoInTimezone(timezone);
    form.reset({
      scope: 'full_day',
      start_date: today,
      end_date: today,
      start_time: '18:00',
      end_time: '23:00',
      location_id: '',
      reason: '',
    });
  }, [open, timezone, form]);

  const scope = form.watch('scope');
  const startDate = form.watch('start_date');

  useEffect(() => {
    if (scope === 'full_day' && startDate) {
      form.setValue('end_date', startDate);
    }
  }, [scope, startDate, form]);

  const checkAndSubmit = async (values: BlockFormValues) => {
    const normalized: BlockFormValues = {
      ...values,
      end_date: values.scope === 'full_day' ? values.start_date : values.end_date,
      start_time: values.scope === 'time_range' ? values.start_time : '',
      end_time: values.scope === 'time_range' ? values.end_time : '',
      location_id: values.scope === 'location' ? values.location_id : values.location_id || '',
    };

    // Verifica se há reservas ativas impactadas (sem cancelar automaticamente!)
    setChecking(true);
    try {
      const sb = requireSupabase();
      let query = sb
        .from('reservations')
        .select('id, start_at, end_at, reservation_date', { count: 'exact' })
        .eq('restaurant_id', restaurantId)
        .in('status', ['pending', 'confirmed'])
        .gte('reservation_date', normalized.start_date)
        .lte('reservation_date', normalized.end_date);

      if (normalized.location_id) {
        query = query.eq('location_id', normalized.location_id);
      }

      const { data: impacted } = await query;
      let count = impacted?.length ?? 0;

      if (count > 0 && normalized.scope === 'time_range' && normalized.start_time && normalized.end_time) {
        const toMin = (hhmm: string) => {
          const [h, m] = hhmm.split(':').map(Number);
          return (h ?? 0) * 60 + (m ?? 0);
        };
        const bStart = toMin(normalized.start_time);
        const bEnd = toMin(normalized.end_time);

        count = (impacted ?? []).filter((r) => {
          const fmt = new Intl.DateTimeFormat('en-GB', {
            timeZone: timezone,
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          });
          const rStart = toMin(fmt.format(new Date(r.start_at)));
          const rEnd = toMin(fmt.format(new Date(r.end_at)));
          return rStart < bEnd && rEnd > bStart;
        }).length;
      }

      if (count > 0) {
        setImpactCount(count);
        setPendingValues(normalized);
        return;
      }
    } finally {
      setChecking(false);
    }

    await onSave(normalized);
    onOpenChange(false);
  };

  const confirmWithImpact = async () => {
    if (!pendingValues) return;
    await onSave(pendingValues);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Novo bloqueio</DialogTitle>
          <DialogDescription>
            Bloqueie feriados, eventos particulares, reformas ou manutenções. Reservas existentes
            não serão canceladas automaticamente.
          </DialogDescription>
        </DialogHeader>

        {impactCount !== null && pendingValues ? (
          <div className="space-y-4">
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-low-border bg-low-bg p-4 text-xs leading-relaxed text-low-text"
            >
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-sm">
                  Existem {impactCount} reserva(s) pendente(s) ou confirmada(s) neste período!
                </p>
                <p>
                  Ao confirmar o bloqueio, o período será fechado apenas para{' '}
                  <strong>novas reservas</strong>. As reservas já registradas permanecerão ativas
                  para você tratar manualmente em <em>Reservas</em>.
                </p>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setImpactCount(null);
                  setPendingValues(null);
                }}
              >
                Voltar e revisar
              </Button>
              <Button type="button" onClick={() => void confirmWithImpact()}>
                Criar bloqueio mesmo assim
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => void form.handleSubmit(checkAndSubmit)(e)}
            noValidate
          >
            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="blk-scope"
                tip="Escolha se deseja fechar um dia inteiro, apenas um intervalo de horas, vários dias seguidos ou somente uma localização."
              >
                Tipo de bloqueio *
              </FieldLabel>
              <select
                id="blk-scope"
                className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                {...form.register('scope')}
              >
                <option value="full_day">Dia inteiro</option>
                <option value="time_range">Horário específico</option>
                <option value="date_range">Intervalo de datas</option>
                <option value="location">Localização específica</option>
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="blk-start"
                  tip="Primeiro dia em que o bloqueio entrará em vigor no calendário público."
                >
                  {scope === 'full_day' ? 'Data *' : 'Data inicial *'}
                </FieldLabel>
                <Input id="blk-start" type="date" {...form.register('start_date')} />
              </div>

              {scope !== 'full_day' && (
                <div className="space-y-1.5">
                  <FieldLabel
                    htmlFor="blk-end"
                    tip="Último dia em que o bloqueio permanece ativo (inclusive)."
                    tipAlign="right"
                  >
                    Data final *
                  </FieldLabel>
                  <Input id="blk-end" type="date" {...form.register('end_date')} />
                  {form.formState.errors.end_date && (
                    <p className="text-xs text-full-text">
                      {form.formState.errors.end_date.message}
                    </p>
                  )}
                </div>
              )}
            </div>

            {scope === 'time_range' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <FieldLabel
                    htmlFor="blk-tstart"
                    tip="Horário de início do bloqueio (ex.: 18:00)."
                  >
                    Horário inicial *
                  </FieldLabel>
                  <Input id="blk-tstart" type="time" {...form.register('start_time')} />
                </div>
                <div className="space-y-1.5">
                  <FieldLabel
                    htmlFor="blk-tend"
                    tip="Horário de término do bloqueio (ex.: 23:00)."
                    tipAlign="right"
                  >
                    Horário final *
                  </FieldLabel>
                  <Input id="blk-tend" type="time" {...form.register('end_time')} />
                  {form.formState.errors.end_time && (
                    <p className="text-xs text-full-text">
                      {form.formState.errors.end_time.message}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="blk-loc"
                tip="Deixe em 'Todo o restaurante' para bloquear todos os ambientes, ou escolha apenas um ambiente específico."
              >
                Localização {scope === 'location' ? '*' : '(opcional — vazio = todo restaurante)'}
              </FieldLabel>
              <select
                id="blk-loc"
                className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                {...form.register('location_id')}
              >
                <option value="">
                  {scope === 'location' ? 'Selecione...' : 'Todo o restaurante'}
                </option>
                {locations
                  .filter((l) => l.status !== 'archived')
                  .map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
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
                htmlFor="blk-reason"
                tip="Registro interno para a equipe saber por que o período foi fechado (ex.: feriado, reforma, evento privado)."
              >
                Motivo *
              </FieldLabel>
              <Textarea
                id="blk-reason"
                placeholder="Ex.: Feriado municipal, evento privado, reforma na varanda..."
                className="min-h-20"
                {...form.register('reason')}
              />
              {form.formState.errors.reason && (
                <p className="text-xs text-full-text">{form.formState.errors.reason.message}</p>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={checking || form.formState.isSubmitting}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={checking || form.formState.isSubmitting}>
                {(checking || form.formState.isSubmitting) && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                Salvar bloqueio
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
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
import type { LocationRow } from '@/lib/database.types';
import { getTodayIsoInTimezone } from '@/features/booking/availability-calendar';

const parseOptInt = (val: string | undefined): number | null => {
  if (!val || val.trim() === '') return null;
  const n = parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const optIntString = z
  .string()
  .optional()
  .refine(
    (val) => !val || val.trim() === '' || (Number.isInteger(Number(val)) && Number(val) > 0),
    'Informe um número inteiro maior que zero.'
  );

const exceptionSchema = z.object({
  exception_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida.'),
  location_id: z.string().optional().or(z.literal('')),
  max_reservations_per_day: optIntString,
  max_guests_per_day: optIntString,
  max_guests_per_reservation: optIntString,
  max_reservations_per_slot: optIntString,
  max_concurrent_guests: optIntString,
  location_max_capacity: optIntString,
  notes: z.string().trim().max(250).optional().or(z.literal('')),
});

type ExceptionRawValues = z.infer<typeof exceptionSchema>;

export interface ExceptionFormValues {
  exception_date: string;
  location_id?: string;
  max_reservations_per_day: number | null;
  max_guests_per_day: number | null;
  max_guests_per_reservation: number | null;
  max_reservations_per_slot: number | null;
  max_concurrent_guests: number | null;
  location_max_capacity: number | null;
  notes?: string;
}

interface ExceptionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timezone: string;
  locations: LocationRow[];
  onSave: (values: ExceptionFormValues) => Promise<void>;
}

export function ExceptionDialog({
  open,
  onOpenChange,
  timezone,
  locations,
  onSave,
}: ExceptionDialogProps) {
  const form = useForm<ExceptionRawValues>({
    resolver: zodResolver(exceptionSchema),
    defaultValues: {
      exception_date: getTodayIsoInTimezone(timezone),
      location_id: '',
      max_reservations_per_day: '',
      max_guests_per_day: '',
      max_guests_per_reservation: '',
      max_reservations_per_slot: '',
      max_concurrent_guests: '',
      location_max_capacity: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    form.reset({
      exception_date: getTodayIsoInTimezone(timezone),
      location_id: '',
      max_reservations_per_day: '',
      max_guests_per_day: '',
      max_guests_per_reservation: '',
      max_reservations_per_slot: '',
      max_concurrent_guests: '',
      location_max_capacity: '',
      notes: '',
    });
  }, [open, timezone, form]);

  const locSelected = Boolean(form.watch('location_id'));

  const handleSubmit = async (raw: ExceptionRawValues) => {
    await onSave({
      exception_date: raw.exception_date,
      location_id: raw.location_id,
      max_reservations_per_day: parseOptInt(raw.max_reservations_per_day),
      max_guests_per_day: parseOptInt(raw.max_guests_per_day),
      max_guests_per_reservation: parseOptInt(raw.max_guests_per_reservation),
      max_reservations_per_slot: parseOptInt(raw.max_reservations_per_slot),
      max_concurrent_guests: parseOptInt(raw.max_concurrent_guests),
      location_max_capacity: parseOptInt(raw.location_max_capacity),
      notes: raw.notes,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Nova exceção por data</DialogTitle>
          <DialogDescription>
            Preencha apenas os limites que deseja alterar nessa data especial (os campos vazios
            mantêm a regra geral ativa).
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(e) => void form.handleSubmit(handleSubmit)(e)}
          noValidate
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="exc-date"
                tip="Data específica em que os novos limites serão aplicados."
              >
                Data especial *
              </FieldLabel>
              <Input id="exc-date" type="date" {...form.register('exception_date')} />
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="exc-loc"
                tip="Deixe em 'Restaurante inteiro' para valer para todos os ambientes ou selecione apenas um."
                tipAlign="right"
              >
                Escopo / Localização
              </FieldLabel>
              <select
                id="exc-loc"
                className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                {...form.register('location_id')}
              >
                <option value="">Restaurante inteiro</option>
                {locations
                  .filter((l) => l.status !== 'archived')
                  .map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="exc-res-day"
                tip="Substitui o limite de reservas por dia apenas nesta data (se a regra estiver ativa)."
              >
                Máx. reservas/dia
              </FieldLabel>
              <Input
                id="exc-res-day"
                type="number"
                min={1}
                placeholder="Manter padrão"
                {...form.register('max_reservations_per_day')}
              />
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="exc-guests-day"
                tip="Substitui o total máximo de pessoas aceitas no dia (ex.: subir de 40 para 60)."
                tipAlign="right"
              >
                Máx. pessoas/dia
              </FieldLabel>
              <Input
                id="exc-guests-day"
                type="number"
                min={1}
                placeholder="Ex.: 60"
                {...form.register('max_guests_per_day')}
              />
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="exc-guests-res"
                tip="Substitui o limite de pessoas permitidas em uma única reserva nessa data."
              >
                Máx. pessoas/reserva
              </FieldLabel>
              <Input
                id="exc-guests-res"
                type="number"
                min={1}
                placeholder="Manter padrão"
                {...form.register('max_guests_per_reservation')}
              />
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="exc-res-slot"
                tip="Substitui o máximo de reservas que podem começar no mesmo horário."
                tipAlign="right"
              >
                Máx. reservas/horário
              </FieldLabel>
              <Input
                id="exc-res-slot"
                type="number"
                min={1}
                placeholder="Manter padrão"
                {...form.register('max_reservations_per_slot')}
              />
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="exc-conc"
                tip="Substitui a capacidade simultânea máxima do restaurante nessa data."
              >
                Capacidade simultânea
              </FieldLabel>
              <Input
                id="exc-conc"
                type="number"
                min={1}
                placeholder="Manter padrão"
                {...form.register('max_concurrent_guests')}
              />
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="exc-loc-cap"
                tip="Substitui a capacidade apenas da localização selecionada acima nessa data."
                tipAlign="right"
              >
                Capacidade da localização
              </FieldLabel>
              <Input
                id="exc-loc-cap"
                type="number"
                min={1}
                disabled={!locSelected}
                placeholder={locSelected ? 'Ex.: 30' : 'Selecione localização'}
                {...form.register('location_max_capacity')}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <FieldLabel
              htmlFor="exc-notes"
              tip="Anotação para identificar o motivo da exceção (ex.: Dia das Mães, Réveillon)."
            >
              Observação / motivo
            </FieldLabel>
            <Textarea
              id="exc-notes"
              placeholder="Ex.: Dia das Mães, Réveillon, evento especial..."
              className="min-h-20"
              {...form.register('notes')}
            />
          </div>

          <DialogFooter>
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
              Salvar exceção
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

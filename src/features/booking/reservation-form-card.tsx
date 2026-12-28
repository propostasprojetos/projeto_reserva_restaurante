import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarDays, CheckCircle2, Clock, Loader2, MapPin, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FieldLabel } from '@/components/shared/help-tip';
import { Button } from '@/components/ui/button';
import type { ReservationRpcResponse } from '@/lib/database.types';
import { formatBrazilianPhone, formatDateBR } from '@/lib/formatters';
import { requireSupabase } from '@/lib/supabase';

const reservationFormSchema = z.object({
  customer_name: z.string().trim().min(3, 'Informe seu nome completo.').max(120),
  customer_phone: z
    .string()
    .trim()
    .refine(
      (val) => val.replace(/\D/g, '').length >= 10 && val.replace(/\D/g, '').length <= 13,
      'Informe um telefone/WhatsApp válido com DDD.'
    ),
  customer_email: z
    .string()
    .trim()
    .email('Informe um e-mail válido.')
    .optional()
    .or(z.literal('')),
  notes: z.string().trim().max(500, 'Máximo de 500 caracteres.').optional().or(z.literal('')),
  lgpd_consent: z.boolean().refine((val) => val === true, {
    message: 'É necessário concordar com a Política de Privacidade para reservar.',
  }),
  // Honeypot anti-spam (deve permanecer vazio)
  website: z.string().max(0).optional(),
});

type ReservationFormValues = z.infer<typeof reservationFormSchema>;

export interface CompletedReservationSummary {
  protocol: string;
  date: string;
  time: string;
  partySize: number;
  locationName: string;
  reasonName?: string | null;
  durationMin?: number;
  customerName: string;
  status: NonNullable<ReservationRpcResponse['status']>;
  expiresAt: string | null;
}

interface ReservationFormCardProps {
  restaurantId: string;
  date: string;
  time: string;
  partySize: number;
  locationId: string;
  locationName: string;
  reasonId?: string | null;
  reasonName?: string | null;
  approvalMode: 'auto' | 'manual';
  onSuccess: (summary: CompletedReservationSummary) => void;
  onConflict: () => void;
  onCancel: () => void;
}

export function ReservationFormCard({
  restaurantId,
  date,
  time,
  partySize,
  locationId,
  locationName,
  reasonId = null,
  reasonName = null,
  approvalMode,
  onSuccess,
  onConflict,
  onCancel,
}: ReservationFormCardProps) {
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  // Chave estável por tentativa de envio (previne duplicidade por duplo clique ou retry)
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());

  const form = useForm<ReservationFormValues>({
    resolver: zodResolver(reservationFormSchema),
    defaultValues: {
      customer_name: '',
      customer_phone: '',
      customer_email: '',
      notes: '',
      lgpd_consent: false,
      website: '',
    },
  });

  const onSubmit = async (values: ReservationFormValues) => {
    // Se honeypot preenchido por bot, ignora silenciosamente
    if (values.website && values.website.length > 0) {
      return;
    }

    setServerError(null);
    try {
      const sb = requireSupabase();
      const { data, error } = await sb.rpc('create_public_reservation', {
        p_restaurant_id: restaurantId,
        p_date: date,
        p_time: time,
        p_party_size: partySize,
        p_location_id: locationId,
        p_customer_name: values.customer_name,
        p_customer_phone: values.customer_phone,
        p_customer_email: values.customer_email || null,
        p_notes: values.notes || null,
        p_idempotency_key: idempotencyKeyRef.current,
        p_lgpd_consent: values.lgpd_consent,
        p_reason_id: reasonId,
      });

      if (error) {
        throw error;
      }

      if (!data?.ok) {
        const message =
          data?.message ?? 'Não foi possível concluir a reserva neste horário. Tente outro.';
        setServerError(message);
        toast.error(message);

        // Gera nova chave caso o usuário tente corrigir ou escolher outra opção
        idempotencyKeyRef.current = crypto.randomUUID();

        // Se foi conflito de capacidade/bloqueio/mesa, recarrega disponibilidade real
        const conflictCodes = new Set([
          'MAX_RESERVATIONS_PER_DAY',
          'MAX_GUESTS_PER_DAY',
          'MAX_RESERVATIONS_PER_SLOT',
          'MAX_CONCURRENT_GUESTS',
          'LOCATION_CAPACITY',
          'NO_AVAILABLE_TABLE',
          'TABLE_CONFLICT',
          'BLOCKED',
          'LOCATION_UNAVAILABLE',
          'OUTSIDE_HOURS',
        ]);
        if (data?.code && conflictCodes.has(data.code)) {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['month-availability', restaurantId] }),
            queryClient.invalidateQueries({ queryKey: ['available-slots', restaurantId] }),
          ]);
          onConflict();
        }
        return;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['month-availability', restaurantId] }),
        queryClient.invalidateQueries({ queryKey: ['available-slots', restaurantId] }),
      ]);

      toast.success(
        data.status === 'confirmed'
          ? 'Reserva confirmada com sucesso!'
          : 'Solicitação de reserva enviada!'
      );

      onSuccess({
        protocol: data.protocol ?? '',
        date: data.date ?? date,
        time: data.time ?? time,
        partySize: data.party_size ?? partySize,
        locationName: data.location_name ?? locationName,
        reasonName: data.reason_name ?? reasonName,
        durationMin: data.duration_min,
        customerName: values.customer_name.trim(),
        status: data.status ?? 'pending',
        expiresAt: data.expires_at ?? null,
      });
    } catch {
      const msg =
        'Falha de conexão ao enviar sua reserva. Verifique sua internet e tente novamente.';
      setServerError(msg);
      toast.error(msg);
    }
  };

  return (
    <Card className="border-primary/25 shadow-sm" id="formulario-reserva">
      <CardHeader className="border-b border-border pb-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="font-serif text-xl sm:text-2xl">
              Finalizar solicitação de reserva
            </CardTitle>
            <CardDescription className="mt-1">
              {approvalMode === 'auto'
                ? 'Se houver disponibilidade, sua reserva será confirmada imediatamente.'
                : 'Sua solicitação reservará a vaga provisoriamente e aguardará aprovação do restaurante.'}
            </CardDescription>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Trocar horário
          </Button>
        </div>

        {/* Resumo fixo da seleção */}
        <div className="mt-4 grid gap-2 rounded-2xl bg-background p-3.5 text-xs sm:grid-cols-4">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <span className="font-semibold">{formatDateBR(date)}</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <span className="font-semibold">{time}</span>
          </div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <span className="font-semibold">{partySize} pessoa(s)</span>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <span className="font-semibold truncate">{locationName}</span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-6">
        <form
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
          className="space-y-4"
          noValidate
        >
          {/* Campo honeypot anti-spam (invisível para usuários reais) */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="website">Website</label>
            <input id="website" type="text" tabIndex={-1} autoComplete="off" {...form.register('website')} />
          </div>

          {serverError && (
            <div
              role="alert"
              className="rounded-xl border border-full-border bg-full-bg p-3.5 text-xs font-medium text-full-text"
            >
              {serverError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <FieldLabel
                htmlFor="cust-name"
                tip="Informe seu nome completo para que nossa equipe identifique sua reserva na chegada."
              >
                Nome completo *
              </FieldLabel>
              <Input
                id="cust-name"
                placeholder="Digite seu nome completo"
                autoComplete="name"
                disabled={form.formState.isSubmitting}
                {...form.register('customer_name')}
              />
              {form.formState.errors.customer_name && (
                <p className="text-xs text-full-text">
                  {form.formState.errors.customer_name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="cust-phone"
                tip="Telefone com DDD e WhatsApp para eventual confirmação ou aviso sobre sua reserva."
              >
                Telefone / WhatsApp *
              </FieldLabel>
              <Input
                id="cust-phone"
                type="tel"
                inputMode="tel"
                placeholder="(11) 99999-9999"
                autoComplete="tel"
                disabled={form.formState.isSubmitting}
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
                htmlFor="cust-email"
                tip="Campo opcional caso deseje deixar um e-mail adicional de contato."
                tipAlign="right"
              >
                E-mail (opcional)
              </FieldLabel>
              <Input
                id="cust-email"
                type="email"
                placeholder="seuemail@exemplo.com"
                autoComplete="email"
                disabled={form.formState.isSubmitting}
                {...form.register('customer_email')}
              />
              {form.formState.errors.customer_email && (
                <p className="text-xs text-full-text">
                  {form.formState.errors.customer_email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <FieldLabel
                htmlFor="cust-notes"
                tip="Use para informar ocasiões especiais, cadeira infantil, acessibilidade ou restrições alimentares."
              >
                Observações adicionais (opcional)
              </FieldLabel>
              <Textarea
                id="cust-notes"
                placeholder="Aniversário, cadeira infantil, acessibilidade, restrições alimentares..."
                disabled={form.formState.isSubmitting}
                {...form.register('notes')}
              />
              {form.formState.errors.notes && (
                <p className="text-xs text-full-text">{form.formState.errors.notes.message}</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-background p-3.5 space-y-1.5">
            <label className="flex items-start gap-2.5 text-xs leading-relaxed text-foreground cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-primary"
                disabled={form.formState.isSubmitting}
                {...form.register('lgpd_consent')}
              />
              <span>
                Li e concordo com a{' '}
                <Link
                  to="/privacidade"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary underline underline-offset-2"
                >
                  Política de Privacidade (LGPD)
                </Link>{' '}
                e autorizo o uso dos meus dados exclusivamente para atendimento desta reserva.
              </span>
            </label>
            {form.formState.errors.lgpd_consent && (
              <p className="text-xs text-full-text pl-6">
                {form.formState.errors.lgpd_consent.message}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={form.formState.isSubmitting}
              onClick={onCancel}
            >
              Voltar
            </Button>
            <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Enviando reserva...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {approvalMode === 'auto' ? 'Confirmar reserva' : 'Solicitar reserva'}
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

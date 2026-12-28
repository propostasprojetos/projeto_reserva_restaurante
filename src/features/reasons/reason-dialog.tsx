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
import { Button } from '@/components/ui/button';
import { FieldLabel } from '@/components/shared/help-tip';
import type { ReservationReasonRow } from '@/lib/database.types';

const reasonSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do motivo.').max(80),
  description: z.string().trim().max(300).optional().or(z.literal('')),
  suggested_duration_min: z
    .string()
    .optional()
    .refine(
      (v) =>
        !v ||
        v.trim() === '' ||
        (Number.isInteger(Number(v)) && Number(v) >= 15 && Number(v) <= 720),
      'Informe entre 15 e 720 minutos (ou deixe vazio).'
    ),
  sort_order: z.coerce.number().int().min(0).max(999).default(0),
});

type ReasonRawValues = z.infer<typeof reasonSchema>;

export interface ReasonSavePayload {
  name: string;
  description: string | null;
  suggested_duration_min: number | null;
  sort_order: number;
}

interface ReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingReason: ReservationReasonRow | null;
  onSave: (payload: ReasonSavePayload, editingId?: string) => Promise<void>;
}

export function ReasonDialog({
  open,
  onOpenChange,
  editingReason,
  onSave,
}: ReasonDialogProps) {
  const form = useForm<ReasonRawValues>({
    resolver: zodResolver(reasonSchema),
    defaultValues: {
      name: '',
      description: '',
      suggested_duration_min: '',
      sort_order: 0,
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingReason) {
      form.reset({
        name: editingReason.name,
        description: editingReason.description ?? '',
        suggested_duration_min:
          editingReason.suggested_duration_min !== null
            ? String(editingReason.suggested_duration_min)
            : '',
        sort_order: editingReason.sort_order,
      });
    } else {
      form.reset({
        name: '',
        description: '',
        suggested_duration_min: '',
        sort_order: 0,
      });
    }
  }, [open, editingReason, form]);

  const handleSubmit = async (raw: ReasonRawValues) => {
    const dur =
      raw.suggested_duration_min && raw.suggested_duration_min.trim() !== ''
        ? parseInt(raw.suggested_duration_min, 10)
        : null;
    await onSave(
      {
        name: raw.name,
        description: raw.description?.trim() ? raw.description.trim() : null,
        suggested_duration_min: dur,
        sort_order: raw.sort_order,
      },
      editingReason?.id
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {editingReason ? 'Editar motivo de reserva' : 'Novo motivo de reserva'}
          </DialogTitle>
          <DialogDescription>
            Crie ocasiões opcionais para o cliente selecionar e defina, se quiser, uma duração
            própria para cada tipo de encontro.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(e) => void form.handleSubmit(handleSubmit)(e)}
          noValidate
        >
          <div className="space-y-1.5">
            <FieldLabel
              htmlFor="rsn-name"
              tip="Nome da ocasião exibido para o cliente (ex.: Aniversário, Casamento, Almoço de família, Jantar romântico)."
            >
              Nome do motivo *
            </FieldLabel>
            <Input
              id="rsn-name"
              placeholder="Ex.: Aniversário"
              {...form.register('name')}
            />
            {form.formState.errors.name && (
              <p className="text-xs text-full-text">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <FieldLabel
              htmlFor="rsn-desc"
              tip="Texto curto opcional para orientar o cliente (ex.: reservamos mesa com maior permanência para comemorações)."
            >
              Descrição (opcional)
            </FieldLabel>
            <Textarea
              id="rsn-desc"
              className="min-h-20"
              placeholder="Ex.: Ideal para comemorações com bolo e grupo..."
              {...form.register('description')}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="rsn-dur"
                tip="Se preenchido, substitui a duração padrão do restaurante quando o cliente escolher este motivo (ex.: 210 min = 3h30 para aniversário). Vazio usa a duração padrão."
              >
                Duração estimada (min)
              </FieldLabel>
              <Input
                id="rsn-dur"
                type="number"
                min={15}
                max={720}
                placeholder="Usar padrão da casa"
                {...form.register('suggested_duration_min')}
              />
              {form.formState.errors.suggested_duration_min && (
                <p className="text-xs text-full-text">
                  {form.formState.errors.suggested_duration_min.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="rsn-order"
                tip="Posição na lista exibida aos clientes (números menores aparecem primeiro)."
                tipAlign="right"
              >
                Ordem de exibição
              </FieldLabel>
              <Input id="rsn-order" type="number" min={0} {...form.register('sort_order')} />
            </div>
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
              {editingReason ? 'Salvar alterações' : 'Cadastrar motivo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import {
  locationSchema,
  type LocationFormValues,
} from '@/features/locations/locations-schema';

interface LocationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingLocation: LocationRow | null;
  onSave: (values: LocationFormValues, editingId?: string) => Promise<void>;
}

export function LocationDialog({
  open,
  onOpenChange,
  editingLocation,
  onSave,
}: LocationDialogProps) {
  const form = useForm<LocationFormValues>({
    resolver: zodResolver(locationSchema),
    defaultValues: {
      name: '',
      description: '',
      max_capacity: 20,
      sort_order: 0,
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingLocation) {
      form.reset({
        name: editingLocation.name,
        description: editingLocation.description ?? '',
        max_capacity: editingLocation.max_capacity,
        sort_order: editingLocation.sort_order,
      });
    } else {
      form.reset({
        name: '',
        description: '',
        max_capacity: 20,
        sort_order: 0,
      });
    }
  }, [open, editingLocation, form]);

  const handleSubmit = async (values: LocationFormValues) => {
    await onSave(values, editingLocation?.id);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {editingLocation ? 'Editar localização' : 'Nova localização'}
          </DialogTitle>
          <DialogDescription>
            Cadastre os ambientes disponíveis para reserva (ex.: Área interna, Varanda, Jardim).
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(e) => void form.handleSubmit(handleSubmit)(e)}
          noValidate
        >
          <div className="space-y-1.5">
            <FieldLabel
              htmlFor="loc-name"
              tip="Nome exibido ao cliente na escolha do ambiente (ex.: Área interna, Varanda, Jardim)."
            >
              Nome *
            </FieldLabel>
            <Input
              id="loc-name"
              placeholder="Ex.: Varanda"
              {...form.register('name')}
            />
            {form.formState.errors.name && (
              <p className="text-xs text-full-text">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <FieldLabel
              htmlFor="loc-desc"
              tip="Descrição opcional com características do ambiente (ex.: coberta, ao ar livre, climatizada)."
            >
              Descrição
            </FieldLabel>
            <Textarea
              id="loc-desc"
              placeholder="Detalhes do ambiente exibidos ao cliente (opcional)..."
              {...form.register('description')}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="loc-cap"
                tip="Total máximo de pessoas permitidas ao mesmo tempo neste ambiente (usado quando a regra de capacidade por localização estiver ativa)."
              >
                Capacidade máxima (pessoas) *
              </FieldLabel>
              <Input
                id="loc-cap"
                type="number"
                min={1}
                {...form.register('max_capacity')}
              />
              {form.formState.errors.max_capacity && (
                <p className="text-xs text-full-text">
                  {form.formState.errors.max_capacity.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="loc-order"
                tip="Define a posição da localização na lista pública (números menores aparecem primeiro)."
                tipAlign="right"
              >
                Ordem de exibição
              </FieldLabel>
              <Input
                id="loc-order"
                type="number"
                min={0}
                {...form.register('sort_order')}
              />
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
              {editingLocation ? 'Salvar alterações' : 'Cadastrar localização'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

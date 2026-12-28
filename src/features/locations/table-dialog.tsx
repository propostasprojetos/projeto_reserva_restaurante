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
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import type { LocationRow, TableRow } from '@/lib/database.types';
import { tableSchema, type TableFormValues } from '@/features/locations/locations-schema';

interface TableDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTable: TableRow | null;
  locations: LocationRow[];
  defaultLocationId?: string;
  onSave: (values: TableFormValues, editingId?: string) => Promise<void>;
}

export function TableDialog({
  open,
  onOpenChange,
  editingTable,
  locations,
  defaultLocationId,
  onSave,
}: TableDialogProps) {
  const availableLocations = locations.filter((l) => l.status !== 'archived');

  const form = useForm<TableFormValues>({
    resolver: zodResolver(tableSchema),
    defaultValues: {
      location_id: defaultLocationId ?? availableLocations[0]?.id ?? '',
      code: '',
      seats: 4,
      min_seats: 1,
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingTable) {
      form.reset({
        location_id: editingTable.location_id,
        code: editingTable.code,
        seats: editingTable.seats,
        min_seats: editingTable.min_seats,
        notes: editingTable.notes ?? '',
      });
    } else {
      form.reset({
        location_id: defaultLocationId ?? availableLocations[0]?.id ?? '',
        code: '',
        seats: 4,
        min_seats: 1,
        notes: '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingTable, defaultLocationId]);

  const handleSubmit = async (values: TableFormValues) => {
    await onSave(values, editingTable?.id);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editingTable ? 'Editar mesa' : 'Nova mesa'}</DialogTitle>
          <DialogDescription>
            Cadastre mesas individuais para utilizar o controle detalhado do Modo B.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(e) => void form.handleSubmit(handleSubmit)(e)}
          noValidate
        >
          <div className="space-y-1.5">
            <Label htmlFor="table-loc">Localização *</Label>
            <select
              id="table-loc"
              className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              {...form.register('location_id')}
            >
              <option value="">Selecione...</option>
              {availableLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                  {loc.status === 'inactive' ? ' (inativa)' : ''}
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
            <Label htmlFor="table-code">Número / identificação *</Label>
            <Input
              id="table-code"
              placeholder="Ex.: 01, M-02, V1..."
              {...form.register('code')}
            />
            {form.formState.errors.code && (
              <p className="text-xs text-full-text">{form.formState.errors.code.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="table-seats">Lugares (máximo) *</Label>
              <Input id="table-seats" type="number" min={1} {...form.register('seats')} />
              {form.formState.errors.seats && (
                <p className="text-xs text-full-text">{form.formState.errors.seats.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="table-min-seats">Mínimo de pessoas *</Label>
              <Input
                id="table-min-seats"
                type="number"
                min={1}
                {...form.register('min_seats')}
              />
              {form.formState.errors.min_seats && (
                <p className="text-xs text-full-text">
                  {form.formState.errors.min_seats.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="table-notes">Observações (opcional)</Label>
            <Textarea
              id="table-notes"
              placeholder="Ex.: próxima à janela, acessível..."
              className="min-h-20"
              {...form.register('notes')}
            />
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
              {editingTable ? 'Salvar alterações' : 'Cadastrar mesa'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

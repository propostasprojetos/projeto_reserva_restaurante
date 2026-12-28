import { z } from 'zod';

export const locationSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da localização.').max(100),
  description: z.string().trim().max(400).optional().or(z.literal('')),
  max_capacity: z.coerce
    .number()
    .int('Informe um número inteiro.')
    .min(1, 'A capacidade mínima é 1 pessoa.')
    .max(5000, 'Capacidade máxima muito alta.'),
  sort_order: z.coerce.number().int().min(0).max(999).default(0),
});

export type LocationFormValues = z.infer<typeof locationSchema>;

export const tableSchema = z
  .object({
    location_id: z.string().uuid('Selecione uma localização.'),
    code: z.string().trim().min(1, 'Informe o número ou código da mesa.').max(30),
    seats: z.coerce
      .number()
      .int('Informe um número inteiro.')
      .min(1, 'Mínimo de 1 lugar.')
      .max(200, 'Máximo de 200 lugares por mesa.'),
    min_seats: z.coerce
      .number()
      .int('Informe um número inteiro.')
      .min(1, 'Mínimo de 1 lugar.')
      .max(200),
    notes: z.string().trim().max(250).optional().or(z.literal('')),
  })
  .refine((data) => data.min_seats <= data.seats, {
    message: 'O mínimo de lugares não pode ser maior que a capacidade da mesa.',
    path: ['min_seats'],
  });

export type TableFormValues = z.infer<typeof tableSchema>;

export const ENTITY_STATUS_META = {
  active: {
    label: 'Ativa',
    badgeClass: 'bg-available-bg text-available-text border-available-border',
  },
  inactive: {
    label: 'Inativa',
    badgeClass: 'bg-low-bg text-low-text border-low-border',
  },
  archived: {
    label: 'Arquivada',
    badgeClass: 'bg-closed-bg text-closed-text border-closed-border',
  },
} as const;

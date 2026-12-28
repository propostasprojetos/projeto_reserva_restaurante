import { z } from 'zod';

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Informe uma cor hexadecimal válida (ex.: #173D32).');

export const settingsSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do restaurante.').max(120),
  description: z.string().trim().max(500).optional().or(z.literal('')),
  address: z.string().trim().max(240).optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  whatsapp_number: z
    .string()
    .trim()
    .max(25)
    .refine(
      (val) => !val || val.replace(/\D/g, '').length >= 10,
      'Informe o número com DDI e DDD (ex.: 5511999999999).'
    )
    .optional()
    .or(z.literal('')),
  whatsapp_template: z.string().max(1000).optional().or(z.literal('')),
  primary_color: hexColorSchema,
  accent_color: hexColorSchema,
  background_color: hexColorSchema,
  surface_color: hexColorSchema,
  text_muted_color: hexColorSchema,
  timezone: z.string().trim().min(3, 'Selecione um fuso horário.'),
  approval_mode: z.enum(['auto', 'manual']),
  pending_expiration_minutes: z.coerce
    .number()
    .int()
    .min(5, 'Mínimo de 5 minutos.')
    .max(10080, 'Máximo de 7 dias (10080 min).'),
  capacity_mode: z.enum(['location', 'table']),
  default_duration_min: z.coerce
    .number()
    .int()
    .min(15, 'Mínimo de 15 minutos.')
    .max(720, 'Máximo de 12 horas (720 min).'),
  slot_interval_min: z.coerce
    .number()
    .int()
    .min(5, 'Mínimo de 5 minutos.')
    .max(240, 'Máximo de 4 horas (240 min).'),
  min_advance_min: z.coerce.number().int().min(0, 'Não pode ser negativo.'),
  max_advance_days: z.coerce
    .number()
    .int()
    .min(1, 'Mínimo de 1 dia.')
    .max(365, 'Máximo de 365 dias.'),
  low_availability_threshold: z.coerce
    .number()
    .int()
    .min(1, 'Mínimo de 1%.')
    .max(99, 'Máximo de 99%.'),
  privacy_policy_text: z.string().max(5000).optional().or(z.literal('')),
  data_retention_days: z.coerce
    .number()
    .int()
    .min(30, 'Mínimo de 30 dias.')
    .max(3650, 'Máximo de 10 anos (3650 dias).'),
});

export type SettingsFormValues = z.infer<typeof settingsSchema>;

export const BRAZIL_TIMEZONES = [
  { value: 'America/Sao_Paulo', label: 'Brasília / São Paulo (UTC-3)' },
  { value: 'America/Fortaleza', label: 'Fortaleza / Nordeste (UTC-3)' },
  { value: 'America/Bahia', label: 'Salvador / Bahia (UTC-3)' },
  { value: 'America/Belem', label: 'Belém / Pará (UTC-3)' },
  { value: 'America/Cuiaba', label: 'Cuiabá / Mato Grosso (UTC-4)' },
  { value: 'America/Manaus', label: 'Manaus / Amazonas (UTC-4)' },
  { value: 'America/Porto_Velho', label: 'Porto Velho / Rondônia (UTC-4)' },
  { value: 'America/Rio_Branco', label: 'Rio Branco / Acre (UTC-5)' },
  { value: 'America/Noronha', label: 'Fernando de Noronha (UTC-2)' },
] as const;

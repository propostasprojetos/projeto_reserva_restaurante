import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import {
  ImagePlus,
  Loader2,
  MessageCircle,
  Palette,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Store,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { FieldLabel, HelpTip, TabIntro } from '@/components/shared/help-tip';
import { LoadingState } from '@/components/shared/state-views';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/features/auth/auth-context';
import {
  BRAZIL_TIMEZONES,
  settingsSchema,
  type SettingsFormValues,
} from '@/features/settings/settings-schema';
import { DEFAULT_THEME_COLORS } from '@/lib/constants';
import { formatBrazilianPhone, normalizeInternationalPhone } from '@/lib/formatters';
import { requireSupabase } from '@/lib/supabase';
import { applyRestaurantTheme } from '@/lib/theme';
import { buildReservationWhatsAppMessage } from '@/lib/whatsapp';

const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

const COLOR_FIELDS: Array<{
  name: keyof Pick<
    SettingsFormValues,
    'primary_color' | 'accent_color' | 'background_color' | 'surface_color' | 'text_muted_color'
  >;
  label: string;
  hint: string;
}> = [
  { name: 'primary_color', label: 'Cor principal', hint: 'Botões, destaques e cabeçalho.' },
  { name: 'accent_color', label: 'Cor de destaque', hint: 'Selos, ícones e detalhes dourados.' },
  { name: 'background_color', label: 'Fundo da página', hint: 'Cor de fundo geral.' },
  { name: 'surface_color', label: 'Fundo de cards', hint: 'Superfície de painéis e formulários.' },
  { name: 'text_muted_color', label: 'Texto secundário', hint: 'Legendas e descrições.' },
];

export function AdminSettingsPage() {
  const { restaurant, adminProfile, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(restaurant?.logo_url ?? null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      name: restaurant?.name ?? '',
      description: restaurant?.description ?? '',
      address: restaurant?.address ?? '',
      phone: restaurant?.phone ?? '',
      whatsapp_number: restaurant?.whatsapp_number ?? '',
      whatsapp_template: restaurant?.whatsapp_template ?? '',
      primary_color: restaurant?.primary_color ?? DEFAULT_THEME_COLORS.primary,
      accent_color: restaurant?.accent_color ?? DEFAULT_THEME_COLORS.accent,
      background_color: restaurant?.background_color ?? DEFAULT_THEME_COLORS.background,
      surface_color: restaurant?.surface_color ?? DEFAULT_THEME_COLORS.surface,
      text_muted_color: restaurant?.text_muted_color ?? DEFAULT_THEME_COLORS.textMuted,
      timezone: restaurant?.timezone ?? 'America/Sao_Paulo',
      approval_mode: restaurant?.approval_mode ?? 'manual',
      pending_expiration_minutes: restaurant?.pending_expiration_minutes ?? 60,
      capacity_mode: restaurant?.capacity_mode ?? 'location',
      default_duration_min: restaurant?.default_duration_min ?? 120,
      slot_interval_min: restaurant?.slot_interval_min ?? 30,
      min_advance_min: restaurant?.min_advance_min ?? 60,
      max_advance_days: restaurant?.max_advance_days ?? 60,
      low_availability_threshold: restaurant?.low_availability_threshold ?? 25,
      privacy_policy_text: restaurant?.privacy_policy_text ?? '',
      data_retention_days: restaurant?.data_retention_days ?? 365,
    },
  });

  useEffect(() => {
    if (!restaurant) return;
    setLogoUrl(restaurant.logo_url ?? null);
    form.reset({
      name: restaurant.name,
      description: restaurant.description ?? '',
      address: restaurant.address ?? '',
      phone: restaurant.phone ?? '',
      whatsapp_number: restaurant.whatsapp_number ?? '',
      whatsapp_template: restaurant.whatsapp_template ?? '',
      primary_color: restaurant.primary_color,
      accent_color: restaurant.accent_color,
      background_color: restaurant.background_color,
      surface_color: restaurant.surface_color,
      text_muted_color: restaurant.text_muted_color,
      timezone: restaurant.timezone,
      approval_mode: restaurant.approval_mode,
      pending_expiration_minutes: restaurant.pending_expiration_minutes,
      capacity_mode: restaurant.capacity_mode,
      default_duration_min: restaurant.default_duration_min,
      slot_interval_min: restaurant.slot_interval_min,
      min_advance_min: restaurant.min_advance_min,
      max_advance_days: restaurant.max_advance_days,
      low_availability_threshold: restaurant.low_availability_threshold,
      privacy_policy_text: restaurant.privacy_policy_text ?? '',
      data_retention_days: restaurant.data_retention_days,
    });
  }, [restaurant, form]);

  const watchedColors = form.watch([
    'primary_color',
    'accent_color',
    'background_color',
    'surface_color',
    'text_muted_color',
  ]);
  const watchedTemplate = form.watch('whatsapp_template');
  const watchedApprovalMode = form.watch('approval_mode');

  // Pré-visualização ao vivo das cores editadas
  useEffect(() => {
    const [primary, accent, background, surface, textMuted] = watchedColors;
    applyRestaurantTheme({
      primary_color: primary,
      accent_color: accent,
      background_color: background,
      surface_color: surface,
      text_muted_color: textMuted,
    });
  }, [watchedColors]);

  if (!restaurant || !adminProfile) {
    return <LoadingState label="Carregando configurações do restaurante..." />;
  }

  const canEdit = adminProfile.role === 'owner' || adminProfile.role === 'manager';

  const handleRestorePalette = () => {
    form.setValue('primary_color', DEFAULT_THEME_COLORS.primary, { shouldDirty: true });
    form.setValue('accent_color', DEFAULT_THEME_COLORS.accent, { shouldDirty: true });
    form.setValue('background_color', DEFAULT_THEME_COLORS.background, { shouldDirty: true });
    form.setValue('surface_color', DEFAULT_THEME_COLORS.surface, { shouldDirty: true });
    form.setValue('text_muted_color', DEFAULT_THEME_COLORS.textMuted, { shouldDirty: true });
    toast.info('Paleta padrão restaurada. Clique em "Salvar configurações" para confirmar.');
  };

  const handleLogoUpload = async (file: File) => {
    if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
      toast.error('Formato inválido. Envie PNG, JPG, WEBP ou SVG.');
      return;
    }
    if (file.size > MAX_LOGO_SIZE_BYTES) {
      toast.error('O logotipo deve ter no máximo 2 MB.');
      return;
    }

    setUploadingLogo(true);
    try {
      const sb = requireSupabase();
      const ext = file.name.split('.').pop()?.toLowerCase() ?? 'png';
      const path = `${restaurant.id}/logo-${Date.now()}.${ext}`;

      const { error: uploadErr } = await sb.storage
        .from('restaurant-assets')
        .upload(path, file, { upsert: true, contentType: file.type });

      if (uploadErr) throw uploadErr;

      const {
        data: { publicUrl },
      } = sb.storage.from('restaurant-assets').getPublicUrl(path);

      const { error: updateErr } = await sb
        .from('restaurants')
        .update({ logo_url: publicUrl })
        .eq('id', restaurant.id);

      if (updateErr) throw updateErr;

      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'settings.logo_updated',
        entity_type: 'restaurants',
        entity_id: restaurant.id,
        metadata: { path },
      });

      setLogoUrl(publicUrl);
      await refreshProfile();
      await queryClient.invalidateQueries({ queryKey: ['public-restaurant'] });
      toast.success('Logotipo atualizado com sucesso.');
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Erro ao enviar logotipo. Verifique se a migration 0003 foi aplicada.';
      toast.error(message);
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    setUploadingLogo(true);
    try {
      const sb = requireSupabase();
      const { error } = await sb
        .from('restaurants')
        .update({ logo_url: null })
        .eq('id', restaurant.id);

      if (error) throw error;

      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'settings.logo_removed',
        entity_type: 'restaurants',
        entity_id: restaurant.id,
        metadata: {},
      });

      setLogoUrl(null);
      await refreshProfile();
      await queryClient.invalidateQueries({ queryKey: ['public-restaurant'] });
      toast.success('Logotipo removido.');
    } catch {
      toast.error('Não foi possível remover o logotipo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const onSubmit = async (values: SettingsFormValues) => {
    if (!canEdit) {
      toast.error('Apenas proprietários ou gerentes podem alterar configurações.');
      return;
    }

    try {
      const sb = requireSupabase();
      const normalizedWhatsApp = values.whatsapp_number
        ? normalizeInternationalPhone(values.whatsapp_number)
        : null;

      const payload = {
        name: values.name,
        description: values.description || null,
        address: values.address || null,
        phone: values.phone || null,
        whatsapp_number: normalizedWhatsApp,
        whatsapp_template: values.whatsapp_template || null,
        primary_color: values.primary_color.toUpperCase(),
        accent_color: values.accent_color.toUpperCase(),
        background_color: values.background_color.toUpperCase(),
        surface_color: values.surface_color.toUpperCase(),
        text_muted_color: values.text_muted_color.toUpperCase(),
        timezone: values.timezone,
        approval_mode: values.approval_mode,
        pending_expiration_minutes: values.pending_expiration_minutes,
        capacity_mode: values.capacity_mode,
        default_duration_min: values.default_duration_min,
        slot_interval_min: values.slot_interval_min,
        min_advance_min: values.min_advance_min,
        max_advance_days: values.max_advance_days,
        low_availability_threshold: values.low_availability_threshold,
        privacy_policy_text: values.privacy_policy_text || null,
        data_retention_days: values.data_retention_days,
      };

      const { error } = await sb
        .from('restaurants')
        .update(payload)
        .eq('id', restaurant.id);

      if (error) throw error;

      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'settings.updated',
        entity_type: 'restaurants',
        entity_id: restaurant.id,
        metadata: {
          name: payload.name,
          approval_mode: payload.approval_mode,
          capacity_mode: payload.capacity_mode,
          timezone: payload.timezone,
        },
      });

      await refreshProfile();
      await queryClient.invalidateQueries({ queryKey: ['public-restaurant'] });
      toast.success('Configurações salvas com sucesso.');
    } catch {
      toast.error('Não foi possível salvar as configurações. Tente novamente.');
    }
  };

  const whatsappPreview = buildReservationWhatsAppMessage(
    {
      protocol: 'RSV-20261228-4F9A',
      customerName: 'Maria Silva',
      dateLabel: '28/12/2026',
      timeLabel: '20:00',
      partySize: 4,
      locationName: 'Varanda',
      statusLabel: 'Confirmada',
    },
    watchedTemplate
  );

  return (
    <form onSubmit={(e) => void form.handleSubmit(onSubmit)(e)} noValidate>
      <PageHeader
        title="Configurações do Restaurante"
        description="Personalize identidade visual, contato, WhatsApp, fuso horário e parâmetros de reservas."
        actions={
          <Button type="submit" disabled={!canEdit || form.formState.isSubmitting}>
            {form.formState.isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Salvando...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" aria-hidden="true" />
                Salvar configurações
              </>
            )}
          </Button>
        }
      />

      {!canEdit && (
        <div className="mb-6 rounded-xl border border-low-border bg-low-bg p-3.5 text-xs text-low-text">
          Seu perfil ({adminProfile.role}) possui acesso apenas de leitura às configurações.
        </div>
      )}

      <Tabs defaultValue="identity" className="space-y-6">
        <TabsList className="w-full overflow-x-auto justify-start sm:w-auto">
          <TabsTrigger value="identity" className="gap-2">
            <Store className="h-4 w-4" aria-hidden="true" />
            Identidade
          </TabsTrigger>
          <TabsTrigger value="theme" className="gap-2">
            <Palette className="h-4 w-4" aria-hidden="true" />
            Cores
          </TabsTrigger>
          <TabsTrigger value="operation" className="gap-2">
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            Operação
          </TabsTrigger>
          <TabsTrigger value="privacy" className="gap-2">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            LGPD
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Identidade & Contato */}
        <TabsContent value="identity" className="space-y-6">
          <TabIntro
            title="Aba Identidade"
            description="Define como o restaurante aparece para os clientes no portal público de reservas: logotipo, nome, descrição, endereço, telefone, WhatsApp e texto padrão da mensagem."
            tip="Use sempre o formato internacional no WhatsApp (ex.: 5531999999999) para o botão funcionar em qualquer celular."
          />
          <Card>
            <CardHeader>
              <CardTitle>Dados principais e logotipo</CardTitle>
              <CardDescription>
                Informações exibidas no portal público para os clientes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Upload de logotipo */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-background">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={`Logotipo de ${restaurant.name}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImagePlus className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
                  )}
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-medium text-foreground">Logotipo do restaurante</p>
                    <HelpTip text="Imagem exibida no topo do portal público e na aba do cliente. Aceita PNG, JPG, WEBP ou SVG de até 2 MB." />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    PNG, JPG, WEBP ou SVG (máximo 2 MB). Recomendado formato quadrado.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ALLOWED_LOGO_TYPES.join(',')}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleLogoUpload(file);
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canEdit || uploadingLogo}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {uploadingLogo ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {logoUrl ? 'Trocar imagem' : 'Enviar logotipo'}
                    </Button>
                    {logoUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={!canEdit || uploadingLogo}
                        onClick={() => void handleRemoveLogo()}
                        className="text-full-text hover:bg-full-bg hover:text-full-text"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remover
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <FieldLabel
                    htmlFor="name"
                    tip="Nome oficial exibido no cabeçalho do portal público, no painel administrativo e nas mensagens de reserva."
                  >
                    Nome do restaurante *
                  </FieldLabel>
                  <Input id="name" disabled={!canEdit} {...form.register('name')} />
                  {form.formState.errors.name && (
                    <p className="text-xs text-full-text">{form.formState.errors.name.message}</p>
                  )}
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <FieldLabel
                    htmlFor="description"
                    tip="Breve apresentação exibida no banner principal da página de reservas (ex.: culinária, ambiente, diferencial)."
                  >
                    Descrição
                  </FieldLabel>
                  <Textarea
                    id="description"
                    placeholder="Conte um pouco sobre o restaurante e a experiência oferecida..."
                    disabled={!canEdit}
                    {...form.register('description')}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <FieldLabel
                    htmlFor="address"
                    tip="Endereço físico mostrado ao cliente no topo do portal público para facilitar a chegada."
                  >
                    Endereço completo
                  </FieldLabel>
                  <Input
                    id="address"
                    placeholder="Rua, número, bairro, cidade - UF"
                    disabled={!canEdit}
                    {...form.register('address')}
                  />
                </div>

                <div className="space-y-1.5">
                  <FieldLabel
                    htmlFor="phone"
                    tip="Telefone comercial exibido como contato informativo no portal público (não precisa ter DDI)."
                  >
                    Telefone exibido
                  </FieldLabel>
                  <Input
                    id="phone"
                    placeholder="(11) 99999-9999"
                    disabled={!canEdit}
                    {...form.register('phone', {
                      onChange: (e) => {
                        form.setValue('phone', formatBrazilianPhone(e.target.value));
                      },
                    })}
                  />
                </div>

                <div className="space-y-1.5">
                  <FieldLabel
                    htmlFor="whatsapp_number"
                    tip="Número usado nos links wa.me do portal público e da confirmação. Informe DDI + DDD + número, apenas dígitos (ex.: 5531999999999)."
                  >
                    WhatsApp (formato internacional)
                  </FieldLabel>
                  <Input
                    id="whatsapp_number"
                    placeholder="5511999999999"
                    disabled={!canEdit}
                    {...form.register('whatsapp_number')}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Use DDI + DDD + número (ex.: 5531999999999).
                  </p>
                  {form.formState.errors.whatsapp_number && (
                    <p className="text-xs text-full-text">
                      {form.formState.errors.whatsapp_number.message}
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageCircle className="h-4 w-4 text-primary" aria-hidden="true" />
                Mensagem padrão do WhatsApp
              </CardTitle>
              <CardDescription>
                Ao clicar no link, o cliente abre a conversa com esta mensagem preenchida (não há
                envio automático). Placeholders: {'{{protocolo}}'}, {'{{nome}}'}, {'{{data}}'},{' '}
                {'{{horario}}'}, {'{{pessoas}}'}, {'{{localizacao}}'}, {'{{status}}'}.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="whatsapp_template"
                  tip="Texto pré-preenchido ao abrir conversa no WhatsApp. Use as variáveis {{protocolo}}, {{nome}}, {{data}}, {{horario}}, {{pessoas}}, {{localizacao}} e {{status}}."
                >
                  Template (opcional)
                </FieldLabel>
                <Textarea
                  id="whatsapp_template"
                  className="min-h-40 font-mono text-xs"
                  placeholder="Deixe em branco para usar o modelo padrão do sistema."
                  disabled={!canEdit}
                  {...form.register('whatsapp_template')}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Pré-visualização</Label>
                <pre className="min-h-40 whitespace-pre-wrap rounded-xl border border-border bg-background p-3.5 font-sans text-xs leading-relaxed text-foreground">
                  {whatsappPreview}
                </pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: Cores */}
        <TabsContent value="theme" className="space-y-6">
          <TabIntro
            title="Aba Cores"
            description="Personaliza a identidade visual do portal público e do painel administrativo. O contraste do texto em botões é ajustado automaticamente."
            tip="Alterar uma cor aqui mostra a prévia na hora; clique em 'Salvar configurações' para gravar para os clientes."
          />
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Paleta de cores</CardTitle>
                <CardDescription>
                  As alterações aparecem imediatamente na tela. Clique em salvar para aplicar no
                  portal público.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canEdit}
                onClick={handleRestorePalette}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Restaurar padrão
              </Button>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {COLOR_FIELDS.map(({ name, label, hint }) => {
                const currentValue = form.watch(name);
                return (
                  <div
                    key={name}
                    className="rounded-2xl border border-border bg-background p-4 space-y-2.5"
                  >
                    <FieldLabel htmlFor={name} tip={hint}>
                      {label}
                    </FieldLabel>
                    <div className="flex items-center gap-2.5">
                      <input
                        type="color"
                        aria-label={`Selecionar ${label}`}
                        value={/^#[0-9a-fA-F]{6}$/.test(currentValue) ? currentValue : '#173D32'}
                        disabled={!canEdit}
                        onChange={(e) =>
                          form.setValue(name, e.target.value.toUpperCase(), { shouldDirty: true })
                        }
                        className="h-11 w-12 shrink-0 cursor-pointer rounded-lg border border-input bg-card p-1"
                      />
                      <Input
                        id={name}
                        disabled={!canEdit}
                        className="font-mono uppercase"
                        {...form.register(name)}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">{hint}</p>
                    {form.formState.errors[name] && (
                      <p className="text-xs text-full-text">
                        {form.formState.errors[name]?.message}
                      </p>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: Operação */}
        <TabsContent value="operation" className="space-y-6">
          <TabIntro
            title="Aba Operação"
            description="Controla como o motor de reservas funciona no dia a dia: fuso horário, aprovação manual ou automática, expiração de pendentes, modo de controle (localização ou mesas), durações e antecedência."
            tip="No modo Manual, reservas pendentes seguram vaga até expirar ou serem aprovadas pela equipe."
          />
          <Card>
            <CardHeader>
              <CardTitle>Parâmetros gerais de reserva</CardTitle>
              <CardDescription>
                Define modo de aprovação, controle de mesas/localizações, duração e fuso horário.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="timezone"
                  tip="Fuso horário usado para calcular 'hoje', antecedência mínima e exibição dos horários nas reservas."
                >
                  Fuso horário
                </FieldLabel>
                <select
                  id="timezone"
                  disabled={!canEdit}
                  className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...form.register('timezone')}
                >
                  {BRAZIL_TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="approval_mode"
                  tip="Automático confirma reservas válidas na hora. Manual deixa cada pedido como 'Pendente' até alguém aprovar no painel."
                >
                  Modo de aprovação
                </FieldLabel>
                <select
                  id="approval_mode"
                  disabled={!canEdit}
                  className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...form.register('approval_mode')}
                >
                  <option value="manual">Manual (fica pendente até aprovação)</option>
                  <option value="auto">Automático (confirma imediatamente)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="pending_expiration_minutes"
                  tip="Por quantos minutos uma solicitação pendente reserva vaga provisoriamente. Após esse prazo, expira automaticamente e libera a vaga."
                >
                  Expiração de pendentes (minutos)
                </FieldLabel>
                <Input
                  id="pending_expiration_minutes"
                  type="number"
                  min={5}
                  max={10080}
                  disabled={!canEdit || watchedApprovalMode === 'auto'}
                  {...form.register('pending_expiration_minutes')}
                />
                <p className="text-[11px] text-muted-foreground">
                  Tempo que uma solicitação pendente reserva capacidade provisória.
                </p>
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="capacity_mode"
                  tip="Modo A valida apenas o total de pessoas de cada ambiente. Modo B exige uma mesa física livre compatível e impede sobreposição na mesma mesa."
                >
                  Modo de controle de capacidade
                </FieldLabel>
                <select
                  id="capacity_mode"
                  disabled={!canEdit}
                  className="flex h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...form.register('capacity_mode')}
                >
                  <option value="location">Modo A — por capacidade da localização</option>
                  <option value="table">Modo B — por mesas individuais</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="default_duration_min"
                  tip="Tempo médio que cada reserva ocupa mesa/capacidade. Ex.: 120 min significa que uma reserva às 12:00 libera o espaço às 14:00."
                >
                  Duração padrão (minutos)
                </FieldLabel>
                <Input
                  id="default_duration_min"
                  type="number"
                  min={15}
                  max={720}
                  disabled={!canEdit}
                  {...form.register('default_duration_min')}
                />
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="slot_interval_min"
                  tip="Espaçamento entre os horários exibidos ao cliente (ex.: 30 min gera 12:00, 12:30, 13:00...)."
                >
                  Intervalo entre horários (minutos)
                </FieldLabel>
                <Input
                  id="slot_interval_min"
                  type="number"
                  min={5}
                  max={240}
                  disabled={!canEdit}
                  {...form.register('slot_interval_min')}
                />
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="min_advance_min"
                  tip="Tempo mínimo de antecedência antes do horário desejado. Ex.: 60 min impede reservar em cima da hora."
                >
                  Antecedência mínima (minutos)
                </FieldLabel>
                <Input
                  id="min_advance_min"
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  {...form.register('min_advance_min')}
                />
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="max_advance_days"
                  tip="Quantos dias para frente no calendário ficam abertos para reserva (ex.: 60 dias)."
                >
                  Antecedência máxima (dias)
                </FieldLabel>
                <Input
                  id="max_advance_days"
                  type="number"
                  min={1}
                  max={365}
                  disabled={!canEdit}
                  {...form.register('max_advance_days')}
                />
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="low_availability_threshold"
                  tip="Define quando um dia fica amarelo ('Poucas vagas') no calendário público. Ex.: 25% marca amarelo quando sobrar até 25% dos horários livres."
                >
                  Alerta de poucas vagas (% restante)
                </FieldLabel>
                <Input
                  id="low_availability_threshold"
                  type="number"
                  min={1}
                  max={99}
                  disabled={!canEdit}
                  {...form.register('low_availability_threshold')}
                />
                <p className="text-[11px] text-muted-foreground">
                  Ex.: 25 indica amarelo quando restar até 25% da capacidade do dia.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: LGPD */}
        <TabsContent value="privacy" className="space-y-6">
          <TabIntro
            title="Aba LGPD"
            description="Define por quanto tempo os dados pessoais de reservas encerradas são mantidos e permite complementar a Política de Privacidade pública com os dados do restaurante."
            tip="Você pode simular e executar a anonimização de registros antigos na aba Auditoria e LGPD."
          />
          <Card>
            <CardHeader>
              <CardTitle>Privacidade e Retenção de Dados (LGPD)</CardTitle>
              <CardDescription>
                Personalize as informações adicionais exibidas na Política de Privacidade pública.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="data_retention_days"
                  tip="Prazo em dias para manter dados pessoais de reservas já encerradas (canceladas, expiradas, concluídas ou no-show) antes de ficarem elegíveis para anonimização."
                >
                  Prazo de retenção (dias)
                </FieldLabel>
                <Input
                  id="data_retention_days"
                  type="number"
                  min={30}
                  max={3650}
                  disabled={!canEdit}
                  className="max-w-xs"
                  {...form.register('data_retention_days')}
                />
              </div>
              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="privacy_policy_text"
                  tip="Texto extra exibido na página pública /privacidade (ex.: razão social, CNPJ e e-mail do responsável pelos dados)."
                >
                  Informações complementares da Política de Privacidade
                </FieldLabel>
                <Textarea
                  id="privacy_policy_text"
                  className="min-h-40"
                  placeholder="Inclua razão social, CNPJ e e-mail/canal de contato para solicitações de titulares de dados..."
                  disabled={!canEdit}
                  {...form.register('privacy_policy_text')}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </form>
  );
}

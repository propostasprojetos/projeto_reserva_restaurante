import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Info, Loader2, Save, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { HelpTip, TabIntro } from '@/components/shared/help-tip';
import { ErrorState, LoadingState } from '@/components/shared/state-views';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/features/auth/auth-context';
import type { CapacityRuleRow } from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';

interface RuleCardItemProps {
  id: string;
  title: string;
  description: string;
  example: string;
  tip: string;
  enabled: boolean;
  onToggle: (checked: boolean) => void;
  value?: number | null;
  onValueChange?: (val: number | null) => void;
  unit?: string;
  disabled?: boolean;
}

function RuleCardItem({
  id,
  title,
  description,
  example,
  tip,
  enabled,
  onToggle,
  value,
  onValueChange,
  unit,
  disabled,
}: RuleCardItemProps) {
  return (
    <Card className={enabled ? 'border-primary/25' : 'opacity-85'}>
      <CardContent className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <Label htmlFor={id} className="text-base font-semibold text-foreground cursor-pointer">
                {title}
              </Label>
              <HelpTip text={tip} />
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
          </div>
          <Switch
            id={id}
            checked={enabled}
            disabled={disabled}
            onCheckedChange={onToggle}
          />
        </div>

        {onValueChange && (
          <div className="flex items-center gap-3">
            <Input
              type="number"
              min={1}
              disabled={disabled || !enabled}
              value={value ?? ''}
              onChange={(e) => {
                const raw = e.target.value;
                onValueChange(raw === '' ? null : Math.max(1, parseInt(raw, 10) || 1));
              }}
              className="max-w-[140px]"
            />
            {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
          </div>
        )}

        <p className="rounded-xl bg-background px-3 py-2 text-[11px] text-muted-foreground">
          <strong>Exemplo:</strong> {example}
        </p>
      </CardContent>
    </Card>
  );
}

export function AdminRulesPage() {
  const { restaurant, adminProfile } = useAuth();
  const queryClient = useQueryClient();

  const rulesQuery = useQuery<CapacityRuleRow | null>({
    queryKey: ['capacity-rules', restaurant?.id],
    enabled: Boolean(restaurant?.id),
    queryFn: async () => {
      if (!restaurant?.id) return null;
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('capacity_rules')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [form, setForm] = useState({
    enable_max_reservations_per_day: false,
    max_reservations_per_day: 20 as number | null,
    enable_max_guests_per_day: false,
    max_guests_per_day: 80 as number | null,
    enable_max_guests_per_res: true,
    max_guests_per_reservation: 20,
    enable_max_reservations_per_slot: false,
    max_reservations_per_slot: 4 as number | null,
    enable_max_concurrent_guests: true,
    max_concurrent_guests: 40,
    enable_location_capacity: true,
    enable_table_capacity: false,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const r = rulesQuery.data;
    if (!r) return;
    setForm({
      enable_max_reservations_per_day: r.enable_max_reservations_per_day,
      max_reservations_per_day: r.max_reservations_per_day,
      enable_max_guests_per_day: r.enable_max_guests_per_day,
      max_guests_per_day: r.max_guests_per_day,
      enable_max_guests_per_res: r.enable_max_guests_per_res,
      max_guests_per_reservation: r.max_guests_per_reservation,
      enable_max_reservations_per_slot: r.enable_max_reservations_per_slot,
      max_reservations_per_slot: r.max_reservations_per_slot,
      enable_max_concurrent_guests: r.enable_max_concurrent_guests,
      max_concurrent_guests: r.max_concurrent_guests,
      enable_location_capacity: r.enable_location_capacity,
      enable_table_capacity: r.enable_table_capacity,
    });
  }, [rulesQuery.data]);

  if (!restaurant || !adminProfile) {
    return <LoadingState label="Carregando regras de capacidade..." />;
  }

  const canEdit = adminProfile.role === 'owner' || adminProfile.role === 'manager';

  const activeCount = [
    form.enable_max_reservations_per_day,
    form.enable_max_guests_per_day,
    form.enable_max_guests_per_res,
    form.enable_max_reservations_per_slot,
    form.enable_max_concurrent_guests,
    form.enable_location_capacity,
    form.enable_table_capacity,
  ].filter(Boolean).length;

  const handleSave = async () => {
    if (!canEdit) {
      toast.error('Apenas proprietários ou gerentes podem alterar as regras.');
      return;
    }

    if (form.enable_max_reservations_per_day && !form.max_reservations_per_day) {
      toast.error('Informe o máximo de reservas por dia.');
      return;
    }
    if (form.enable_max_guests_per_day && !form.max_guests_per_day) {
      toast.error('Informe o máximo de pessoas por dia.');
      return;
    }
    if (form.enable_max_guests_per_res && form.max_guests_per_reservation < 1) {
      toast.error('Informe o máximo de pessoas por reserva.');
      return;
    }
    if (form.enable_max_reservations_per_slot && !form.max_reservations_per_slot) {
      toast.error('Informe o máximo de reservas por horário.');
      return;
    }
    if (form.enable_max_concurrent_guests && form.max_concurrent_guests < 1) {
      toast.error('Informe a capacidade simultânea máxima.');
      return;
    }

    setSaving(true);
    try {
      const sb = requireSupabase();
      const { error } = await sb
        .from('capacity_rules')
        .upsert(
          {
            restaurant_id: restaurant.id,
            ...form,
          },
          { onConflict: 'restaurant_id' }
        );

      if (error) throw error;

      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'capacity_rules.updated',
        entity_type: 'capacity_rules',
        entity_id: rulesQuery.data?.id ?? null,
        metadata: form,
      });

      await queryClient.invalidateQueries({ queryKey: ['capacity-rules', restaurant.id] });
      toast.success('Regras de capacidade salvas com sucesso.');
    } catch {
      toast.error('Não foi possível salvar as regras. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Regras de Capacidade"
        description="Ative apenas os limites que deseja utilizar. Todas as regras ativas são respeitadas simultaneamente pelo servidor."
        actions={
          <Button type="button" onClick={() => void handleSave()} disabled={!canEdit || saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Salvando...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" aria-hidden="true" />
                Salvar regras
              </>
            )}
          </Button>
        }
      />

      <TabIntro
        title="Sobre esta página — Regras de Capacidade"
        description="Este é o coração da flexibilidade do sistema. Ligue ou desligue cada regra conforme o funcionamento do restaurante; todas as regras ligadas são verificadas ao mesmo tempo no banco de dados."
        tip="Para alterar um limite apenas em um feriado ou evento especial, use a aba Bloqueios e Exceções."
      />

      <Card className="bg-primary/5 border-primary/15">
        <CardHeader className="py-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
              <CardTitle className="text-sm">
                {activeCount} regra(s) ativa(s) simultaneamente
              </CardTitle>
            </div>
            <Link
              to="/admin/bloqueios"
              className="text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              Configurar exceções por data →
            </Link>
          </div>
          <CardDescription className="text-xs">
            As exceções cadastradas em datas especiais prevalecem somente sobre o limite
            substituído, mantendo as demais regras ativas.
          </CardDescription>
        </CardHeader>
      </Card>

      {rulesQuery.isLoading ? (
        <LoadingState label="Carregando regras..." />
      ) : rulesQuery.isError ? (
        <ErrorState onRetry={() => void rulesQuery.refetch()} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <RuleCardItem
            id="rule-res-day"
            title="Máximo de reservas por dia"
            description="Limita a quantidade total de reservas válidas (pendentes ou confirmadas) na mesma data."
            example="Com limite 4, após 4 reservas registradas no dia, novas solicitações são bloqueadas."
            tip="Use quando quiser controlar o número de grupos/mesas atendidos no dia, independentemente do tamanho de cada grupo."
            enabled={form.enable_max_reservations_per_day}
            onToggle={(v) => setForm((p) => ({ ...p, enable_max_reservations_per_day: v }))}
            value={form.max_reservations_per_day}
            onValueChange={(v) => setForm((p) => ({ ...p, max_reservations_per_day: v }))}
            unit="reservas/dia"
            disabled={!canEdit}
          />

          <RuleCardItem
            id="rule-guests-day"
            title="Máximo de pessoas por dia"
            description="Limita a soma total de convidados de todas as reservas válidas na data."
            example="Com limite 40 e 30 pessoas já reservadas, uma nova de 15 é rejeitada e uma de 10 é aceita."
            tip="Ideal para controlar o volume total de clientes no dia conforme sua equipe ou estoque."
            enabled={form.enable_max_guests_per_day}
            onToggle={(v) => setForm((p) => ({ ...p, enable_max_guests_per_day: v }))}
            value={form.max_guests_per_day}
            onValueChange={(v) => setForm((p) => ({ ...p, max_guests_per_day: v }))}
            unit="pessoas/dia"
            disabled={!canEdit}
          />

          <RuleCardItem
            id="rule-guests-res"
            title="Máximo de pessoas por reserva"
            description="Define o tamanho máximo permitido para uma única solicitação de reserva."
            example="Com limite 20, reservas para 21 ou mais pessoas são bloqueadas."
            tip="Grupos maiores que esse limite podem ser encaminhados para contato direto pelo WhatsApp."
            enabled={form.enable_max_guests_per_res}
            onToggle={(v) => setForm((p) => ({ ...p, enable_max_guests_per_res: v }))}
            value={form.max_guests_per_reservation}
            onValueChange={(v) =>
              setForm((p) => ({ ...p, max_guests_per_reservation: v ?? 1 }))
            }
            unit="pessoas/reserva"
            disabled={!canEdit}
          />

          <RuleCardItem
            id="rule-res-slot"
            title="Máximo de reservas por horário"
            description="Controla quantas reservas podem iniciar no mesmo horário (ex.: às 12:00)."
            example="Com limite 3 às 12:00, a 4ª solicitação para 12:00 é redirecionada para outro horário."
            tip="Ajuda a evitar que todos os grupos cheguem no mesmo minuto e sobrecarreguem a cozinha/recepção."
            enabled={form.enable_max_reservations_per_slot}
            onToggle={(v) => setForm((p) => ({ ...p, enable_max_reservations_per_slot: v }))}
            value={form.max_reservations_per_slot}
            onValueChange={(v) => setForm((p) => ({ ...p, max_reservations_per_slot: v }))}
            unit="reservas/horário"
            disabled={!canEdit}
          />

          <RuleCardItem
            id="rule-concurrent"
            title="Capacidade simultânea"
            description="Calcula quantas pessoas estarão no restaurante ao mesmo tempo usando a duração real de cada reserva (sweep-line)."
            example="Limite 40: duas reservas de 20 pessoas das 12h às 14h bloqueiam 12h30, mas liberam 14h."
            tip="Garante que a soma real de pessoas presentes ao mesmo tempo nunca ultrapasse a lotação da casa."
            enabled={form.enable_max_concurrent_guests}
            onToggle={(v) => setForm((p) => ({ ...p, enable_max_concurrent_guests: v }))}
            value={form.max_concurrent_guests}
            onValueChange={(v) => setForm((p) => ({ ...p, max_concurrent_guests: v ?? 1 }))}
            unit="pessoas ao mesmo tempo"
            disabled={!canEdit}
          />

          <RuleCardItem
            id="rule-location"
            title="Capacidade por localização (Modo A)"
            description="Respeita individualmente o limite de pessoas de cada ambiente cadastrado (Varanda, Área interna, Jardim etc.)."
            example="Varanda com limite de 15 pessoas impede reservas sobrepostas que ultrapassem 15 lugares."
            tip="A capacidade de cada ambiente é definida na página Localizações e Mesas."
            enabled={form.enable_location_capacity}
            onToggle={(v) => setForm((p) => ({ ...p, enable_location_capacity: v }))}
            disabled={!canEdit}
          />

          <RuleCardItem
            id="rule-table"
            title="Alocação por mesas individuais (Modo B)"
            description="Exige uma mesa física livre compatível com a quantidade de pessoas e impede sobreposição na mesma mesa (constraint PostgreSQL)."
            example="Também é ativado automaticamente se o modo em Configurações estiver como 'Modo B'."
            tip="Cadastre as mesas na aba Mesas em Localizações e Mesas antes de ativar esta regra."
            enabled={form.enable_table_capacity}
            onToggle={(v) => setForm((p) => ({ ...p, enable_table_capacity: v }))}
            disabled={!canEdit}
          />

          <Card className="bg-background border-dashed">
            <CardContent className="flex h-full flex-col justify-center gap-2 p-5 text-xs text-muted-foreground leading-relaxed">
              <div className="flex items-center gap-2 text-foreground font-semibold">
                <Info className="h-4 w-4 text-primary" aria-hidden="true" />
                Garantia técnica no PostgreSQL
              </div>
              <p>
                Todas as validações acima são executadas no servidor dentro de transações com{' '}
                <code>pg_advisory_xact_lock</code>. Mesmo que duas pessoas cliquem em reservar no
                mesmo instante, o sistema impede excesso de capacidade.
              </p>
              <p>
                Reservas pendentes válidas reservam vagas provisoriamente; após expirar ou serem
                canceladas, a capacidade volta automaticamente.
              </p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

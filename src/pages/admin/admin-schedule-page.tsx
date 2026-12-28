import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Clock,
  Copy,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { FieldLabel, HelpTip, TabIntro } from '@/components/shared/help-tip';
import { ErrorState, LoadingState } from '@/components/shared/state-views';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/features/auth/auth-context';
import {
  WEEKDAYS,
  buildSuggestedSchedule,
  normalizeTimeHHMM,
  previewShiftSlots,
  validateShifts,
  type DayShift,
} from '@/features/schedule/schedule-utils';
import { useOperatingHours } from '@/features/schedule/use-operating-hours';
import { requireSupabase } from '@/lib/supabase';

export function AdminSchedulePage() {
  const { restaurant, adminProfile, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const hoursQuery = useOperatingHours(restaurant?.id);

  const [shifts, setShifts] = useState<DayShift[]>([]);
  const [defaultDurationMin, setDefaultDurationMin] = useState(120);
  const [slotIntervalMin, setSlotIntervalMin] = useState(30);
  const [minAdvanceMin, setMinAdvanceMin] = useState(60);
  const [maxAdvanceDays, setMaxAdvanceDays] = useState(60);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!restaurant) return;
    setDefaultDurationMin(restaurant.default_duration_min);
    setSlotIntervalMin(restaurant.slot_interval_min);
    setMinAdvanceMin(restaurant.min_advance_min);
    setMaxAdvanceDays(restaurant.max_advance_days);
  }, [restaurant]);

  useEffect(() => {
    if (!hoursQuery.data) return;
    setShifts(
      hoursQuery.data.map((row) => ({
        localId: row.id,
        id: row.id,
        day_of_week: row.day_of_week,
        open_time: normalizeTimeHHMM(row.open_time),
        close_time: normalizeTimeHHMM(row.close_time),
        slot_step_min: row.slot_step_min,
        active: row.active,
      }))
    );
    setDirty(false);
  }, [hoursQuery.data]);

  const shiftsByDay = useMemo(() => {
    const map = new Map<number, DayShift[]>();
    for (const { day } of WEEKDAYS) {
      map.set(day, []);
    }
    for (const shift of shifts) {
      const list = map.get(shift.day_of_week) ?? [];
      list.push(shift);
      map.set(shift.day_of_week, list);
    }
    return map;
  }, [shifts]);

  if (!restaurant || !adminProfile) {
    return <LoadingState label="Carregando horários de funcionamento..." />;
  }

  const canEdit = adminProfile.role === 'owner' || adminProfile.role === 'manager';

  const markDirty = () => setDirty(true);

  const addShift = (dayOfWeek: number) => {
    const existing = shiftsByDay.get(dayOfWeek) ?? [];
    const defaultOpen = existing.length === 0 ? '11:00' : '18:00';
    const defaultClose = existing.length === 0 ? '15:00' : '23:00';
    setShifts((prev) => [
      ...prev,
      {
        localId: crypto.randomUUID(),
        day_of_week: dayOfWeek,
        open_time: defaultOpen,
        close_time: defaultClose,
        slot_step_min: null,
        active: true,
      },
    ]);
    markDirty();
  };

  const updateShift = (localId: string, patch: Partial<DayShift>) => {
    setShifts((prev) => prev.map((s) => (s.localId === localId ? { ...s, ...patch } : s)));
    markDirty();
  };

  const removeShift = (localId: string) => {
    setShifts((prev) => prev.filter((s) => s.localId !== localId));
    markDirty();
  };

  const copyDayToAllWeekdays = (sourceDay: number) => {
    const sourceShifts = (shiftsByDay.get(sourceDay) ?? []).map((s) => ({
      open_time: s.open_time,
      close_time: s.close_time,
      slot_step_min: s.slot_step_min,
      active: s.active,
    }));

    if (sourceShifts.length === 0) {
      toast.info('Adicione pelo menos um turno neste dia antes de copiar.');
      return;
    }

    const targets = [2, 3, 4, 5]; // Ter a Sex
    setShifts((prev) => {
      const kept = prev.filter((s) => s.day_of_week === sourceDay || !targets.includes(s.day_of_week));
      const cloned: DayShift[] = [];
      for (const day of targets) {
        if (day === sourceDay) continue;
        for (const src of sourceShifts) {
          cloned.push({
            localId: crypto.randomUUID(),
            day_of_week: day,
            ...src,
          });
        }
      }
      return [...kept, ...cloned];
    });
    markDirty();
    toast.success('Turnos copiados para terça a sexta-feira. Clique em Salvar para confirmar.');
  };

  const applySuggested = () => {
    if (
      shifts.length > 0 &&
      !window.confirm('Substituir os turnos atuais no editor pelo modelo sugerido?')
    ) {
      return;
    }
    setShifts(buildSuggestedSchedule());
    markDirty();
    toast.info('Modelo sugerido carregado. Revise os horários e clique em "Salvar horários".');
  };

  const handleSave = async () => {
    if (!canEdit) {
      toast.error('Apenas proprietários ou gerentes podem alterar os horários.');
      return;
    }

    if (defaultDurationMin < 15 || defaultDurationMin > 720) {
      toast.error('A duração padrão deve ficar entre 15 e 720 minutos.');
      return;
    }
    if (slotIntervalMin < 5 || slotIntervalMin > 240) {
      toast.error('O intervalo entre horários deve ficar entre 5 e 240 minutos.');
      return;
    }
    if (minAdvanceMin < 0) {
      toast.error('A antecedência mínima não pode ser negativa.');
      return;
    }
    if (maxAdvanceDays < 1 || maxAdvanceDays > 365) {
      toast.error('A antecedência máxima deve ficar entre 1 e 365 dias.');
      return;
    }

    const validationError = validateShifts(shifts);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setSaving(true);
    try {
      const sb = requireSupabase();

      // 1. Atualiza parâmetros de agenda no restaurante
      const { error: restErr } = await sb
        .from('restaurants')
        .update({
          default_duration_min: defaultDurationMin,
          slot_interval_min: slotIntervalMin,
          min_advance_min: minAdvanceMin,
          max_advance_days: maxAdvanceDays,
        })
        .eq('id', restaurant.id);

      if (restErr) throw restErr;

      // 2. Sincroniza operating_hours (remove excluídos, atualiza existentes, insere novos)
      const originalIds = new Set((hoursQuery.data ?? []).map((row) => row.id));
      const keptIds = new Set(shifts.filter((s) => s.id).map((s) => s.id as string));
      const idsToDelete = [...originalIds].filter((id) => !keptIds.has(id));

      if (idsToDelete.length > 0) {
        const { error: delErr } = await sb
          .from('operating_hours')
          .delete()
          .in('id', idsToDelete);
        if (delErr) throw delErr;
      }

      const toUpdate = shifts.filter((s) => s.id);
      for (const s of toUpdate) {
        const { error: updErr } = await sb
          .from('operating_hours')
          .update({
            day_of_week: s.day_of_week,
            open_time: s.open_time,
            close_time: s.close_time,
            slot_step_min: s.slot_step_min,
            active: s.active,
          })
          .eq('id', s.id as string);
        if (updErr) throw updErr;
      }

      const toInsert = shifts
        .filter((s) => !s.id)
        .map((s) => ({
          restaurant_id: restaurant.id,
          day_of_week: s.day_of_week,
          open_time: s.open_time,
          close_time: s.close_time,
          slot_step_min: s.slot_step_min,
          active: s.active,
        }));

      if (toInsert.length > 0) {
        const { error: insErr } = await sb.from('operating_hours').insert(toInsert);
        if (insErr) throw insErr;
      }

      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'schedule.updated',
        entity_type: 'operating_hours',
        entity_id: restaurant.id,
        metadata: {
          shifts_count: shifts.length,
          active_shifts: shifts.filter((s) => s.active).length,
          default_duration_min: defaultDurationMin,
          slot_interval_min: slotIntervalMin,
          min_advance_min: minAdvanceMin,
          max_advance_days: maxAdvanceDays,
        },
      });

      await Promise.all([
        refreshProfile(),
        queryClient.invalidateQueries({ queryKey: ['operating-hours', restaurant.id] }),
        queryClient.invalidateQueries({ queryKey: ['public-restaurant'] }),
      ]);

      setDirty(false);
      toast.success('Horários de funcionamento salvos com sucesso.');
    } catch {
      toast.error('Não foi possível salvar os horários. Verifique os campos e tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Horários de Funcionamento"
        description="Configure dias abertos, múltiplos turnos por dia, duração das reservas e antecedência."
        actions={
          <>
            {canEdit && (
              <Button type="button" variant="outline" onClick={applySuggested} disabled={saving}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Carregar modelo sugerido
              </Button>
            )}
            <Button type="button" onClick={() => void handleSave()} disabled={!canEdit || saving}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Salvando...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Salvar horários
                </>
              )}
            </Button>
          </>
        }
      />

      <TabIntro
        title="Sobre esta página — Horários de Funcionamento"
        description="Configure quais dias da semana o restaurante abre e os turnos disponíveis (você pode cadastrar mais de um turno no mesmo dia, como almoço e jantar). Dias sem turno ativo aparecem como fechados (cinza) no calendário público."
        tip="Use 'Carregar modelo sugerido' para começar rápido ou 'Copiar p/ ter–sex' para replicar horários de almoço/jantar."
      />

      {dirty && (
        <div
          role="status"
          className="rounded-xl border border-low-border bg-low-bg px-4 py-2.5 text-xs font-medium text-low-text"
        >
          Você possui alterações não salvas nos horários de funcionamento.
        </div>
      )}

      {/* Parâmetros globais */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
            Regras de duração e antecedência
          </CardTitle>
          <CardDescription>
            Esses valores são compartilhados com Configurações e usados no cálculo dos horários
            disponíveis.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <FieldLabel
              htmlFor="sched-duration"
              tip="Quanto tempo cada reserva permanece ocupando a capacidade/mesa antes de liberar para outro cliente."
            >
              Duração padrão (min)
            </FieldLabel>
            <Input
              id="sched-duration"
              type="number"
              min={15}
              max={720}
              disabled={!canEdit}
              value={defaultDurationMin}
              onChange={(e) => {
                setDefaultDurationMin(Number(e.target.value));
                markDirty();
              }}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel
              htmlFor="sched-interval"
              tip="Passo padrão entre um horário inicial e o próximo (ex.: 30 min mostra 12:00, 12:30, 13:00...)."
            >
              Intervalo padrão (min)
            </FieldLabel>
            <Input
              id="sched-interval"
              type="number"
              min={5}
              max={240}
              disabled={!canEdit}
              value={slotIntervalMin}
              onChange={(e) => {
                setSlotIntervalMin(Number(e.target.value));
                markDirty();
              }}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel
              htmlFor="sched-min-adv"
              tip="Quantos minutos antes do horário o cliente precisa solicitar a reserva (ex.: 60 min)."
            >
              Antecedência mínima (min)
            </FieldLabel>
            <Input
              id="sched-min-adv"
              type="number"
              min={0}
              disabled={!canEdit}
              value={minAdvanceMin}
              onChange={(e) => {
                setMinAdvanceMin(Number(e.target.value));
                markDirty();
              }}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel
              htmlFor="sched-max-adv"
              tip="Quantos dias futuros ficam liberados no calendário público."
            >
              Antecedência máxima (dias)
            </FieldLabel>
            <Input
              id="sched-max-adv"
              type="number"
              min={1}
              max={365}
              disabled={!canEdit}
              value={maxAdvanceDays}
              onChange={(e) => {
                setMaxAdvanceDays(Number(e.target.value));
                markDirty();
              }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Dias e turnos */}
      {hoursQuery.isLoading ? (
        <LoadingState label="Carregando turnos cadastrados..." />
      ) : hoursQuery.isError ? (
        <ErrorState onRetry={() => void hoursQuery.refetch()} />
      ) : (
        <div className="space-y-4">
          {WEEKDAYS.map(({ day, label }) => {
            const dayShifts = (shiftsByDay.get(day) ?? []).sort((a, b) =>
              a.open_time.localeCompare(b.open_time)
            );
            const hasActiveShift = dayShifts.some((s) => s.active);

            return (
              <Card key={day}>
                <CardHeader className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <CardTitle className="text-base">{label}</CardTitle>
                    <Badge
                      className={
                        hasActiveShift
                          ? 'border bg-available-bg text-available-text border-available-border'
                          : 'border bg-closed-bg text-closed-text border-closed-border'
                      }
                    >
                      {hasActiveShift ? 'Aberto' : 'Fechado'}
                    </Badge>
                  </div>

                  {canEdit && (
                    <div className="flex flex-wrap gap-2">
                      {dayShifts.length > 0 && day >= 2 && day <= 5 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => copyDayToAllWeekdays(day)}
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copiar p/ ter–sex
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => addShift(day)}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Adicionar turno
                      </Button>
                    </div>
                  )}
                </CardHeader>

                <CardContent className="space-y-3">
                  {dayShifts.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border bg-background/60 px-4 py-3 text-xs text-muted-foreground">
                      Sem turnos configurados — o restaurante ficará fechado neste dia.
                    </p>
                  ) : (
                    dayShifts.map((shift) => {
                      const previewSlots = previewShiftSlots(
                        shift,
                        slotIntervalMin,
                        defaultDurationMin
                      );

                      return (
                        <div
                          key={shift.localId}
                          className="rounded-2xl border border-border bg-background p-4 space-y-3"
                        >
                          <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                            <div className="sm:col-span-3 space-y-1">
                              <FieldLabel
                                htmlFor={`open-${shift.localId}`}
                                className="text-xs"
                                tip="Horário de início em que o restaurante passa a aceitar reservas neste turno."
                              >
                                Abertura
                              </FieldLabel>
                              <Input
                                id={`open-${shift.localId}`}
                                type="time"
                                disabled={!canEdit}
                                value={shift.open_time}
                                onChange={(e) =>
                                  updateShift(shift.localId, { open_time: e.target.value })
                                }
                              />
                            </div>

                            <div className="sm:col-span-3 space-y-1">
                              <FieldLabel
                                htmlFor={`close-${shift.localId}`}
                                className="text-xs"
                                tip="Horário limite de encerramento do turno. Uma reserva só é exibida se terminar até este horário."
                              >
                                Fechamento
                              </FieldLabel>
                              <Input
                                id={`close-${shift.localId}`}
                                type="time"
                                disabled={!canEdit}
                                value={shift.close_time}
                                onChange={(e) =>
                                  updateShift(shift.localId, { close_time: e.target.value })
                                }
                              />
                            </div>

                            <div className="sm:col-span-3 space-y-1">
                              <FieldLabel
                                htmlFor={`step-${shift.localId}`}
                                className="text-xs"
                                tip="Se quiser um passo diferente só neste turno (ex.: 60 min no jantar), preencha aqui. Vazio usa o intervalo padrão."
                              >
                                Intervalo opcional (min)
                              </FieldLabel>
                              <Input
                                id={`step-${shift.localId}`}
                                type="number"
                                min={5}
                                max={240}
                                placeholder={`Padrão (${slotIntervalMin})`}
                                disabled={!canEdit}
                                value={shift.slot_step_min ?? ''}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  updateShift(shift.localId, {
                                    slot_step_min: raw === '' ? null : Number(raw),
                                  });
                                }}
                              />
                            </div>

                            <div className="sm:col-span-3 flex items-center justify-between sm:justify-end gap-3 pb-1">
                              <div className="flex items-center gap-2">
                                <Switch
                                  id={`active-${shift.localId}`}
                                  checked={shift.active}
                                  disabled={!canEdit}
                                  onCheckedChange={(checked) =>
                                    updateShift(shift.localId, { active: checked })
                                  }
                                />
                                <Label htmlFor={`active-${shift.localId}`} className="text-xs">
                                  {shift.active ? 'Ativo' : 'Pausado'}
                                </Label>
                                <HelpTip
                                  text="Desative para pausar temporariamente este turno sem precisar apagá-lo."
                                  align="right"
                                />
                              </div>

                              {canEdit && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  title="Remover turno"
                                  onClick={() => removeShift(shift.localId)}
                                  className="text-muted-foreground hover:bg-full-bg hover:text-full-text"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              )}
                            </div>
                          </div>

                          {/* Prévia de horários disponíveis */}
                          {shift.active && (
                            <div className="pt-1">
                              <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                                Prévia de horários de início (considerando {defaultDurationMin} min
                                de permanência até {shift.close_time}):
                              </p>
                              {previewSlots.length === 0 ? (
                                <p className="text-[11px] text-full-text">
                                  Nenhum horário cabe nesse intervalo com a duração padrão atual.
                                </p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {previewSlots.map((slot) => (
                                    <span
                                      key={slot}
                                      className="rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-mono text-foreground"
                                    >
                                      {slot}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

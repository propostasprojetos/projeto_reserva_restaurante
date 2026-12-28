import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Clock,
  Edit3,
  Plus,
  Power,
  RotateCcw,
  Sparkles,
  Tag,
  Timer,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { TabIntro } from '@/components/shared/help-tip';
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/state-views';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/features/auth/auth-context';
import { ENTITY_STATUS_META } from '@/features/locations/locations-schema';
import { formatDurationLabel } from '@/features/reasons/duration-utils';
import { ReasonDialog, type ReasonSavePayload } from '@/features/reasons/reason-dialog';
import { useDurationAnalytics, useReservationReasons } from '@/features/reasons/use-reasons';
import type { EntityStatus, ReservationReasonRow } from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

export function AdminReasonsPage() {
  const { restaurant, adminProfile, refreshProfile } = useAuth();
  const queryClient = useQueryClient();

  const reasonsQuery = useReservationReasons(restaurant?.id);
  const analyticsQuery = useDurationAnalytics(restaurant?.id);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingReason, setEditingReason] = useState<ReservationReasonRow | null>(null);
  const [applying, setApplying] = useState(false);

  if (!restaurant || !adminProfile) {
    return <LoadingState label="Carregando motivos e análises..." />;
  }

  const canEdit = adminProfile.role === 'owner' || adminProfile.role === 'manager';
  const reasons = reasonsQuery.data ?? [];
  const analytics = analyticsQuery.data;

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['reservation-reasons', restaurant.id] }),
      queryClient.invalidateQueries({ queryKey: ['public-reservation-reasons', restaurant.id] }),
      queryClient.invalidateQueries({ queryKey: ['duration-analytics', restaurant.id] }),
      queryClient.invalidateQueries({ queryKey: ['month-availability', restaurant.id] }),
      queryClient.invalidateQueries({ queryKey: ['available-slots', restaurant.id] }),
    ]);
  };

  const handleSaveReason = async (payload: ReasonSavePayload, editingId?: string) => {
    const sb = requireSupabase();
    if (editingId) {
      const { error } = await sb
        .from('reservation_reasons')
        .update(payload)
        .eq('id', editingId);
      if (error) {
        toast.error('Erro ao atualizar motivo.');
        throw error;
      }
      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'reason.updated',
        entity_type: 'reservation_reasons',
        entity_id: editingId,
        metadata: { ...payload },
      });
      toast.success('Motivo atualizado com sucesso.');
    } else {
      const { data, error } = await sb
        .from('reservation_reasons')
        .insert({ ...payload, restaurant_id: restaurant.id, status: 'active' })
        .select('id')
        .single();
      if (error) {
        toast.error('Erro ao cadastrar motivo.');
        throw error;
      }
      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'reason.created',
        entity_type: 'reservation_reasons',
        entity_id: data.id,
        metadata: { ...payload },
      });
      toast.success('Motivo cadastrado com sucesso.');
    }
    await invalidateAll();
  };

  const handleStatusChange = async (reason: ReservationReasonRow, nextStatus: EntityStatus) => {
    const sb = requireSupabase();
    const { error } = await sb
      .from('reservation_reasons')
      .update({ status: nextStatus })
      .eq('id', reason.id);
    if (error) {
      toast.error('Não foi possível alterar o status do motivo.');
      return;
    }
    await sb.from('audit_logs').insert({
      restaurant_id: restaurant.id,
      user_id: adminProfile.id,
      action: `reason.${nextStatus}`,
      entity_type: 'reservation_reasons',
      entity_id: reason.id,
      metadata: { name: reason.name, previous_status: reason.status, new_status: nextStatus },
    });
    toast.success(`Motivo "${reason.name}" atualizado.`);
    await invalidateAll();
  };

  const handleApplyDefaultDuration = async (suggestedMin: number) => {
    if (!canEdit) return;
    if (
      !window.confirm(
        `Aplicar ${suggestedMin} min (${formatDurationLabel(suggestedMin)}) como nova duração padrão do restaurante?\n\nIsso valerá para novas reservas sem motivo com duração própria.`
      )
    ) {
      return;
    }
    setApplying(true);
    try {
      const sb = requireSupabase();
      const { error } = await sb
        .from('restaurants')
        .update({ default_duration_min: suggestedMin })
        .eq('id', restaurant.id);
      if (error) throw error;

      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'settings.duration_applied_from_analytics',
        entity_type: 'restaurants',
        entity_id: restaurant.id,
        metadata: {
          previous_duration_min: restaurant.default_duration_min,
          new_duration_min: suggestedMin,
        },
      });

      await refreshProfile();
      await invalidateAll();
      toast.success(`Duração padrão atualizada para ${formatDurationLabel(suggestedMin)}.`);
    } catch {
      toast.error('Erro ao aplicar duração padrão.');
    } finally {
      setApplying(false);
    }
  };

  const handleApplyReasonDuration = async (
    reasonId: string,
    reasonName: string,
    suggestedMin: number
  ) => {
    if (!canEdit) return;
    if (
      !window.confirm(
        `Aplicar ${suggestedMin} min (${formatDurationLabel(suggestedMin)}) como duração estimada para "${reasonName}"?`
      )
    ) {
      return;
    }
    setApplying(true);
    try {
      const sb = requireSupabase();
      const { error } = await sb
        .from('reservation_reasons')
        .update({ suggested_duration_min: suggestedMin })
        .eq('id', reasonId);
      if (error) throw error;

      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'reason.duration_applied_from_analytics',
        entity_type: 'reservation_reasons',
        entity_id: reasonId,
        metadata: { reason_name: reasonName, suggested_duration_min: suggestedMin },
      });

      await invalidateAll();
      toast.success(
        `Duração de "${reasonName}" atualizada para ${formatDurationLabel(suggestedMin)}.`
      );
    } catch {
      toast.error('Erro ao aplicar duração ao motivo.');
    } finally {
      setApplying(false);
    }
  };

  const overall = analytics?.overall;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Motivos e Permanência"
        description="Cadastre ocasiões opcionais (aniversário, casamento, confraternização...) e acompanhe o tempo real que os clientes permanecem."
      />

      <Tabs defaultValue="reasons">
        <TabsList className="w-full overflow-x-auto justify-start sm:w-auto">
          <TabsTrigger value="reasons" className="gap-2">
            <Tag className="h-4 w-4" aria-hidden="true" />
            Motivos de reserva ({reasons.filter((r) => r.status === 'active').length})
          </TabsTrigger>
          <TabsTrigger value="analytics" className="gap-2">
            <Timer className="h-4 w-4" aria-hidden="true" />
            Tempo real de permanência
          </TabsTrigger>
        </TabsList>

        {/* ABA 1: MOTIVOS */}
        <TabsContent value="reasons" className="space-y-4">
          <TabIntro
            title="Aba Motivos de Reserva"
            description="Crie a lista opcional de ocasiões que aparece no formulário público (ex.: Aniversário, Casamento, Almoço de família, Reunião). Cada motivo pode ter sua própria duração estimada para otimizar o uso das mesas."
            tip="Se deixar a duração de um motivo em branco, o sistema usa automaticamente a duração padrão do restaurante."
          />

          <div className="flex justify-end">
            <Button
              disabled={!canEdit}
              onClick={() => {
                setEditingReason(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo motivo
            </Button>
          </div>

          {reasonsQuery.isLoading ? (
            <LoadingState label="Carregando motivos..." />
          ) : reasonsQuery.isError ? (
            <ErrorState
              description="Não foi possível carregar. Verifique se a migration 0006 foi aplicada no Supabase."
              onRetry={() => void reasonsQuery.refetch()}
            />
          ) : reasons.length === 0 ? (
            <EmptyState
              icon={Tag}
              title="Nenhum motivo cadastrado"
              description="Cadastre ocasiões como Aniversário, Casamento ou Confraternização para que os clientes possam selecionar opcionalmente na reserva."
              actionLabel={canEdit ? 'Cadastrar primeiro motivo' : undefined}
              onAction={
                canEdit
                  ? () => {
                      setEditingReason(null);
                      setDialogOpen(true);
                    }
                  : undefined
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Motivo</TableHead>
                    <TableHead>Duração estimada</TableHead>
                    <TableHead>Ordem</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reasons.map((r) => {
                    const meta = ENTITY_STATUS_META[r.status];
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="min-w-[200px]">
                          <p className="font-semibold text-foreground">{r.name}</p>
                          {r.description && (
                            <p className="text-xs text-muted-foreground mt-0.5">{r.description}</p>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {r.suggested_duration_min ? (
                            <Badge variant="accent">
                              {r.suggested_duration_min} min (
                              {formatDurationLabel(r.suggested_duration_min)})
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Padrão ({formatDurationLabel(restaurant.default_duration_min)})
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{r.sort_order}</TableCell>
                        <TableCell>
                          <Badge className={cn('border', meta.badgeClass)}>{meta.label}</Badge>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {canEdit && (
                            <div className="inline-flex gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                title="Editar"
                                onClick={() => {
                                  setEditingReason(r);
                                  setDialogOpen(true);
                                }}
                              >
                                <Edit3 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                              {r.status === 'active' ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  title="Desativar"
                                  onClick={() => void handleStatusChange(r, 'inactive')}
                                >
                                  <Power className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  title="Reativar"
                                  onClick={() => void handleStatusChange(r, 'active')}
                                >
                                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              )}
                              {r.status !== 'archived' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  title="Arquivar"
                                  onClick={() => void handleStatusChange(r, 'archived')}
                                  className="text-muted-foreground hover:bg-full-bg hover:text-full-text"
                                >
                                  <Archive className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              )}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* ABA 2: ANALYTICS DE PERMANÊNCIA */}
        <TabsContent value="analytics" className="space-y-6">
          <TabIntro
            title="Aba Tempo Real de Permanência"
            description="Conforme a equipe registra a chegada e a saída real dos grupos em Reservas (ex.: chegou 14:00 e saiu 17:30 = 210 min), o sistema calcula a média e a mediana reais — geral, por motivo e por tamanho do grupo."
            tip="A mediana é usada na sugestão inteligente (arredondada de 15 em 15 min) para que uma mesa fora da curva não distorça seu planejamento. Nada muda sem sua confirmação!"
          />

          {analyticsQuery.isLoading ? (
            <LoadingState label="Calculando estatísticas de permanência..." />
          ) : analyticsQuery.isError ? (
            <ErrorState
              description="Não foi possível calcular. Verifique se a migration 0006 foi aplicada no Supabase."
              onRetry={() => void analyticsQuery.refetch()}
            />
          ) : !overall || overall.sample_count === 0 ? (
            <EmptyState
              icon={Timer}
              title="Ainda sem registros de chegada e saída"
              description="Abra qualquer reserva em 'Reservas' e use os botões 'Registrar chegada' e 'Registrar saída' para começar a alimentar o cálculo automático da duração padrão."
            />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  title="Amostras medidas"
                  value={overall.sample_count}
                  icon={Users}
                  hint={`Mín: ${formatDurationLabel(overall.min_min)} • Máx: ${formatDurationLabel(overall.max_min)}`}
                />
                <StatCard
                  title="Média geral real"
                  value={formatDurationLabel(overall.avg_min)}
                  icon={Clock}
                  hint={`${overall.avg_min} min`}
                />
                <StatCard
                  title="Mediana recomendada"
                  value={formatDurationLabel(overall.median_min)}
                  icon={Timer}
                  hint={`${overall.median_min} min (sem outliers)`}
                />
                <StatCard
                  title="Duração padrão atual"
                  value={formatDurationLabel(restaurant.default_duration_min)}
                  icon={Sparkles}
                  hint={`${restaurant.default_duration_min} min`}
                />
              </div>

              {overall.suggested_min && overall.suggested_min !== restaurant.default_duration_min && (
                <Card className="border-accent/40 bg-accent/10">
                  <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                        Sugestão inteligente de duração padrão:{' '}
                        <span className="text-primary">
                          {overall.suggested_min} min ({formatDurationLabel(overall.suggested_min)})
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Baseado em {overall.sample_count} reserva(s) concluída(s) com saída real
                        registrada (arredondado para múltiplos de 15 min).
                      </p>
                    </div>
                    {canEdit && (
                      <Button
                        type="button"
                        disabled={applying}
                        onClick={() => void handleApplyDefaultDuration(overall.suggested_min!)}
                      >
                        Aplicar como padrão
                      </Button>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Tabela por motivo */}
              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle className="text-base">Permanência por motivo da reserva</CardTitle>
                  <CardDescription>
                    Compare a duração configurada com o tempo real medido em cada ocasião.
                  </CardDescription>
                </CardHeader>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Motivo</TableHead>
                      <TableHead>Amostras</TableHead>
                      <TableHead>Média real</TableHead>
                      <TableHead>Mediana</TableHead>
                      <TableHead>Configurado</TableHead>
                      <TableHead className="text-right">Sugestão</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(analytics?.by_reason ?? []).map((row) => (
                      <TableRow key={row.reason_id ?? 'none'}>
                        <TableCell className="font-semibold">{row.reason_name}</TableCell>
                        <TableCell>{row.sample_count}</TableCell>
                        <TableCell>
                          {row.avg_min} min ({formatDurationLabel(row.avg_min)})
                        </TableCell>
                        <TableCell>{formatDurationLabel(row.median_min)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {row.configured_duration_min
                            ? formatDurationLabel(row.configured_duration_min)
                            : 'Padrão'}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {row.reason_id && row.suggested_min && canEdit ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={applying}
                              onClick={() =>
                                void handleApplyReasonDuration(
                                  row.reason_id!,
                                  row.reason_name,
                                  row.suggested_min!
                                )
                              }
                            >
                              Aplicar {formatDurationLabel(row.suggested_min)}
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {row.suggested_min ? formatDurationLabel(row.suggested_min) : '—'}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>

              {/* Tabela por tamanho do grupo */}
              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle className="text-base">Permanência por tamanho do grupo</CardTitle>
                  <CardDescription>
                    Grupos maiores costumam permanecer mais tempo à mesa.
                  </CardDescription>
                </CardHeader>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Faixa de pessoas</TableHead>
                      <TableHead>Amostras</TableHead>
                      <TableHead>Média real</TableHead>
                      <TableHead>Mediana</TableHead>
                      <TableHead>Sugestão (15 min)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(analytics?.by_party_size ?? []).map((row) => (
                      <TableRow key={row.bucket_label}>
                        <TableCell className="font-semibold">{row.bucket_label}</TableCell>
                        <TableCell>{row.sample_count}</TableCell>
                        <TableCell>{formatDurationLabel(row.avg_min)}</TableCell>
                        <TableCell>{formatDurationLabel(row.median_min)}</TableCell>
                        <TableCell>
                          <Badge variant="accent">
                            {row.suggested_min ? formatDurationLabel(row.suggested_min) : '—'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            </>
          )}
        </TabsContent>
      </Tabs>

      <ReasonDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editingReason={editingReason}
        onSave={handleSaveReason}
      />
    </div>
  );
}

import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CalendarPlus, Plus, Power, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { TabIntro } from '@/components/shared/help-tip';
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/state-views';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import {
  BLOCK_SCOPE_LABELS,
  BlockDialog,
  type BlockFormValues,
} from '@/features/blocks/block-dialog';
import {
  ExceptionDialog,
  type ExceptionFormValues,
} from '@/features/blocks/exception-dialog';
import { useLocations } from '@/features/locations/use-locations';
import type { BlockRow, RuleExceptionRow } from '@/lib/database.types';
import { formatDateBR } from '@/lib/formatters';
import { requireSupabase } from '@/lib/supabase';

export function AdminBlocksPage() {
  const { restaurant, adminProfile } = useAuth();
  const queryClient = useQueryClient();
  const locationsQuery = useLocations(restaurant?.id);

  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [exceptionDialogOpen, setExceptionDialogOpen] = useState(false);

  const blocksQuery = useQuery<BlockRow[]>({
    queryKey: ['admin-blocks', restaurant?.id],
    enabled: Boolean(restaurant?.id),
    queryFn: async () => {
      if (!restaurant?.id) return [];
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('blocks')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .order('active', { ascending: false })
        .order('start_date', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const exceptionsQuery = useQuery<RuleExceptionRow[]>({
    queryKey: ['admin-exceptions', restaurant?.id],
    enabled: Boolean(restaurant?.id),
    queryFn: async () => {
      if (!restaurant?.id) return [];
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('rule_exceptions')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .order('active', { ascending: false })
        .order('exception_date', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const locations = locationsQuery.data ?? [];
  const locationMap = useMemo(
    () => new Map(locations.map((l) => [l.id, l.name])),
    [locations]
  );

  if (!restaurant || !adminProfile) {
    return <LoadingState label="Carregando bloqueios e exceções..." />;
  }

  const canEdit = adminProfile.role === 'owner' || adminProfile.role === 'manager';

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-blocks', restaurant.id] }),
      queryClient.invalidateQueries({ queryKey: ['admin-exceptions', restaurant.id] }),
      queryClient.invalidateQueries({ queryKey: ['month-availability', restaurant.id] }),
      queryClient.invalidateQueries({ queryKey: ['available-slots', restaurant.id] }),
    ]);
  };

  const handleCreateBlock = async (values: BlockFormValues) => {
    const sb = requireSupabase();
    const payload = {
      restaurant_id: restaurant.id,
      scope: values.scope,
      start_date: values.start_date,
      end_date: values.end_date,
      start_time: values.start_time || null,
      end_time: values.end_time || null,
      location_id: values.location_id || null,
      reason: values.reason,
      active: true,
      created_by: adminProfile.id,
    };

    const { data, error } = await sb.from('blocks').insert(payload).select('id').single();
    if (error) {
      toast.error('Não foi possível criar o bloqueio.');
      throw error;
    }

    await sb.from('audit_logs').insert({
      restaurant_id: restaurant.id,
      user_id: adminProfile.id,
      action: 'block.created',
      entity_type: 'blocks',
      entity_id: data.id,
      metadata: payload,
    });

    toast.success('Bloqueio criado e aplicado imediatamente ao calendário.');
    await invalidateAll();
  };

  const handleToggleBlock = async (block: BlockRow) => {
    const sb = requireSupabase();
    const nextActive = !block.active;
    const { error } = await sb.from('blocks').update({ active: nextActive }).eq('id', block.id);
    if (error) {
      toast.error('Erro ao atualizar bloqueio.');
      return;
    }
    await sb.from('audit_logs').insert({
      restaurant_id: restaurant.id,
      user_id: adminProfile.id,
      action: nextActive ? 'block.reactivated' : 'block.reopened',
      entity_type: 'blocks',
      entity_id: block.id,
      metadata: { reason: block.reason, start_date: block.start_date, end_date: block.end_date },
    });
    toast.success(nextActive ? 'Bloqueio reativado.' : 'Período reaberto para reservas.');
    await invalidateAll();
  };

  const handleDeleteBlock = async (block: BlockRow) => {
    if (!window.confirm('Excluir este bloqueio permanentemente?')) return;
    const sb = requireSupabase();
    const { error } = await sb.from('blocks').delete().eq('id', block.id);
    if (error) {
      toast.error('Erro ao excluir bloqueio.');
      return;
    }
    await sb.from('audit_logs').insert({
      restaurant_id: restaurant.id,
      user_id: adminProfile.id,
      action: 'block.deleted',
      entity_type: 'blocks',
      entity_id: block.id,
      metadata: { reason: block.reason },
    });
    toast.success('Bloqueio excluído.');
    await invalidateAll();
  };

  const handleCreateException = async (values: ExceptionFormValues) => {
    const sb = requireSupabase();
    const hasAnyOverride =
      values.max_reservations_per_day !== null ||
      values.max_guests_per_day !== null ||
      values.max_guests_per_reservation !== null ||
      values.max_reservations_per_slot !== null ||
      values.max_concurrent_guests !== null ||
      values.location_max_capacity !== null;

    if (!hasAnyOverride) {
      toast.error('Preencha pelo menos um limite para criar a exceção.');
      throw new Error('empty-override');
    }

    const payload = {
      restaurant_id: restaurant.id,
      exception_date: values.exception_date,
      location_id: values.location_id || null,
      max_reservations_per_day: values.max_reservations_per_day,
      max_guests_per_day: values.max_guests_per_day,
      max_guests_per_reservation: values.max_guests_per_reservation,
      max_reservations_per_slot: values.max_reservations_per_slot,
      max_concurrent_guests: values.max_concurrent_guests,
      location_max_capacity: values.location_id ? values.location_max_capacity : null,
      notes: values.notes || null,
      active: true,
      created_by: adminProfile.id,
    };

    const { data, error } = await sb.from('rule_exceptions').insert(payload).select('id').single();
    if (error) {
      if (error.code === '23505') {
        toast.error('Já existe uma exceção ativa para esta data e escopo.');
      } else {
        toast.error('Erro ao salvar exceção.');
      }
      throw error;
    }

    await sb.from('audit_logs').insert({
      restaurant_id: restaurant.id,
      user_id: adminProfile.id,
      action: 'rule_exception.created',
      entity_type: 'rule_exceptions',
      entity_id: data.id,
      metadata: payload,
    });

    toast.success('Exceção salva com sucesso.');
    await invalidateAll();
  };

  const handleToggleException = async (exc: RuleExceptionRow) => {
    const sb = requireSupabase();
    const nextActive = !exc.active;
    const { error } = await sb
      .from('rule_exceptions')
      .update({ active: nextActive })
      .eq('id', exc.id);
    if (error) {
      if (error.code === '23505') {
        toast.error('Já existe outra exceção ativa para esta mesma data e escopo.');
      } else {
        toast.error('Erro ao alterar exceção.');
      }
      return;
    }
    toast.success(nextActive ? 'Exceção reativada.' : 'Exceção desativada.');
    await invalidateAll();
  };

  const handleDeleteException = async (exc: RuleExceptionRow) => {
    if (!window.confirm('Excluir esta exceção por data?')) return;
    const sb = requireSupabase();
    const { error } = await sb.from('rule_exceptions').delete().eq('id', exc.id);
    if (error) {
      toast.error('Erro ao excluir exceção.');
      return;
    }
    toast.success('Exceção excluída.');
    await invalidateAll();
  };

  const describeOverrides = (exc: RuleExceptionRow): string[] => {
    const tags: string[] = [];
    if (exc.max_reservations_per_day !== null) tags.push(`${exc.max_reservations_per_day} res/dia`);
    if (exc.max_guests_per_day !== null) tags.push(`${exc.max_guests_per_day} pess/dia`);
    if (exc.max_guests_per_reservation !== null)
      tags.push(`${exc.max_guests_per_reservation} pess/res`);
    if (exc.max_reservations_per_slot !== null)
      tags.push(`${exc.max_reservations_per_slot} res/horário`);
    if (exc.max_concurrent_guests !== null) tags.push(`${exc.max_concurrent_guests} simult.`);
    if (exc.location_max_capacity !== null) tags.push(`loc: ${exc.location_max_capacity}`);
    return tags;
  };

  const blocks = blocksQuery.data ?? [];
  const exceptions = exceptionsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bloqueios e Exceções"
        description="Feche datas, horários ou localizações e configure limites especiais para datas comemorativas."
      />

      <Tabs defaultValue="blocks">
        <TabsList>
          <TabsTrigger value="blocks" className="gap-2">
            <Ban className="h-4 w-4" aria-hidden="true" />
            Bloqueios ({blocks.filter((b) => b.active).length} ativos)
          </TabsTrigger>
          <TabsTrigger value="exceptions" className="gap-2">
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            Exceções por data ({exceptions.filter((e) => e.active).length} ativas)
          </TabsTrigger>
        </TabsList>

        {/* ABA BLOQUEIOS */}
        <TabsContent value="blocks" className="space-y-4">
          <TabIntro
            title="Aba Bloqueios"
            description="Fecha imediatamente um dia inteiro, horário específico, intervalo de datas ou apenas uma localização para novas reservas (feriados, reformas, eventos privados)."
            tip="Bloqueios não cancelam reservas já existentes automaticamente — o sistema exibe um alerta caso haja reservas afetadas."
          />
          <div className="flex justify-end">
            <Button disabled={!canEdit} onClick={() => setBlockDialogOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo bloqueio
            </Button>
          </div>

          {blocksQuery.isLoading ? (
            <LoadingState label="Carregando bloqueios..." />
          ) : blocksQuery.isError ? (
            <ErrorState onRetry={() => void blocksQuery.refetch()} />
          ) : blocks.length === 0 ? (
            <EmptyState
              icon={Ban}
              title="Nenhum bloqueio cadastrado"
              description="Cadastre feriados, reformas ou eventos privados para fechar períodos no calendário público."
              actionLabel={canEdit ? 'Criar primeiro bloqueio' : undefined}
              onAction={canEdit ? () => setBlockDialogOpen(true) : undefined}
            />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Período</TableHead>
                    <TableHead>Localização</TableHead>
                    <TableHead>Motivo</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {blocks.map((block) => (
                    <TableRow key={block.id}>
                      <TableCell className="whitespace-nowrap font-medium">
                        {BLOCK_SCOPE_LABELS[block.scope]}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {block.start_date === block.end_date
                          ? formatDateBR(block.start_date)
                          : `${formatDateBR(block.start_date)} – ${formatDateBR(block.end_date)}`}
                        {block.start_time && block.end_time && (
                          <span className="block text-xs text-muted-foreground">
                            {block.start_time.slice(0, 5)} – {block.end_time.slice(0, 5)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {block.location_id
                          ? (locationMap.get(block.location_id) ?? '—')
                          : 'Todo restaurante'}
                      </TableCell>
                      <TableCell className="text-xs max-w-[240px]">{block.reason}</TableCell>
                      <TableCell>
                        <Badge
                          className={
                            block.active
                              ? 'border bg-full-bg text-full-text border-full-border'
                              : 'border bg-available-bg text-available-text border-available-border'
                          }
                        >
                          {block.active ? 'Bloqueado' : 'Reaberto'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {canEdit && (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              title={block.active ? 'Reabrir período' : 'Reativar bloqueio'}
                              onClick={() => void handleToggleBlock(block)}
                            >
                              {block.active ? (
                                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Power className="h-4 w-4" aria-hidden="true" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              title="Excluir"
                              onClick={() => void handleDeleteBlock(block)}
                              className="text-muted-foreground hover:bg-full-bg hover:text-full-text"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* ABA EXCEÇÕES */}
        <TabsContent value="exceptions" className="space-y-4">
          <TabIntro
            title="Aba Exceções por Data"
            description="Permite alterar limites apenas em datas específicas (ex.: aumentar a capacidade diária de 40 para 60 pessoas no Dia das Mães ou reduzir em um evento)."
            tip="Somente os campos preenchidos na exceção são sobrescritos; os demais continuam seguindo as regras gerais."
          />
          <div className="flex justify-end">
            <Button disabled={!canEdit} onClick={() => setExceptionDialogOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nova exceção
            </Button>
          </div>

          {exceptionsQuery.isLoading ? (
            <LoadingState label="Carregando exceções..." />
          ) : exceptionsQuery.isError ? (
            <ErrorState onRetry={() => void exceptionsQuery.refetch()} />
          ) : exceptions.length === 0 ? (
            <EmptyState
              icon={CalendarPlus}
              title="Nenhuma exceção cadastrada"
              description="Altere limites em datas especiais (ex.: aumentar capacidade de 40 para 60 pessoas no Dia das Mães)."
              actionLabel={canEdit ? 'Criar primeira exceção' : undefined}
              onAction={canEdit ? () => setExceptionDialogOpen(true) : undefined}
            />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Escopo</TableHead>
                    <TableHead>Limites personalizados</TableHead>
                    <TableHead>Observação</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exceptions.map((exc) => (
                    <TableRow key={exc.id}>
                      <TableCell className="whitespace-nowrap font-semibold">
                        {formatDateBR(exc.exception_date)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {exc.location_id
                          ? (locationMap.get(exc.location_id) ?? '—')
                          : 'Todo restaurante'}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1.5">
                          {describeOverrides(exc).map((tag) => (
                            <Badge key={tag} variant="accent">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[220px]">
                        {exc.notes ?? '—'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={
                            exc.active
                              ? 'border bg-available-bg text-available-text border-available-border'
                              : 'border bg-closed-bg text-closed-text border-closed-border'
                          }
                        >
                          {exc.active ? 'Ativa' : 'Inativa'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {canEdit && (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              title={exc.active ? 'Desativar' : 'Reativar'}
                              onClick={() => void handleToggleException(exc)}
                            >
                              {exc.active ? (
                                <Power className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              title="Excluir"
                              onClick={() => void handleDeleteException(exc)}
                              className="text-muted-foreground hover:bg-full-bg hover:text-full-text"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      <BlockDialog
        open={blockDialogOpen}
        onOpenChange={setBlockDialogOpen}
        restaurantId={restaurant.id}
        timezone={restaurant.timezone}
        locations={locations}
        onSave={handleCreateBlock}
      />

      <ExceptionDialog
        open={exceptionDialogOpen}
        onOpenChange={setExceptionDialogOpen}
        timezone={restaurant.timezone}
        locations={locations}
        onSave={handleCreateException}
      />
    </div>
  );
}

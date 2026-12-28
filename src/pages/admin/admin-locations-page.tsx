import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Archive,
  Armchair,
  Edit3,
  Info,
  MapPin,
  Plus,
  Power,
  RotateCcw,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { TabIntro } from '@/components/shared/help-tip';
import { StatCard } from '@/components/shared/stat-card';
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
import { LocationDialog } from '@/features/locations/location-dialog';
import { TableDialog } from '@/features/locations/table-dialog';
import {
  ENTITY_STATUS_META,
  type LocationFormValues,
  type TableFormValues,
} from '@/features/locations/locations-schema';
import { useLocations, useTables } from '@/features/locations/use-locations';
import type { EntityStatus, LocationRow, TableRow as DbTableRow } from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | EntityStatus;

export function AdminLocationsPage() {
  const { restaurant, adminProfile } = useAuth();
  const queryClient = useQueryClient();

  const locationsQuery = useLocations(restaurant?.id);
  const tablesQuery = useTables(restaurant?.id);

  const [locStatusFilter, setLocStatusFilter] = useState<StatusFilter>('active');
  const [tableStatusFilter, setTableStatusFilter] = useState<StatusFilter>('active');
  const [tableLocationFilter, setTableLocationFilter] = useState<string>('all');

  const [locDialogOpen, setLocDialogOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<LocationRow | null>(null);

  const [tableDialogOpen, setTableDialogOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<DbTableRow | null>(null);

  const locations = locationsQuery.data ?? [];
  const tables = tablesQuery.data ?? [];

  const locationMap = useMemo(
    () => new Map(locations.map((loc) => [loc.id, loc])),
    [locations]
  );

  const tableStatsByLocation = useMemo(() => {
    const stats = new Map<string, { count: number; seats: number }>();
    for (const t of tables) {
      if (t.status !== 'active') continue;
      const current = stats.get(t.location_id) ?? { count: 0, seats: 0 };
      stats.set(t.location_id, {
        count: current.count + 1,
        seats: current.seats + t.seats,
      });
    }
    return stats;
  }, [tables]);

  const activeLocations = locations.filter((l) => l.status === 'active');
  const activeTables = tables.filter((t) => t.status === 'active');
  const totalLocationCapacity = activeLocations.reduce((acc, l) => acc + l.max_capacity, 0);
  const totalTableSeats = activeTables.reduce((acc, t) => acc + t.seats, 0);

  const filteredLocations = locations.filter((l) =>
    locStatusFilter === 'all' ? true : l.status === locStatusFilter
  );

  const filteredTables = tables.filter((t) => {
    const matchStatus = tableStatusFilter === 'all' ? true : t.status === tableStatusFilter;
    const matchLoc = tableLocationFilter === 'all' ? true : t.location_id === tableLocationFilter;
    return matchStatus && matchLoc;
  });

  if (!restaurant || !adminProfile) {
    return <LoadingState label="Carregando localizações..." />;
  }

  const isLoading = locationsQuery.isLoading || tablesQuery.isLoading;
  const hasError = locationsQuery.isError || tablesQuery.isError;

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['locations', restaurant.id] }),
      queryClient.invalidateQueries({ queryKey: ['tables', restaurant.id] }),
    ]);
  };

  const handleSaveLocation = async (values: LocationFormValues, editingId?: string) => {
    const sb = requireSupabase();
    const payload = {
      restaurant_id: restaurant.id,
      name: values.name,
      description: values.description || null,
      max_capacity: values.max_capacity,
      sort_order: values.sort_order,
    };

    if (editingId) {
      const { error } = await sb.from('locations').update(payload).eq('id', editingId);
      if (error) {
        toast.error('Erro ao atualizar localização.');
        throw error;
      }
      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'location.updated',
        entity_type: 'locations',
        entity_id: editingId,
        metadata: payload,
      });
      toast.success('Localização atualizada.');
    } else {
      const { data, error } = await sb
        .from('locations')
        .insert({ ...payload, status: 'active' })
        .select('id')
        .single();
      if (error) {
        toast.error('Erro ao cadastrar localização.');
        throw error;
      }
      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'location.created',
        entity_type: 'locations',
        entity_id: data.id,
        metadata: payload,
      });
      toast.success('Localização cadastrada.');
    }

    await invalidateAll();
  };

  const handleChangeLocationStatus = async (loc: LocationRow, nextStatus: EntityStatus) => {
    const sb = requireSupabase();

    // Verifica se há reservas futuras pendentes/confirmadas antes de desativar/arquivar
    if (nextStatus !== 'active') {
      const { count } = await sb
        .from('reservations')
        .select('id', { count: 'exact', head: true })
        .eq('location_id', loc.id)
        .in('status', ['pending', 'confirmed'])
        .gte('end_at', new Date().toISOString());

      const actionLabel = nextStatus === 'archived' ? 'arquivar' : 'desativar';
      const warning =
        count && count > 0
          ? `\n\nAtenção: existem ${count} reserva(s) futura(s) pendente(s) ou confirmada(s) nesta localização. Elas NÃO serão canceladas automaticamente.`
          : '';

      if (!window.confirm(`Deseja realmente ${actionLabel} "${loc.name}"?${warning}`)) {
        return;
      }
    }

    const { error } = await sb
      .from('locations')
      .update({ status: nextStatus })
      .eq('id', loc.id);

    if (error) {
      toast.error('Não foi possível alterar o status da localização.');
      return;
    }

    await sb.from('audit_logs').insert({
      restaurant_id: restaurant.id,
      user_id: adminProfile.id,
      action: `location.${nextStatus}`,
      entity_type: 'locations',
      entity_id: loc.id,
      metadata: { name: loc.name, previous_status: loc.status, new_status: nextStatus },
    });

    toast.success(`Localização "${loc.name}" marcada como ${ENTITY_STATUS_META[nextStatus].label.toLowerCase()}.`);
    await invalidateAll();
  };

  const handleSaveTable = async (values: TableFormValues, editingId?: string) => {
    const sb = requireSupabase();
    const payload = {
      restaurant_id: restaurant.id,
      location_id: values.location_id,
      code: values.code,
      seats: values.seats,
      min_seats: values.min_seats,
      notes: values.notes || null,
    };

    if (editingId) {
      const { error } = await sb.from('tables').update(payload).eq('id', editingId);
      if (error) {
        if (error.code === '23505') {
          toast.error('Já existe uma mesa com esse número nesta localização.');
        } else {
          toast.error('Erro ao atualizar mesa.');
        }
        throw error;
      }
      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'table.updated',
        entity_type: 'tables',
        entity_id: editingId,
        metadata: payload,
      });
      toast.success('Mesa atualizada.');
    } else {
      const { data, error } = await sb
        .from('tables')
        .insert({ ...payload, status: 'active' })
        .select('id')
        .single();
      if (error) {
        if (error.code === '23505') {
          toast.error('Já existe uma mesa com esse número nesta localização.');
        } else {
          toast.error('Erro ao cadastrar mesa.');
        }
        throw error;
      }
      await sb.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_id: adminProfile.id,
        action: 'table.created',
        entity_type: 'tables',
        entity_id: data.id,
        metadata: payload,
      });
      toast.success('Mesa cadastrada.');
    }

    await invalidateAll();
  };

  const handleChangeTableStatus = async (table: DbTableRow, nextStatus: EntityStatus) => {
    const sb = requireSupabase();

    if (nextStatus !== 'active') {
      const { count } = await sb
        .from('reservations')
        .select('id', { count: 'exact', head: true })
        .eq('table_id', table.id)
        .in('status', ['pending', 'confirmed'])
        .gte('end_at', new Date().toISOString());

      const actionLabel = nextStatus === 'archived' ? 'arquivar' : 'desativar';
      const warning =
        count && count > 0
          ? `\n\nAtenção: existem ${count} reserva(s) futura(s) vinculada(s) a esta mesa. Elas NÃO serão canceladas automaticamente.`
          : '';

      if (!window.confirm(`Deseja realmente ${actionLabel} a mesa "${table.code}"?${warning}`)) {
        return;
      }
    }

    const { error } = await sb
      .from('tables')
      .update({ status: nextStatus })
      .eq('id', table.id);

    if (error) {
      toast.error('Não foi possível alterar o status da mesa.');
      return;
    }

    await sb.from('audit_logs').insert({
      restaurant_id: restaurant.id,
      user_id: adminProfile.id,
      action: `table.${nextStatus}`,
      entity_type: 'tables',
      entity_id: table.id,
      metadata: { code: table.code, previous_status: table.status, new_status: nextStatus },
    });

    toast.success(`Mesa "${table.code}" atualizada.`);
    await invalidateAll();
  };

  return (
    <div>
      <PageHeader
        title="Localizações e Mesas"
        description="Gerencie os ambientes exibidos no formulário público e, se desejar, mesas individuais."
      />

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <StatCard
          title="Localizações ativas"
          value={activeLocations.length}
          icon={MapPin}
          hint={`${locations.length} cadastrada(s)`}
        />
        <StatCard
          title="Capacidade (localizações)"
          value={totalLocationCapacity}
          icon={Users}
          hint="Soma dos ambientes ativos"
        />
        <StatCard
          title="Mesas ativas"
          value={activeTables.length}
          icon={Armchair}
          hint={restaurant.capacity_mode === 'table' ? 'Modo B ativo' : 'Opcional (Modo B)'}
        />
        <StatCard
          title="Lugares em mesas"
          value={totalTableSeats}
          icon={Users}
          hint="Soma das mesas ativas"
        />
      </div>

      {/* Aviso do modo de controle */}
      <div className="mb-6 flex flex-col gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 sm:items-center">
          <Info className="h-4 w-4 shrink-0 text-primary mt-0.5 sm:mt-0" aria-hidden="true" />
          <span>
            Modo atual de controle:{' '}
            <strong className="text-foreground">
              {restaurant.capacity_mode === 'table'
                ? 'Modo B — por mesas individuais'
                : 'Modo A — por capacidade da localização'}
            </strong>
          </span>
        </div>
        <Link
          to="/admin/configuracoes"
          className="font-medium text-primary underline-offset-4 hover:underline shrink-0"
        >
          Alterar em Configurações
        </Link>
      </div>

      {isLoading ? (
        <LoadingState label="Carregando localizações e mesas..." />
      ) : hasError ? (
        <ErrorState
          onRetry={() => {
            void locationsQuery.refetch();
            void tablesQuery.refetch();
          }}
        />
      ) : (
        <Tabs defaultValue="locations">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
            <TabsList>
              <TabsTrigger value="locations" className="gap-2">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                Localizações ({locations.length})
              </TabsTrigger>
              <TabsTrigger value="tables" className="gap-2">
                <Armchair className="h-4 w-4" aria-hidden="true" />
                Mesas ({tables.length})
              </TabsTrigger>
            </TabsList>
          </div>

          {/* ABA LOCALIZAÇÕES */}
          <TabsContent value="locations" className="space-y-4">
            <TabIntro
              title="Aba Localizações"
              description="Cadastre e organize os ambientes do restaurante (ex.: Salão interno, Varanda, Jardim, Área reservada). Apenas localizações com status 'Ativa' aparecem no formulário público de reserva."
              tip="Desativar ou arquivar um ambiente nunca cancela reservas já existentes — o sistema apenas alerta antes de confirmar."
            />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['active', 'Ativas'],
                    ['inactive', 'Inativas'],
                    ['archived', 'Arquivadas'],
                    ['all', 'Todas'],
                  ] as const
                ).map(([key, label]) => (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    variant={locStatusFilter === key ? 'default' : 'outline'}
                    onClick={() => setLocStatusFilter(key)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <Button
                onClick={() => {
                  setEditingLocation(null);
                  setLocDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Nova localização
              </Button>
            </div>

            {filteredLocations.length === 0 ? (
              <EmptyState
                icon={MapPin}
                title="Nenhuma localização encontrada"
                description="Cadastre ambientes como Área interna, Varanda ou Jardim para que apareçam no formulário público de reservas."
                actionLabel="Cadastrar primeira localização"
                onAction={() => {
                  setEditingLocation(null);
                  setLocDialogOpen(true);
                }}
              />
            ) : (
              <Card className="overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ambiente</TableHead>
                      <TableHead>Capacidade</TableHead>
                      <TableHead>Mesas ativas</TableHead>
                      <TableHead>Ordem</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLocations.map((loc) => {
                      const tStats = tableStatsByLocation.get(loc.id) ?? { count: 0, seats: 0 };
                      const statusMeta = ENTITY_STATUS_META[loc.status];
                      return (
                        <TableRow key={loc.id}>
                          <TableCell className="min-w-[200px]">
                            <p className="font-semibold text-foreground">{loc.name}</p>
                            {loc.description && (
                              <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                                {loc.description}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-medium">
                            {loc.max_capacity} pessoas
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-muted-foreground">
                            {tStats.count} ({tStats.seats} lug.)
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-muted-foreground">
                            {loc.sort_order}
                          </TableCell>
                          <TableCell>
                            <Badge className={cn('border', statusMeta.badgeClass)}>
                              {statusMeta.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                title="Editar"
                                onClick={() => {
                                  setEditingLocation(loc);
                                  setLocDialogOpen(true);
                                }}
                              >
                                <Edit3 className="h-4 w-4" aria-hidden="true" />
                              </Button>

                              {loc.status === 'active' ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  title="Desativar"
                                  onClick={() => void handleChangeLocationStatus(loc, 'inactive')}
                                >
                                  <Power className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  title="Reativar"
                                  onClick={() => void handleChangeLocationStatus(loc, 'active')}
                                >
                                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              )}

                              {loc.status !== 'archived' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  title="Arquivar"
                                  onClick={() => void handleChangeLocationStatus(loc, 'archived')}
                                  className="text-muted-foreground hover:text-full-text hover:bg-full-bg"
                                >
                                  <Archive className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>
            )}
          </TabsContent>

          {/* ABA MESAS */}
          <TabsContent value="tables" className="space-y-4">
            <TabIntro
              title="Aba Mesas Individuais (opcional — Modo B)"
              description="Cadastre cada mesa física com mínimo e máximo de lugares. Quando o Modo B estiver ativo (em Configurações ou Regras), o sistema aloca mesas livres automaticamente e impede sobreposição na mesma mesa."
              tip="Se preferir controlar apenas pelo limite total de cada ambiente (Modo A), você não precisa cadastrar mesas aqui."
            />
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['active', 'Ativas'],
                      ['inactive', 'Inativas'],
                      ['archived', 'Arquivadas'],
                      ['all', 'Todas'],
                    ] as const
                  ).map(([key, label]) => (
                    <Button
                      key={key}
                      type="button"
                      size="sm"
                      variant={tableStatusFilter === key ? 'default' : 'outline'}
                      onClick={() => setTableStatusFilter(key)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>

                <select
                  aria-label="Filtrar mesas por localização"
                  value={tableLocationFilter}
                  onChange={(e) => setTableLocationFilter(e.target.value)}
                  className="h-9 rounded-lg border border-input bg-card px-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="all">Todas as localizações</option>
                  {locations
                    .filter((l) => l.status !== 'archived')
                    .map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                </select>
              </div>

              <Button
                disabled={locations.filter((l) => l.status !== 'archived').length === 0}
                onClick={() => {
                  setEditingTable(null);
                  setTableDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Nova mesa
              </Button>
            </div>

            {locations.filter((l) => l.status !== 'archived').length === 0 ? (
              <EmptyState
                icon={MapPin}
                title="Cadastre uma localização primeiro"
                description="Toda mesa precisa estar vinculada a uma localização ativa ou inativa."
              />
            ) : filteredTables.length === 0 ? (
              <EmptyState
                icon={Armchair}
                title="Nenhuma mesa encontrada"
                description="O cadastro de mesas individuais é opcional e necessário apenas quando o Modo B estiver ativado."
                actionLabel="Cadastrar primeira mesa"
                onAction={() => {
                  setEditingTable(null);
                  setTableDialogOpen(true);
                }}
              />
            ) : (
              <Card className="overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mesa</TableHead>
                      <TableHead>Localização</TableHead>
                      <TableHead>Capacidade</TableHead>
                      <TableHead>Observações</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTables.map((t) => {
                      const loc = locationMap.get(t.location_id);
                      const statusMeta = ENTITY_STATUS_META[t.status];
                      return (
                        <TableRow key={t.id}>
                          <TableCell className="font-semibold whitespace-nowrap">
                            {t.code}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {loc?.name ?? '—'}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {t.min_seats === t.seats
                              ? `${t.seats} lug.`
                              : `${t.min_seats}–${t.seats} lug.`}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[240px] truncate">
                            {t.notes ?? '—'}
                          </TableCell>
                          <TableCell>
                            <Badge className={cn('border', statusMeta.badgeClass)}>
                              {statusMeta.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                title="Editar"
                                onClick={() => {
                                  setEditingTable(t);
                                  setTableDialogOpen(true);
                                }}
                              >
                                <Edit3 className="h-4 w-4" aria-hidden="true" />
                              </Button>

                              {t.status === 'active' ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  title="Desativar"
                                  onClick={() => void handleChangeTableStatus(t, 'inactive')}
                                >
                                  <Power className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  title="Reativar"
                                  onClick={() => void handleChangeTableStatus(t, 'active')}
                                >
                                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              )}

                              {t.status !== 'archived' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  title="Arquivar"
                                  onClick={() => void handleChangeTableStatus(t, 'archived')}
                                  className="text-muted-foreground hover:text-full-text hover:bg-full-bg"
                                >
                                  <Archive className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      )}

      <LocationDialog
        open={locDialogOpen}
        onOpenChange={setLocDialogOpen}
        editingLocation={editingLocation}
        onSave={handleSaveLocation}
      />

      <TableDialog
        open={tableDialogOpen}
        onOpenChange={setTableDialogOpen}
        editingTable={editingTable}
        locations={locations}
        defaultLocationId={tableLocationFilter !== 'all' ? tableLocationFilter : undefined}
        onSave={handleSaveTable}
      />
    </div>
  );
}

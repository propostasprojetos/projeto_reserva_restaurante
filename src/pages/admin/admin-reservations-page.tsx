import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Edit3,
  Eye,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { HelpTip, TabIntro } from '@/components/shared/help-tip';
import { ReservationStatusBadge } from '@/components/shared/status-badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/state-views';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/features/auth/auth-context';
import { useLocations, useTables } from '@/features/locations/use-locations';
import { useReservationReasons } from '@/features/reasons/use-reasons';
import { ReservationDetailDialog } from '@/features/reservations/reservation-detail-dialog';
import { ReservationFormDialog } from '@/features/reservations/reservation-form-dialog';
import { formatTimeInTimezone } from '@/features/reservations/reservation-helpers';
import {
  useReservations,
  type ReservationFilters,
} from '@/features/reservations/use-reservations';
import { RESERVATION_STATUS_META } from '@/lib/constants';
import type { ReservationRow, ReservationStatus } from '@/lib/database.types';
import { formatDateBR } from '@/lib/formatters';
import { requireSupabase } from '@/lib/supabase';
import { buildReservationWhatsAppMessage, buildWhatsAppLink } from '@/lib/whatsapp';

const PAGE_SIZE = 10;

export function AdminReservationsPage() {
  const { restaurant, adminProfile } = useAuth();
  const queryClient = useQueryClient();

  const [status, setStatus] = useState<'all' | ReservationStatus>('all');
  const [locationId, setLocationId] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<ReservationFilters['sortBy']>('start_desc');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingReservation, setEditingReservation] = useState<ReservationRow | null>(null);
  const [detailReservation, setDetailReservation] = useState<ReservationRow | null>(null);

  const locationsQuery = useLocations(restaurant?.id);
  const tablesQuery = useTables(restaurant?.id);
  const reasonsQuery = useReservationReasons(restaurant?.id);
  const reservationsQuery = useReservations({
    restaurantId: restaurant?.id,
    status,
    locationId,
    dateFrom,
    dateTo,
    search,
    sortBy,
    page,
    pageSize: PAGE_SIZE,
  });

  const locations = locationsQuery.data ?? [];
  const tables = tablesQuery.data ?? [];
  const reasons = reasonsQuery.data ?? [];
  const locationMap = useMemo(
    () => new Map(locations.map((l) => [l.id, l.name])),
    [locations]
  );
  const tableMap = useMemo(
    () => new Map(tables.map((t) => [t.id, t.code])),
    [tables]
  );
  const reasonMap = useMemo(
    () => new Map(reasons.map((r) => [r.id, r.name])),
    [reasons]
  );

  if (!restaurant || !adminProfile) {
    return <LoadingState label="Carregando reservas..." />;
  }

  const items = reservationsQuery.data?.items ?? [];
  const totalCount = reservationsQuery.data?.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-reservations'] }),
      queryClient.invalidateQueries({ queryKey: ['reservation-history'] }),
      queryClient.invalidateQueries({ queryKey: ['month-availability', restaurant.id] }),
      queryClient.invalidateQueries({ queryKey: ['available-slots', restaurant.id] }),
    ]);
  };

  const handleApprove = async (res: ReservationRow) => {
    const sb = requireSupabase();
    const { data, error } = await sb.rpc('admin_approve_reservation', {
      p_reservation_id: res.id,
    });

    if (error) {
      toast.error('Erro ao aprovar reserva.');
      return;
    }
    if (!data?.ok) {
      toast.error(data?.message ?? 'Não foi possível aprovar a reserva.');
      return;
    }

    toast.success(`Reserva ${res.protocol} aprovada e confirmada!`);
    await invalidateAll();
    setDetailReservation((prev) =>
      prev?.id === res.id ? { ...prev, status: 'confirmed', expires_at: null } : prev
    );
  };

  const handleChangeStatus = async (
    res: ReservationRow,
    nextStatus: ReservationStatus,
    reason?: string
  ) => {
    const sb = requireSupabase();
    const patch: Partial<ReservationRow> = {
      status: nextStatus,
      expires_at: nextStatus === 'pending' ? res.expires_at : null,
      ...(nextStatus === 'cancelled'
        ? {
            cancelled_by: 'admin' as const,
            cancellation_reason: reason ?? null,
          }
        : {}),
    };

    const { error } = await sb.from('reservations').update(patch).eq('id', res.id);
    if (error) {
      toast.error('Erro ao atualizar status da reserva.');
      return;
    }

    await sb.from('reservation_history').insert({
      reservation_id: res.id,
      restaurant_id: restaurant.id,
      previous_status: res.status,
      new_status: nextStatus,
      changed_by: adminProfile.id,
      change_summary:
        nextStatus === 'cancelled' && reason
          ? `Cancelada pelo admin. Motivo: ${reason}`
          : `Status alterado para ${RESERVATION_STATUS_META[nextStatus].label}.`,
    });

    await sb.from('audit_logs').insert({
      restaurant_id: restaurant.id,
      user_id: adminProfile.id,
      action: `reservation.${nextStatus}`,
      entity_type: 'reservations',
      entity_id: res.id,
      metadata: {
        protocol: res.protocol,
        previous_status: res.status,
        new_status: nextStatus,
        reason: reason ?? null,
      },
    });

    toast.success(
      `Reserva ${res.protocol} marcada como ${RESERVATION_STATUS_META[nextStatus].label.toLowerCase()}.`
    );
    await invalidateAll();
    setDetailReservation((prev) =>
      prev?.id === res.id
        ? {
            ...prev,
            status: nextStatus,
            cancellation_reason: reason ?? prev.cancellation_reason,
          }
        : prev
    );
  };

  const clearFilters = () => {
    setStatus('all');
    setLocationId('all');
    setDateFrom('');
    setDateTo('');
    setSearch('');
    setSortBy('start_desc');
    setPage(1);
  };

  const hasActiveFilters =
    status !== 'all' || locationId !== 'all' || dateFrom !== '' || dateTo !== '' || search !== '';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reservas"
        description={`Gerencie solicitações, aprovações, comparecimentos e histórico (${totalCount} encontrada(s)).`}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => void reservationsQuery.refetch()}
              disabled={reservationsQuery.isFetching}
            >
              <RefreshCw
                className={`h-4 w-4 ${reservationsQuery.isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Atualizar
            </Button>
            <Button
              type="button"
              onClick={() => {
                setEditingReservation(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nova reserva
            </Button>
          </>
        }
      />

      <TabIntro
        title="Sobre esta página — Reservas"
        description="Gerencie todas as reservas recebidas pelo portal público ou criadas manualmente. Você pode aprovar solicitações pendentes, editar dados (com revalidação automática de capacidade), registrar comparecimento/no-show, cancelar com motivo e abrir o histórico completo ou WhatsApp."
        tip="Use os filtros de status, localização e período para agilizar o atendimento do dia."
      />

      {/* Filtros */}
      <Card className="p-4 space-y-3">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Pesquisar reservas"
              placeholder="Protocolo, nome, telefone ou e-mail..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>

          <select
            aria-label="Filtrar por status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as 'all' | ReservationStatus);
              setPage(1);
            }}
            className="h-11 rounded-xl border border-input bg-card px-3 text-sm text-foreground md:col-span-2"
          >
            <option value="all">Todos os status</option>
            <option value="pending">Pendente</option>
            <option value="confirmed">Confirmada</option>
            <option value="completed">Concluída</option>
            <option value="no_show">Não compareceu</option>
            <option value="cancelled">Cancelada</option>
            <option value="expired">Expirada</option>
          </select>

          <select
            aria-label="Filtrar por localização"
            value={locationId}
            onChange={(e) => {
              setLocationId(e.target.value);
              setPage(1);
            }}
            className="h-11 rounded-xl border border-input bg-card px-3 text-sm text-foreground md:col-span-2"
          >
            <option value="all">Todas localizações</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Ordenar reservas"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as ReservationFilters['sortBy']);
              setPage(1);
            }}
            className="h-11 rounded-xl border border-input bg-card px-3 text-sm text-foreground md:col-span-2"
          >
            <option value="start_desc">Mais recentes (data)</option>
            <option value="start_asc">Próximas primeiro</option>
            <option value="created_desc">Últimas criadas</option>
            <option value="party_desc">Maior nº de pessoas</option>
          </select>

          <div className="flex items-center gap-2 md:col-span-2">
            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="w-full h-11"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Limpar
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 md:max-w-md">
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <label htmlFor="flt-from" className="text-[11px] font-medium text-muted-foreground">
                Data inicial
              </label>
              <HelpTip text="Filtra reservas a partir desta data (inclusive)." />
            </div>
            <Input
              id="flt-from"
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <label htmlFor="flt-to" className="text-[11px] font-medium text-muted-foreground">
                Data final
              </label>
              <HelpTip text="Filtra reservas até esta data (inclusive)." align="right" />
            </div>
            <Input
              id="flt-to"
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="h-9 text-xs"
            />
          </div>
        </div>
      </Card>

      {/* Tabela */}
      {reservationsQuery.isLoading ? (
        <LoadingState label="Buscando reservas..." />
      ) : reservationsQuery.isError ? (
        <ErrorState onRetry={() => void reservationsQuery.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Nenhuma reserva encontrada"
          description={
            hasActiveFilters
              ? 'Tente ajustar os filtros ou a busca para visualizar outros registros.'
              : 'As reservas feitas pelo portal público ou criadas manualmente aparecerão aqui.'
          }
          actionLabel={hasActiveFilters ? 'Limpar filtros' : 'Criar reserva manual'}
          onAction={() => {
            if (hasActiveFilters) {
              clearFilters();
            } else {
              setEditingReservation(null);
              setFormOpen(true);
            }
          }}
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Protocolo</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Data / Horário</TableHead>
                <TableHead>Pessoas</TableHead>
                <TableHead>Localização</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((res) => {
                const locName = locationMap.get(res.location_id) ?? '—';
                const timeLabel = formatTimeInTimezone(res.start_at, restaurant.timezone);
                const statusLabel = RESERVATION_STATUS_META[res.status].label;
                const waUrl = buildWhatsAppLink(
                  res.customer_phone,
                  buildReservationWhatsAppMessage(
                    {
                      protocol: res.protocol,
                      customerName: res.customer_name,
                      dateLabel: formatDateBR(res.reservation_date),
                      timeLabel,
                      partySize: res.party_size,
                      locationName: locName,
                      statusLabel,
                    },
                    restaurant.whatsapp_template
                  )
                );

                return (
                  <TableRow key={res.id}>
                    <TableCell className="font-mono text-xs font-semibold whitespace-nowrap text-primary">
                      {res.protocol}
                    </TableCell>
                    <TableCell className="min-w-[170px]">
                      <p className="font-semibold text-foreground">{res.customer_name}</p>
                      <p className="text-xs text-muted-foreground">{res.customer_phone}</p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <p className="font-medium">{formatDateBR(res.reservation_date)}</p>
                      <p className="text-xs text-muted-foreground">{timeLabel}</p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-medium">
                      {res.party_size}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {locName}
                      {res.table_id && tableMap.get(res.table_id) ? (
                        <span className="ml-1 text-xs text-muted-foreground">
                          (Mesa {tableMap.get(res.table_id)})
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <ReservationStatusBadge status={res.status} />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        {res.status === 'pending' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            title="Aprovar e confirmar"
                            onClick={() => void handleApprove(res)}
                            className="text-available-text hover:bg-available-bg"
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          title="Ver detalhes e histórico"
                          onClick={() => setDetailReservation(res)}
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        {(res.status === 'pending' || res.status === 'confirmed') && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            title="Editar reserva"
                            onClick={() => {
                              setEditingReservation(res);
                              setFormOpen(true);
                            }}
                          >
                            <Edit3 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        )}
                        {waUrl && (
                          <Button
                            asChild
                            type="button"
                            size="sm"
                            variant="ghost"
                            title="Abrir conversa no WhatsApp"
                          >
                            <a href={waUrl} target="_blank" rel="noopener noreferrer">
                              <MessageCircle className="h-4 w-4 text-primary" aria-hidden="true" />
                            </a>
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {/* Paginação */}
          <div className="flex flex-col gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>
              Página {page} de {totalPages} • {totalCount} reserva(s)
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Anterior
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Próxima
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      <ReservationFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        restaurantId={restaurant.id}
        timezone={restaurant.timezone}
        defaultDurationMin={restaurant.default_duration_min}
        locations={locations}
        tables={tables}
        reasons={reasons}
        editingReservation={editingReservation}
        onSaved={invalidateAll}
      />

      <ReservationDetailDialog
        reservation={detailReservation}
        locationName={
          detailReservation ? (locationMap.get(detailReservation.location_id) ?? '—') : ''
        }
        reasonName={
          detailReservation?.reason_id ? reasonMap.get(detailReservation.reason_id) : null
        }
        tableCode={
          detailReservation?.table_id ? tableMap.get(detailReservation.table_id) : undefined
        }
        timezone={restaurant.timezone}
        whatsappTemplate={restaurant.whatsapp_template}
        onClose={() => setDetailReservation(null)}
        onApprove={handleApprove}
        onChangeStatus={handleChangeStatus}
        onUpdated={async (patch) => {
          await Promise.all([
            invalidateAll(),
            queryClient.invalidateQueries({ queryKey: ['duration-analytics', restaurant.id] }),
          ]);
          setDetailReservation((prev) => (prev ? { ...prev, ...patch } : prev));
        }}
        onEdit={(res) => {
          setEditingReservation(res);
          setFormOpen(true);
        }}
      />
    </div>
  );
}

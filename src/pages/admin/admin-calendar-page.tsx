import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Users } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { TabIntro } from '@/components/shared/help-tip';
import { ReservationStatusBadge } from '@/components/shared/status-badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/state-views';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/features/auth/auth-context';
import { getTodayIsoInTimezone } from '@/features/booking/availability-calendar';
import { useLocations, useTables } from '@/features/locations/use-locations';
import { useReservationReasons } from '@/features/reasons/use-reasons';
import { ReservationFormDialog } from '@/features/reservations/reservation-form-dialog';
import { formatTimeInTimezone } from '@/features/reservations/reservation-helpers';
import type { ReservationRow } from '@/lib/database.types';
import { formatDateBR } from '@/lib/formatters';
import { requireSupabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

type CalendarView = 'day' | 'week' | 'month';

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function addDays(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + delta));
  return dt.toISOString().slice(0, 10);
}

function getWeekDays(anchorIso: string): string[] {
  const [y, m, d] = anchorIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  const start = addDays(anchorIso, -dt.getUTCDay());
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function AdminCalendarPage() {
  const { restaurant } = useAuth();
  const queryClient = useQueryClient();
  const timezone = restaurant?.timezone ?? 'America/Sao_Paulo';
  const todayIso = useMemo(() => getTodayIsoInTimezone(timezone), [timezone]);

  const [view, setView] = useState<CalendarView>('month');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [createOpen, setCreateOpen] = useState(false);

  const selectedYear = Number(selectedDate.slice(0, 4));
  const selectedMonth = Number(selectedDate.slice(5, 7));

  const locationsQuery = useLocations(restaurant?.id);
  const tablesQuery = useTables(restaurant?.id);
  const reasonsQuery = useReservationReasons(restaurant?.id);
  const locations = locationsQuery.data ?? [];
  const tables = tablesQuery.data ?? [];
  const reasons = reasonsQuery.data ?? [];
  const locationMap = useMemo(
    () => new Map(locations.map((l) => [l.id, l.name])),
    [locations]
  );

  // Calcula faixa de busca cobrindo mês ou semana atual
  const weekDays = useMemo(() => getWeekDays(selectedDate), [selectedDate]);
  const monthStart = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
  const monthDaysCount = new Date(Date.UTC(selectedYear, selectedMonth, 0)).getUTCDate();
  const monthEnd = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(monthDaysCount).padStart(2, '0')}`;

  const rangeStart = view === 'week' ? weekDays[0]! : view === 'day' ? selectedDate : monthStart;
  const rangeEnd = view === 'week' ? weekDays[6]! : view === 'day' ? selectedDate : monthEnd;

  const reservationsQuery = useQuery<ReservationRow[]>({
    queryKey: ['admin-calendar-reservations', restaurant?.id, rangeStart, rangeEnd],
    enabled: Boolean(restaurant?.id),
    queryFn: async () => {
      if (!restaurant?.id) return [];
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('reservations')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .gte('reservation_date', rangeStart)
        .lte('reservation_date', rangeEnd)
        .in('status', ['pending', 'confirmed', 'completed'])
        .order('start_at', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const filtered = useMemo(() => {
    const rows = reservationsQuery.data ?? [];
    return locationFilter === 'all'
      ? rows
      : rows.filter((r) => r.location_id === locationFilter);
  }, [reservationsQuery.data, locationFilter]);

  const byDate = useMemo(() => {
    const map = new Map<string, ReservationRow[]>();
    for (const r of filtered) {
      const list = map.get(r.reservation_date) ?? [];
      list.push(r);
      map.set(r.reservation_date, list);
    }
    return map;
  }, [filtered]);

  const selectedDayRows = byDate.get(selectedDate) ?? [];
  const selectedDayGuests = selectedDayRows.reduce((acc, r) => acc + r.party_size, 0);

  if (!restaurant) {
    return <LoadingState label="Carregando calendário administrativo..." />;
  }

  const capacityRef =
    locationFilter !== 'all'
      ? (locations.find((l) => l.id === locationFilter)?.max_capacity ?? 0)
      : locations.filter((l) => l.status === 'active').reduce((a, l) => a + l.max_capacity, 0);

  const navigatePrev = () => {
    if (view === 'day') {
      setSelectedDate(addDays(selectedDate, -1));
    } else if (view === 'week') {
      setSelectedDate(addDays(selectedDate, -7));
    } else {
      const prevM = selectedMonth === 1 ? 12 : selectedMonth - 1;
      const prevY = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
      setSelectedDate(`${prevY}-${String(prevM).padStart(2, '0')}-01`);
    }
  };

  const navigateNext = () => {
    if (view === 'day') {
      setSelectedDate(addDays(selectedDate, 1));
    } else if (view === 'week') {
      setSelectedDate(addDays(selectedDate, 7));
    } else {
      const nextM = selectedMonth === 12 ? 1 : selectedMonth + 1;
      const nextY = selectedMonth === 12 ? selectedYear + 1 : selectedYear;
      setSelectedDate(`${nextY}-${String(nextM).padStart(2, '0')}-01`);
    }
  };

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-calendar-reservations'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-reservations'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-reservations'] }),
      queryClient.invalidateQueries({ queryKey: ['month-availability', restaurant.id] }),
      queryClient.invalidateQueries({ queryKey: ['available-slots', restaurant.id] }),
    ]);
  };

  const firstWeekday = new Date(Date.UTC(selectedYear, selectedMonth - 1, 1)).getUTCDay();
  const monthBlanks = Array.from({ length: firstWeekday }, (_, i) => i);
  const monthDayNumbers = Array.from({ length: monthDaysCount }, (_, i) => i + 1);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendário Administrativo"
        description="Visualize reservas e ocupação por dia, semana ou mês e crie reservas diretamente na data desejada."
        actions={
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nova reserva ({formatDateBR(selectedDate)})
          </Button>
        }
      />

      <TabIntro
        title="Sobre esta página — Calendário Administrativo"
        description="Acompanhe visualmente a ocupação do restaurante nas visões Diária, Semanal ou Mensal. Clique em qualquer dia para ver o total de reservas, pessoas esperadas e capacidade utilizada."
        tip="Você pode filtrar por localização específica e criar uma reserva diretamente no dia selecionado."
      />

      {/* Barra de controles */}
      <Card className="p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-secondary p-1">
            {(
              [
                ['day', 'Diária'],
                ['week', 'Semanal'],
                ['month', 'Mensal'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  view === key
                    ? 'bg-card text-primary shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <Button type="button" variant="outline" size="sm" onClick={() => setSelectedDate(todayIso)}>
            Hoje
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="icon" aria-label="Período anterior" onClick={navigatePrev}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <span className="min-w-[160px] text-center text-sm font-semibold text-foreground">
            {view === 'day'
              ? formatDateBR(selectedDate)
              : view === 'week'
                ? `${formatDateBR(weekDays[0]!)} – ${formatDateBR(weekDays[6]!)}`
                : `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`}
          </span>
          <Button type="button" variant="outline" size="icon" aria-label="Próximo período" onClick={navigateNext}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>

          <select
            aria-label="Filtrar calendário por localização"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="h-10 rounded-xl border border-input bg-card px-3 text-xs text-foreground"
          >
            <option value="all">Todas localizações</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {reservationsQuery.isLoading ? (
        <LoadingState label="Carregando reservas do período..." />
      ) : reservationsQuery.isError ? (
        <ErrorState onRetry={() => void reservationsQuery.refetch()} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-12">
          {/* Grade principal */}
          <Card className={view === 'day' ? 'xl:col-span-12' : 'xl:col-span-8'}>
            <CardContent className="p-4 sm:p-5">
              {view === 'month' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {WEEKDAYS.map((d) => (
                      <div key={d} className="py-1">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {monthBlanks.map((i) => (
                      <div key={`b-${i}`} aria-hidden="true" />
                    ))}
                    {monthDayNumbers.map((day) => {
                      const iso = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                      const rows = byDate.get(iso) ?? [];
                      const guests = rows.reduce((acc, r) => acc + r.party_size, 0);
                      const isSelected = iso === selectedDate;
                      const isToday = iso === todayIso;
                      return (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => setSelectedDate(iso)}
                          className={cn(
                            'flex min-h-[72px] sm:min-h-[84px] flex-col items-start justify-between rounded-xl border p-2 text-left transition-all cursor-pointer',
                            isSelected
                              ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                              : rows.length > 0
                                ? 'border-available-border bg-available-bg/60 hover:bg-available-bg'
                                : 'border-border bg-background hover:bg-secondary/60',
                            isToday && !isSelected && 'ring-2 ring-accent/70'
                          )}
                        >
                          <span className="text-xs font-semibold">{day}</span>
                          {rows.length > 0 && (
                            <div className="w-full space-y-0.5 text-[10px] leading-tight">
                              <span className="block font-semibold">
                                {rows.length} res.
                              </span>
                              <span
                                className={cn(
                                  'block',
                                  isSelected ? 'text-primary-foreground/85' : 'text-muted-foreground'
                                )}
                              >
                                {guests} pess.
                              </span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {view === 'week' && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
                  {weekDays.map((iso) => {
                    const rows = byDate.get(iso) ?? [];
                    const guests = rows.reduce((acc, r) => acc + r.party_size, 0);
                    const isSelected = iso === selectedDate;
                    const dayNum = Number(iso.slice(8, 10));
                    const dow = new Date(`${iso}T12:00:00Z`).getUTCDay();
                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => setSelectedDate(iso)}
                        className={cn(
                          'flex flex-col gap-2 rounded-2xl border p-3 text-left transition-all cursor-pointer min-h-[140px]',
                          isSelected
                            ? 'border-primary bg-primary/5 ring-2 ring-primary/30'
                            : 'border-border bg-background hover:bg-secondary/50'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase text-muted-foreground">
                            {WEEKDAYS[dow]}
                          </span>
                          <span className="text-sm font-bold text-foreground">{dayNum}</span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          <strong className="text-foreground">{rows.length}</strong> reserva(s) •{' '}
                          <strong className="text-foreground">{guests}</strong> pess.
                        </div>
                        <div className="space-y-1">
                          {rows.slice(0, 3).map((r) => (
                            <div
                              key={r.id}
                              className="truncate rounded-md bg-card border border-border px-1.5 py-0.5 text-[10px]"
                            >
                              {formatTimeInTimezone(r.start_at, timezone)} • {r.party_size}p
                            </div>
                          ))}
                          {rows.length > 3 && (
                            <span className="text-[10px] text-primary font-medium">
                              +{rows.length - 3} reserva(s)
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {view === 'day' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div>
                      <h3 className="text-base font-semibold">
                        Agenda de {formatDateBR(selectedDate)}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {selectedDayRows.length} reserva(s) ativa(s) • {selectedDayGuests} pessoa(s)
                        {capacityRef > 0 ? ` (capacidade ref.: ${capacityRef} lugares)` : ''}
                      </p>
                    </div>
                    <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Adicionar reserva
                    </Button>
                  </div>

                  {selectedDayRows.length === 0 ? (
                    <EmptyState
                      icon={CalendarDays}
                      title="Dia livre"
                      description="Nenhuma reserva ativa para esta data com os filtros selecionados."
                    />
                  ) : (
                    <div className="divide-y divide-border">
                      {selectedDayRows.map((r) => (
                        <div
                          key={r.id}
                          className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-mono font-semibold text-primary shrink-0">
                              {formatTimeInTimezone(r.start_at, timezone)}–
                              {formatTimeInTimezone(r.end_at, timezone)}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">{r.customer_name}</p>
                              <p className="text-xs text-muted-foreground truncate">
                                {r.party_size} pess. • {locationMap.get(r.location_id) ?? '—'} •{' '}
                                {r.protocol}
                              </p>
                            </div>
                          </div>
                          <ReservationStatusBadge status={r.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Painel lateral de detalhes da data selecionada */}
          {view !== 'day' && (
            <Card className="xl:col-span-4 flex flex-col">
              <CardHeader>
                <CardTitle className="text-base">{formatDateBR(selectedDate)}</CardTitle>
                <CardDescription className="flex items-center gap-2">
                  <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>
                    {selectedDayRows.length} reserva(s) • {selectedDayGuests} pessoa(s)
                    {capacityRef > 0 ? ` / ${capacityRef} cap.` : ''}
                  </span>
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1 space-y-3">
                {capacityRef > 0 && (
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{
                        width: `${Math.min(100, Math.round((selectedDayGuests / capacityRef) * 100))}%`,
                      }}
                    />
                  </div>
                )}

                {selectedDayRows.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    Nenhuma reserva ativa nesta data.
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                    {selectedDayRows.map((r) => (
                      <li
                        key={r.id}
                        className="rounded-xl border border-border bg-background p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-primary">
                            {formatTimeInTimezone(r.start_at, timezone)}
                          </span>
                          <ReservationStatusBadge status={r.status} />
                        </div>
                        <p className="text-sm font-semibold text-foreground truncate">
                          {r.customer_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {r.party_size} pessoa(s) • {locationMap.get(r.location_id) ?? '—'}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Criar reserva nesta data
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <ReservationFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        restaurantId={restaurant.id}
        timezone={timezone}
        defaultDurationMin={restaurant.default_duration_min}
        locations={locations}
        tables={tables}
        reasons={reasons}
        editingReservation={null}
        defaultDate={selectedDate}
        onSaved={invalidateAll}
      />
    </div>
  );
}

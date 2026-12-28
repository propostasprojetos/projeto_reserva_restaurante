import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  Download,
  Percent,
  Users,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { TabIntro } from '@/components/shared/help-tip';
import { StatCard } from '@/components/shared/stat-card';
import { ReservationStatusBadge } from '@/components/shared/status-badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/state-views';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/features/auth/auth-context';
import { getTodayIsoInTimezone } from '@/features/booking/availability-calendar';
import { useLocations } from '@/features/locations/use-locations';
import { formatTimeInTimezone } from '@/features/reservations/reservation-helpers';
import { RESERVATION_STATUS_META } from '@/lib/constants';
import type { CapacityRuleRow, ReservationRow } from '@/lib/database.types';
import { escapeCsvCell, formatDateBR } from '@/lib/formatters';
import { requireSupabase } from '@/lib/supabase';

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + days));
  return dt.toISOString().slice(0, 10);
}

function getWeekBounds(todayIso: string): { start: string; end: string } {
  const [y, m, d] = todayIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  const dow = dt.getUTCDay(); // 0=dom
  const start = addDaysIso(todayIso, -dow);
  const end = addDaysIso(start, 6);
  return { start, end };
}

function getMonthBounds(todayIso: string): { start: string; end: string } {
  const [y, m] = todayIso.split('-').map(Number);
  const year = y ?? 2026;
  const month = m ?? 1;
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end };
}

export function AdminDashboardPage() {
  const { restaurant } = useAuth();
  const timezone = restaurant?.timezone ?? 'America/Sao_Paulo';
  const todayIso = useMemo(() => getTodayIsoInTimezone(timezone), [timezone]);
  const weekBounds = useMemo(() => getWeekBounds(todayIso), [todayIso]);
  const monthBounds = useMemo(() => getMonthBounds(todayIso), [todayIso]);

  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [chartRange, setChartRange] = useState<'7d' | '30d' | 'month'>('month');

  const locationsQuery = useLocations(restaurant?.id);
  const locations = locationsQuery.data ?? [];
  const locationMap = useMemo(
    () => new Map(locations.map((l) => [l.id, l.name])),
    [locations]
  );

  // Busca reservas do período amplo (cobrindo semana, mês e últimos 30 dias)
  const fetchStart = useMemo(() => {
    const thirtyDaysAgo = addDaysIso(todayIso, -29);
    return [monthBounds.start, weekBounds.start, thirtyDaysAgo].sort()[0] ?? monthBounds.start;
  }, [todayIso, monthBounds.start, weekBounds.start]);

  const fetchEnd = useMemo(() => {
    const inSevenDays = addDaysIso(todayIso, 6);
    return [monthBounds.end, weekBounds.end, inSevenDays].sort().reverse()[0] ?? monthBounds.end;
  }, [todayIso, monthBounds.end, weekBounds.end]);

  const reservationsQuery = useQuery<ReservationRow[]>({
    queryKey: ['dashboard-reservations', restaurant?.id, fetchStart, fetchEnd],
    enabled: Boolean(restaurant?.id),
    queryFn: async () => {
      if (!restaurant?.id) return [];
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('reservations')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .gte('reservation_date', fetchStart)
        .lte('reservation_date', fetchEnd)
        .order('start_at', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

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

  const allReservations = useMemo(() => {
    const rows = reservationsQuery.data ?? [];
    return locationFilter === 'all'
      ? rows
      : rows.filter((r) => r.location_id === locationFilter);
  }, [reservationsQuery.data, locationFilter]);

  const activeRows = useMemo(
    () =>
      allReservations.filter((r) =>
        ['pending', 'confirmed', 'completed'].includes(r.status)
      ),
    [allReservations]
  );

  const metrics = useMemo(() => {
    const todayRows = activeRows.filter((r) => r.reservation_date === todayIso);
    const weekRows = activeRows.filter(
      (r) => r.reservation_date >= weekBounds.start && r.reservation_date <= weekBounds.end
    );
    const monthRows = activeRows.filter(
      (r) => r.reservation_date >= monthBounds.start && r.reservation_date <= monthBounds.end
    );
    const monthAll = allReservations.filter(
      (r) => r.reservation_date >= monthBounds.start && r.reservation_date <= monthBounds.end
    );

    const expectedGuestsToday = todayRows.reduce((acc, r) => acc + r.party_size, 0);
    const pendingCount = activeRows.filter((r) => r.status === 'pending').length;
    const confirmedCount = monthAll.filter((r) => r.status === 'confirmed').length;
    const cancelledCount = monthAll.filter((r) => r.status === 'cancelled').length;

    // Capacidade base diária para estimar taxa de ocupação de hoje
    const rules = rulesQuery.data;
    let baseCap = 0;
    if (locationFilter !== 'all') {
      baseCap = locations.find((l) => l.id === locationFilter)?.max_capacity ?? 0;
    } else if (rules?.enable_max_guests_per_day && rules.max_guests_per_day) {
      baseCap = rules.max_guests_per_day;
    } else if (rules?.enable_max_concurrent_guests && rules.max_concurrent_guests) {
      baseCap = rules.max_concurrent_guests;
    } else {
      baseCap = locations
        .filter((l) => l.status === 'active')
        .reduce((acc, l) => acc + l.max_capacity, 0);
    }

    const occupancyPct =
      baseCap > 0 ? Math.min(100, Math.round((expectedGuestsToday / baseCap) * 100)) : 0;

    return {
      todayCount: todayRows.length,
      weekCount: weekRows.length,
      monthCount: monthRows.length,
      expectedGuestsToday,
      pendingCount,
      confirmedCount,
      cancelledCount,
      occupancyPct,
      baseCap,
      todayRows,
      monthAll,
    };
  }, [activeRows, allReservations, todayIso, weekBounds, monthBounds, rulesQuery.data, locations, locationFilter]);

  const chartData = useMemo(() => {
    const start =
      chartRange === '7d'
        ? addDaysIso(todayIso, -6)
        : chartRange === '30d'
          ? addDaysIso(todayIso, -29)
          : monthBounds.start;
    const end = chartRange === 'month' ? monthBounds.end : todayIso;

    const bucket = new Map<string, { label: string; reservas: number; pessoas: number }>();
    let cursor = start;
    while (cursor <= end) {
      bucket.set(cursor, {
        label: `${cursor.slice(8, 10)}/${cursor.slice(5, 7)}`,
        reservas: 0,
        pessoas: 0,
      });
      cursor = addDaysIso(cursor, 1);
    }

    for (const r of activeRows) {
      const entry = bucket.get(r.reservation_date);
      if (entry) {
        entry.reservas += 1;
        entry.pessoas += r.party_size;
      }
    }

    return [...bucket.values()];
  }, [activeRows, chartRange, todayIso, monthBounds]);

  const locationChartData = useMemo(() => {
    const counts = new Map<string, { name: string; pessoas: number; reservas: number }>();
    for (const r of activeRows) {
      if (r.reservation_date < monthBounds.start || r.reservation_date > monthBounds.end) continue;
      const name = locationMap.get(r.location_id) ?? 'Outros';
      const entry = counts.get(r.location_id) ?? { name, pessoas: 0, reservas: 0 };
      entry.pessoas += r.party_size;
      entry.reservas += 1;
      counts.set(r.location_id, entry);
    }
    return [...counts.values()].sort((a, b) => b.pessoas - a.pessoas);
  }, [activeRows, monthBounds, locationMap]);

  if (!restaurant) {
    return <LoadingState label="Carregando dashboard..." />;
  }

  const handleExportCsv = () => {
    const rows = metrics.monthAll;
    if (rows.length === 0) {
      toast.info('Não há reservas no período selecionado para exportar.');
      return;
    }

    const headers = [
      'Protocolo',
      'Data',
      'Horário',
      'Pessoas',
      'Localização',
      'Status',
      'Cliente',
      'Telefone',
      'E-mail',
      'Origem',
      'Observações',
    ];

    const lines = [
      headers.map(escapeCsvCell).join(';'),
      ...rows.map((r) =>
        [
          r.protocol,
          formatDateBR(r.reservation_date),
          formatTimeInTimezone(r.start_at, timezone),
          r.party_size,
          locationMap.get(r.location_id) ?? '',
          RESERVATION_STATUS_META[r.status].label,
          r.customer_name,
          r.customer_phone,
          r.customer_email ?? '',
          r.source === 'public' ? 'Portal público' : 'Painel admin',
          r.notes ?? '',
        ]
          .map(escapeCsvCell)
          .join(';')
      ),
    ];

    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reservas-${restaurant.slug}-${monthBounds.start.slice(0, 7)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Relatório CSV exportado com sucesso.');
  };

  const primaryColor = restaurant.primary_color || '#173D32';
  const accentColor = restaurant.accent_color || '#C9A45C';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`Resumo operacional de ${restaurant.name} (${formatDateBR(todayIso)}).`}
        actions={
          <>
            <select
              aria-label="Filtrar indicadores por localização"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="h-10 rounded-xl border border-input bg-card px-3 text-xs text-foreground"
            >
              <option value="all">Todas as localizações</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
            <Button type="button" variant="outline" onClick={handleExportCsv}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Exportar CSV (mês)
            </Button>
          </>
        }
      />

      <TabIntro
        title="Sobre esta página — Dashboard"
        description="Visão geral em tempo real do movimento de reservas de hoje, da semana e do mês, incluindo taxa de ocupação estimada, gráficos de demanda e lista das próximas reservas do dia."
        tip="Use 'Exportar CSV (mês)' para baixar o relatório compatível com Excel (protegido contra fórmulas indevidas)."
      />

      {reservationsQuery.isLoading ? (
        <LoadingState label="Calculando indicadores..." />
      ) : reservationsQuery.isError ? (
        <ErrorState onRetry={() => void reservationsQuery.refetch()} />
      ) : (
        <>
          {/* KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="Reservas de hoje" value={metrics.todayCount} icon={CalendarDays} />
            <StatCard title="Reservas da semana" value={metrics.weekCount} icon={CalendarRange} />
            <StatCard title="Reservas do mês" value={metrics.monthCount} icon={CalendarCheck} />
            <StatCard
              title="Pessoas esperadas hoje"
              value={metrics.expectedGuestsToday}
              icon={Users}
            />
            <StatCard
              title="Pendentes (aguardando)"
              value={metrics.pendingCount}
              icon={Clock}
              hint="No período carregado"
            />
            <StatCard
              title="Confirmadas (mês)"
              value={metrics.confirmedCount}
              icon={CheckCircle2}
            />
            <StatCard
              title="Cancelamentos (mês)"
              value={metrics.cancelledCount}
              icon={XCircle}
            />
            <StatCard
              title="Taxa de ocupação (hoje)"
              value={`${metrics.occupancyPct}%`}
              icon={Percent}
              hint={metrics.baseCap > 0 ? `Ref.: ${metrics.baseCap} lugares` : 'Configure a capacidade'}
            />
          </div>

          {/* Gráficos */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">Pessoas por dia</CardTitle>
                  <CardDescription>Reservas ativas (pendentes, confirmadas e concluídas).</CardDescription>
                </div>
                <div className="flex gap-1.5">
                  {(
                    [
                      ['7d', '7 dias'],
                      ['30d', '30 dias'],
                      ['month', 'Este mês'],
                    ] as const
                  ).map(([key, label]) => (
                    <Button
                      key={key}
                      type="button"
                      size="sm"
                      variant={chartRange === key ? 'default' : 'outline'}
                      onClick={() => setChartRange(key)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e4de" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e2e4de',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="pessoas" name="Pessoas" fill={primaryColor} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-4">
              <CardHeader>
                <CardTitle className="text-base">Pessoas por localização (mês)</CardTitle>
                <CardDescription>Distribuição nos ambientes ativos.</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                {locationChartData.length === 0 ? (
                  <EmptyState
                    title="Sem dados no mês"
                    description="As localizações mais procuradas aparecerão aqui."
                    className="h-full py-6"
                  />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={locationChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e4de" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={90}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #e2e4de',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="pessoas" name="Pessoas" radius={[0, 6, 6, 0]}>
                        {locationChartData.map((_, idx) => (
                          <Cell
                            key={idx}
                            fill={idx % 2 === 0 ? primaryColor : accentColor}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Próximas reservas de hoje */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">Reservas de hoje ({formatDateBR(todayIso)})</CardTitle>
                <CardDescription>Resumo rápido do movimento do dia.</CardDescription>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link to="/admin/reservas">Ver todas</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {metrics.todayRows.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">
                  Nenhuma reserva ativa programada para hoje.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {metrics.todayRows.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-mono font-semibold text-primary shrink-0">
                          {formatTimeInTimezone(r.start_at, timezone)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {r.customer_name}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {r.party_size} pessoa(s) • {locationMap.get(r.location_id) ?? '—'} •{' '}
                            {r.protocol}
                          </p>
                        </div>
                      </div>
                      <ReservationStatusBadge status={r.status} />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

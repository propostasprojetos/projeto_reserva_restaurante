import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Clock,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  ShieldCheck,
  Tag,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/state-views';
import {
  AvailabilityCalendar,
  getTodayIsoInTimezone,
} from '@/features/booking/availability-calendar';
import { BookingSuccessCard } from '@/features/booking/booking-success-card';
import {
  ReservationFormCard,
  type CompletedReservationSummary,
} from '@/features/booking/reservation-form-card';
import {
  useAvailableSlots,
  useMonthAvailability,
  usePublicLocations,
} from '@/features/booking/use-booking-queries';
import { formatDurationLabel } from '@/features/reasons/duration-utils';
import { usePublicReservationReasons } from '@/features/reasons/use-reasons';
import { usePublicRestaurant } from '@/features/settings/use-public-restaurant';
import { formatDateBR } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { buildWhatsAppLink } from '@/lib/whatsapp';

export function BookingHomePage() {
  const restaurantQuery = usePublicRestaurant();
  const restaurant = restaurantQuery.data;
  const timezone = restaurant?.timezone ?? 'America/Sao_Paulo';
  const displayName = restaurant?.name ?? 'Dona Ivone Butiquim';

  const todayIso = useMemo(() => getTodayIsoInTimezone(timezone), [timezone]);
  const [calYear, setCalYear] = useState(() => Number(todayIso.slice(0, 4)));
  const [calMonth, setCalMonth] = useState(() => Number(todayIso.slice(5, 7)));
  const [partySize, setPartySize] = useState(2);
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [reasonFilter, setReasonFilter] = useState<string>('none');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<{
    time: string;
    locationId: string;
    locationName: string;
  } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [completed, setCompleted] = useState<CompletedReservationSummary | null>(null);

  const selectedLocationId = locationFilter === 'all' ? null : locationFilter;
  const selectedReasonId = reasonFilter === 'none' ? null : reasonFilter;

  const locationsQuery = usePublicLocations(restaurant?.id);
  const reasonsQuery = usePublicReservationReasons(restaurant?.id);
  const monthQuery = useMonthAvailability({
    restaurantId: restaurant?.id,
    year: calYear,
    month: calMonth,
    partySize,
    locationId: selectedLocationId,
  });
  const slotsQuery = useAvailableSlots({
    restaurantId: restaurant?.id,
    date: selectedDate,
    partySize,
    locationId: selectedLocationId,
    reasonId: selectedReasonId,
  });

  const locations = locationsQuery.data ?? [];
  const reasons = reasonsQuery.data ?? [];
  const selectedReason = reasons.find((r) => r.id === selectedReasonId) ?? null;

  const groupedSlots = useMemo(() => {
    const map = new Map<
      string,
      Array<{ locationId: string; locationName: string; remainingGuests: number }>
    >();
    for (const s of slotsQuery.data ?? []) {
      if (!s.available) continue;
      const list = map.get(s.slot_time) ?? [];
      list.push({
        locationId: s.location_id,
        locationName: s.location_name,
        remainingGuests: s.remaining_guests,
      });
      map.set(s.slot_time, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [slotsQuery.data]);

  const whatsappUrl = restaurant?.whatsapp_number
    ? buildWhatsAppLink(
        restaurant.whatsapp_number,
        `Olá! Gostaria de informações sobre reservas no ${displayName}.`
      )
    : null;

  const handlePartySizeChange = (next: number) => {
    const clamped = Math.max(1, Math.min(100, next));
    setPartySize(clamped);
    setSelectedSlot(null);
    setShowForm(false);
  };

  const handleLocationChange = (value: string) => {
    setLocationFilter(value);
    setSelectedSlot(null);
    setShowForm(false);
  };

  const handleProceedToForm = () => {
    setShowForm(true);
    setTimeout(() => {
      document
        .getElementById('formulario-reserva')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleResetFlow = () => {
    setCompleted(null);
    setShowForm(false);
    setSelectedDate(null);
    setSelectedSlot(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12 space-y-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-primary px-6 py-10 text-primary-foreground shadow-sm sm:px-12 sm:py-12">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/15 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative max-w-2xl">
          <Badge className="mb-3 border-accent/30 bg-accent/20 text-accent">
            {displayName}
          </Badge>
          <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-4xl">
            Sua mesa reservada com conforto e praticidade.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-primary-foreground/85 sm:text-base">
            {restaurant?.description?.trim()
              ? restaurant.description
              : 'Consulte a disponibilidade real, escolha a data, o horário, a quantidade de pessoas e o ambiente desejado.'}
          </p>

          {(restaurant?.address || restaurant?.phone) && (
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-primary-foreground/80">
              {restaurant.address && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  {restaurant.address}
                </span>
              )}
              {restaurant.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  {restaurant.phone}
                </span>
              )}
            </div>
          )}

          {whatsappUrl && (
            <div className="mt-6">
              <Button asChild variant="accent">
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Falar no WhatsApp
                </a>
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* Fluxo de reserva */}
      {restaurantQuery.isLoading ? (
        <LoadingState label="Carregando informações do restaurante..." />
      ) : !restaurant ? (
        <EmptyState
          icon={CalendarDays}
          title="Restaurante ainda não disponível"
          description="Não foi possível carregar as configurações públicas do restaurante no momento."
        />
      ) : completed ? (
        <BookingSuccessCard
          summary={completed}
          restaurantName={displayName}
          whatsappNumber={restaurant.whatsapp_number}
          timezone={timezone}
          onNewReservation={handleResetFlow}
        />
      ) : (
        <div className="space-y-6">
          <section className="grid gap-6 lg:grid-cols-12" aria-label="Consulta de disponibilidade">
            {/* Coluna esquerda: Filtros + Calendário */}
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CalendarDays className="h-5 w-5 text-primary" aria-hidden="true" />
                  1. Escolha pessoas, ambiente e data
                </CardTitle>
                <CardDescription>
                  Disponibilidade real considerando horários, bloqueios, localizações e limites
                  ativos.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="booking-party-size" className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Quantidade de pessoas
                    </Label>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Diminuir pessoas"
                        disabled={partySize <= 1}
                        onClick={() => handlePartySizeChange(partySize - 1)}
                      >
                        <Minus className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <input
                        id="booking-party-size"
                        type="number"
                        min={1}
                        max={100}
                        value={partySize}
                        onChange={(e) => handlePartySizeChange(Number(e.target.value) || 1)}
                        className="h-10 w-full rounded-xl border border-input bg-card text-center text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Aumentar pessoas"
                        onClick={() => handlePartySizeChange(partySize + 1)}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="booking-location" className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Localização desejada
                    </Label>
                  <select
                    id="booking-location"
                    value={locationFilter}
                    onChange={(e) => handleLocationChange(e.target.value)}
                    disabled={locationsQuery.isLoading || locations.length === 0}
                    className="flex h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                  >
                    <option value="all">Qualquer ambiente disponível</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} (até {loc.max_capacity} pess.)
                      </option>
                    ))}
                  </select>
                </div>

                {reasons.length > 0 && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="booking-reason" className="flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Ocasião / motivo da reserva (opcional)
                    </Label>
                    <select
                      id="booking-reason"
                      value={reasonFilter}
                      onChange={(e) => {
                        setReasonFilter(e.target.value);
                        setSelectedSlot(null);
                        setShowForm(false);
                      }}
                      className="flex h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="none">Não informar</option>
                      {reasons.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                          {r.suggested_duration_min
                            ? ` (permanência estimada: ${formatDurationLabel(r.suggested_duration_min)})`
                            : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

                {locationsQuery.isSuccess && locations.length === 0 ? (
                  <EmptyState
                    icon={MapPin}
                    title="Nenhuma localização ativa"
                    description="O restaurante ainda não cadastrou ambientes disponíveis para reserva no painel administrativo."
                  />
                ) : monthQuery.isError ? (
                  <ErrorState
                    description="Não foi possível consultar o calendário agora. Tente novamente."
                    onRetry={() => void monthQuery.refetch()}
                  />
                ) : (
                  <AvailabilityCalendar
                    year={calYear}
                    month={calMonth}
                    timezone={timezone}
                    selectedDate={selectedDate}
                    availability={monthQuery.data ?? []}
                    isLoading={monthQuery.isLoading || monthQuery.isFetching}
                    onChangeMonth={(nextYear, nextMonth) => {
                      setCalYear(nextYear);
                      setCalMonth(nextMonth);
                    }}
                    onSelectDate={(isoDate) => {
                      setSelectedDate(isoDate);
                      setSelectedSlot(null);
                      setShowForm(false);
                    }}
                  />
                )}
              </CardContent>
            </Card>

            {/* Coluna direita: Horários disponíveis da data */}
            <Card className="lg:col-span-5 flex flex-col">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-primary" aria-hidden="true" />
                  {selectedDate ? `2. Horários em ${formatDateBR(selectedDate)}` : '2. Horários'}
                </CardTitle>
                <CardDescription>
                  {selectedDate
                    ? `Opções livres para ${partySize} pessoa(s)${
                        selectedLocationId
                          ? ` em ${locations.find((l) => l.id === selectedLocationId)?.name ?? ''}`
                          : ''
                      }.`
                    : 'Selecione uma data verde ou amarela no calendário para ver os horários.'}
                </CardDescription>
              </CardHeader>

              <CardContent className="flex-1 flex flex-col gap-4">
                {!selectedDate ? (
                  <EmptyState
                    icon={CalendarDays}
                    title="Escolha uma data"
                    description="Toque em um dia disponível no calendário ao lado para consultar os horários e ambientes livres."
                    className="flex-1 py-10"
                  />
                ) : slotsQuery.isLoading || slotsQuery.isFetching ? (
                  <LoadingState label="Buscando horários livres..." />
                ) : slotsQuery.isError ? (
                  <ErrorState onRetry={() => void slotsQuery.refetch()} />
                ) : groupedSlots.length === 0 ? (
                  <EmptyState
                    icon={Clock}
                    title="Sem horários livres"
                    description="Não há horários disponíveis para essa combinação de data, pessoas e localização. Tente outra data ou ambiente."
                    className="flex-1 py-8"
                  />
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-2">
                      {groupedSlots.map(([time, opts]) => {
                        const isActive = selectedSlot?.time === time;
                        const first = opts[0]!;
                        return (
                          <button
                            key={time}
                            type="button"
                            onClick={() => {
                              setSelectedSlot({
                                time,
                                locationId: first.locationId,
                                locationName: first.locationName,
                              });
                              setShowForm(false);
                            }}
                            aria-pressed={isActive}
                            className={cn(
                              'flex h-11 flex-col items-center justify-center rounded-xl border text-sm font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                              isActive
                                ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                                : 'bg-background text-foreground border-border hover:border-primary/40 hover:bg-available-bg hover:text-available-text'
                            )}
                          >
                            {time}
                          </button>
                        );
                      })}
                    </div>

                    {selectedSlot && (
                      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 space-y-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                          Ambientes disponíveis às {selectedSlot.time}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {(
                            groupedSlots.find(([t]) => t === selectedSlot.time)?.[1] ?? []
                          ).map((opt) => {
                            const chosen = selectedSlot.locationId === opt.locationId;
                            return (
                              <button
                                key={opt.locationId}
                                type="button"
                                onClick={() =>
                                  setSelectedSlot({
                                    time: selectedSlot.time,
                                    locationId: opt.locationId,
                                    locationName: opt.locationName,
                                  })
                                }
                                className={cn(
                                  'rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                                  chosen
                                    ? 'bg-primary text-primary-foreground border-primary'
                                    : 'bg-card text-foreground border-border hover:bg-secondary'
                                )}
                              >
                                {opt.locationName}
                              </button>
                            );
                          })}
                        </div>

                        {!showForm && (
                          <Button
                            type="button"
                            className="w-full"
                            size="lg"
                            onClick={handleProceedToForm}
                          >
                            Continuar para meus dados
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-auto pt-4 border-t border-border flex items-start gap-2 text-[11px] text-muted-foreground">
                  <ShieldCheck
                    className="h-4 w-4 shrink-0 text-primary mt-0.5"
                    aria-hidden="true"
                  />
                  <p>
                    Seus dados pessoais são protegidos conforme a{' '}
                    <Link
                      to="/privacidade"
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Política de Privacidade (LGPD)
                    </Link>
                    .
                  </p>
                </div>
              </CardContent>
            </Card>
          </section>

          {/* Passo 3: Formulário de reserva */}
          {showForm && selectedDate && selectedSlot && (
            <ReservationFormCard
              restaurantId={restaurant.id}
              date={selectedDate}
              time={selectedSlot.time}
              partySize={partySize}
              locationId={selectedSlot.locationId}
              locationName={selectedSlot.locationName}
              reasonId={selectedReasonId}
              reasonName={selectedReason?.name ?? null}
              approvalMode={restaurant.approval_mode}
              onSuccess={(summary) => {
                setCompleted(summary);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onConflict={() => {
                setShowForm(false);
                setSelectedSlot(null);
              }}
              onCancel={() => setShowForm(false)}
            />
          )}
        </div>
      )}
    </div>
  );
}

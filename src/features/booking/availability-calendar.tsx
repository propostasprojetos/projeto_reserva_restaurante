import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { AVAILABILITY_STATUS_META, type DayAvailabilityStatus } from '@/lib/constants';
import type { MonthAvailabilityDay } from '@/lib/database.types';
import { cn } from '@/lib/utils';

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

const WEEKDAY_HEADERS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const DAY_STYLE_MAP: Record<DayAvailabilityStatus, string> = {
  available:
    'bg-available-bg text-available-text border-available-border hover:brightness-95 cursor-pointer',
  low: 'bg-low-bg text-low-text border-low-border hover:brightness-95 cursor-pointer',
  full: 'bg-full-bg text-full-text border-full-border opacity-80 cursor-not-allowed',
  closed: 'bg-closed-bg text-closed-text border-transparent opacity-65 cursor-not-allowed',
};

export function getTodayIsoInTimezone(timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

interface AvailabilityCalendarProps {
  year: number;
  month: number; // 1-12
  timezone: string;
  selectedDate: string | null;
  availability: MonthAvailabilityDay[];
  isLoading: boolean;
  onChangeMonth: (year: number, month: number) => void;
  onSelectDate: (isoDate: string) => void;
}

export function AvailabilityCalendar({
  year,
  month,
  timezone,
  selectedDate,
  availability,
  isLoading,
  onChangeMonth,
  onSelectDate,
}: AvailabilityCalendarProps) {
  const todayIso = getTodayIsoInTimezone(timezone);
  const currentYear = Number(todayIso.slice(0, 4)) || new Date().getFullYear();
  const yearOptions = [currentYear, currentYear + 1, currentYear + 2];

  const byDate = new Map(availability.map((item) => [item.day_date, item]));
  const firstDayWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const goPrevMonth = () => {
    if (month === 1) onChangeMonth(year - 1, 12);
    else onChangeMonth(year, month - 1);
  };

  const goNextMonth = () => {
    if (month === 12) onChangeMonth(year + 1, 1);
    else onChangeMonth(year, month + 1);
  };

  const leadingBlanks = Array.from({ length: firstDayWeekday }, (_, i) => i);
  const dayNumbers = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  return (
    <div className="space-y-4">
      {/* Cabeçalho com navegação mês/ano */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={goPrevMonth}
          aria-label="Mês anterior"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground transition-colors hover:bg-secondary cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <select
            aria-label="Selecionar mês"
            value={month}
            onChange={(e) => onChangeMonth(year, Number(e.target.value))}
            className="h-10 rounded-xl border border-input bg-card px-2.5 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Selecionar ano"
            value={year}
            onChange={(e) => onChangeMonth(Number(e.target.value), month)}
            className="h-10 rounded-xl border border-input bg-card px-2.5 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {(yearOptions.includes(year) ? yearOptions : [year, ...yearOptions].sort()).map(
              (yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              )
            )}
          </select>
        </div>

        <button
          type="button"
          onClick={goNextMonth}
          aria-label="Próximo mês"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground transition-colors hover:bg-secondary cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Dias da semana */}
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {WEEKDAY_HEADERS.map((label) => (
          <div
            key={label}
            className="py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {label}
          </div>
        ))}
      </div>

      {/* Grade do mês */}
      <div className="relative">
        {isLoading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-card/75 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 text-xs font-medium text-primary">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Consultando disponibilidade...
            </div>
          </div>
        )}

        <div className="grid grid-cols-7 gap-1.5" role="grid" aria-label="Calendário de disponibilidade">
          {leadingBlanks.map((i) => (
            <div key={`blank-${i}`} aria-hidden="true" />
          ))}

          {dayNumbers.map((day) => {
            const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const info = byDate.get(iso);
            const status: DayAvailabilityStatus = info?.status ?? 'closed';
            const isSelectable = status === 'available' || status === 'low';
            const isSelected = selectedDate === iso;
            const isToday = iso === todayIso;
            const meta = AVAILABILITY_STATUS_META[status];

            const ariaLabel = `${day} de ${MONTH_NAMES[month - 1]} de ${year} — ${meta.label}${
              isToday ? ' (hoje)' : ''
            }${isSelectable && info ? `, ${info.available_slots} horário(s) livre(s)` : ''}`;

            return (
              <button
                key={iso}
                type="button"
                disabled={!isSelectable || isLoading}
                onClick={() => isSelectable && onSelectDate(iso)}
                aria-label={ariaLabel}
                aria-pressed={isSelected}
                aria-current={isToday ? 'date' : undefined}
                className={cn(
                  'relative flex h-11 sm:h-12 flex-col items-center justify-center rounded-xl border text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  DAY_STYLE_MAP[status],
                  isToday && 'ring-2 ring-accent/70 ring-offset-1',
                  isSelected &&
                    'bg-primary text-primary-foreground border-primary ring-2 ring-primary ring-offset-1 hover:brightness-100 opacity-100'
                )}
              >
                <span className="leading-none">{day}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-1 h-1.5 w-1.5 rounded-full',
                    isSelected ? 'bg-accent' : meta.dotClass
                  )}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Legenda acessível */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
        {(
          [
            AVAILABILITY_STATUS_META.available,
            AVAILABILITY_STATUS_META.low,
            AVAILABILITY_STATUS_META.full,
            AVAILABILITY_STATUS_META.closed,
          ] as const
        ).map((item) => (
          <span
            key={item.label}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium',
              item.badgeClass
            )}
          >
            <span className={cn('h-2 w-2 rounded-full', item.dotClass)} aria-hidden="true" />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

import { Badge } from '@/components/ui/badge';
import {
  AVAILABILITY_STATUS_META,
  RESERVATION_STATUS_META,
  type DayAvailabilityStatus,
  type ReservationStatus,
} from '@/lib/constants';
import { cn } from '@/lib/utils';

export function ReservationStatusBadge({
  status,
  className,
}: {
  status: ReservationStatus;
  className?: string;
}) {
  const meta = RESERVATION_STATUS_META[status];
  return <Badge className={cn('border', meta.badgeClass, className)}>{meta.label}</Badge>;
}

export function AvailabilityBadge({
  status,
  className,
}: {
  status: DayAvailabilityStatus;
  className?: string;
}) {
  const meta = AVAILABILITY_STATUS_META[status];
  return (
    <Badge className={cn('border', meta.badgeClass, className)}>
      <span className={cn('h-2 w-2 rounded-full', meta.dotClass)} aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}

import { bookingStatusLabels, type BookingStatus } from '@autohex/contracts';
import { Badge, type BadgeTone } from '@/components/ui/badge';

/** Колір бейджа статусу — таблиця docs/spec.md, M5 «Статуси і переходи». */
export const statusTone: Record<BookingStatus, BadgeTone> = {
  NEW: 'accent',
  CONFIRMED: 'dark',
  IN_PROGRESS: 'info',
  DONE: 'success',
  CANCELLED: 'muted',
};

export function StatusBadge({ status, className }: { status: BookingStatus; className?: string }) {
  return (
    <Badge tone={statusTone[status]} className={className}>
      {bookingStatusLabels[status]}
    </Badge>
  );
}

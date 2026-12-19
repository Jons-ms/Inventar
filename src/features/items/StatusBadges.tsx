import { CalendarClock } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { formatExpiry } from '@/lib/format';
import { daysUntil, expiryStatus, stockStatus } from '@/lib/status';
import type { Item } from '@/lib/types';

export function StatusBadges({ item, now = new Date() }: { item: Item; now?: Date }) {
  const stock = stockStatus(item);
  const expiry = expiryStatus(item, now);
  return (
    <>
      {stock === 'out' ? <Badge tone="danger">Закінчився</Badge> : null}
      {stock === 'low' ? <Badge tone="warn">Мало</Badge> : null}
      {item.expiresAt && (expiry === 'expired' || expiry === 'soon') ? (
        <Badge tone="info" icon={<CalendarClock aria-hidden className="size-3" />}>
          {formatExpiry(daysUntil(item.expiresAt, now))}
        </Badge>
      ) : null}
    </>
  );
}

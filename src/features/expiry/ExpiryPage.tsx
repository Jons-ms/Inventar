import { CalendarCheck, CalendarClock } from 'lucide-react';
import { useMemo } from 'react';
import { EmptyState } from '@/components/ui/EmptyState';
import { Card, PageHeader, SectionTitle } from '@/components/ui/Section';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { sheets } from '@/features/items/sheetsStore';
import { useCoreLoaded, useSpaceData } from '@/features/spaces/spaceDataStore';
import { cn } from '@/lib/cn';
import { formatDate, formatExpiry, formatQty } from '@/lib/format';
import { locationPath } from '@/lib/inventory';
import { daysUntil, EXPIRY_SOON_DAYS, expiryStatus } from '@/lib/status';
import type { Item } from '@/lib/types';

/** «Терміни»: що скоро зіпсується, згруповано за терміновістю. */
export function ExpiryPage() {
  const loaded = useCoreLoaded();
  const items = useSpaceData((s) => s.items);
  const locations = useSpaceData((s) => s.locations);
  const categories = useSpaceData((s) => s.categories);
  const now = new Date();
  const groups = useMemo(() => {
    const withDate = items
      .filter((i) => !i.deletedAt && i.expiresAt && expiryStatus(i) !== null)
      .sort((a, b) => a.expiresAt!.getTime() - b.expiresAt!.getTime());
    return [
      { key: 'expired', title: 'Прострочено', list: withDate.filter((i) => expiryStatus(i) === 'expired') },
      { key: 'soon', title: `Найближчі ${EXPIRY_SOON_DAYS} днів`, list: withDate.filter((i) => expiryStatus(i) === 'soon') },
      { key: 'later', title: 'Пізніше', list: withDate.filter((i) => expiryStatus(i) === 'ok') },
    ];
  }, [items]);
  const total = groups.reduce((n, g) => n + g.list.length, 0);
  const catById = new Map(categories.map((c) => [c.id, c]));

  const open = (item: Item) => sheets.openDetails(item.id);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Терміни" subtitle="Що скоро зіпсується — використайте спершу" />
      {!loaded ? (
        <ListSkeleton rows={4} />
      ) : total === 0 ? (
        <EmptyState
          icon={<CalendarCheck />}
          title="Немає товарів з терміном придатності"
          text="Вкажіть «Придатний до» в картці товару — і тут з’явиться нагадування, що використати першим."
        />
      ) : (
        <div className="flex flex-col gap-5">
          {groups
            .filter((g) => g.list.length > 0)
            .map((g) => (
              <section key={g.key} aria-labelledby={`exp-${g.key}`}>
                <SectionTitle>
                  <span id={`exp-${g.key}`}>{g.title}</span>
                </SectionTitle>
                <Card className="divide-y divide-border">
                  {g.list.map((item) => {
                    const days = daysUntil(item.expiresAt!, now);
                    const cat = catById.get(item.categoryId);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => open(item)}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2"
                      >
                        <span
                          aria-hidden
                          className={cn(
                            'flex size-11 shrink-0 flex-col items-center justify-center rounded-2xl text-xs leading-none font-bold',
                            g.key === 'later' ? 'bg-surface-2 text-muted' : 'bg-info-soft text-info-text',
                          )}
                        >
                          <CalendarClock className="mb-0.5 size-4" />
                          {Math.abs(days)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-fg">
                            {cat ? `${cat.emoji} ` : ''}
                            {item.name}
                          </span>
                          <span className="block truncate text-[13px] text-muted">
                            {formatExpiry(days)} · {formatDate(item.expiresAt!, now)} · {locationPath(locations, item.locationId)}
                          </span>
                        </span>
                        <span className="shrink-0 font-semibold tabular">
                          {formatQty(item.quantity)} <span className="text-sm font-normal text-muted">{item.unit}</span>
                        </span>
                      </button>
                    );
                  })}
                </Card>
              </section>
            ))}
        </div>
      )}
    </div>
  );
}

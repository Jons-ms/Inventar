import { Boxes, CalendarClock, CircleAlert, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { InventoryStats, StatusFilter } from '@/lib/inventory';
import { inventoryUi, useInventoryUi } from './inventoryUi';

interface Tile {
  key: StatusFilter | null;
  label: string;
  value: number;
  icon: ReactNode;
  tone: string;
  activeTone: string;
}

/** Плитки статистики: кожна працює як фільтр списку. */
export function StatsTiles({ stats }: { stats: InventoryStats }) {
  const status = useInventoryUi((s) => s.status);
  const tiles: Tile[] = [
    { key: null, label: 'Усього', value: stats.total, icon: <Boxes />, tone: 'text-fg', activeTone: 'border-fg' },
    { key: 'low', label: 'Мало', value: stats.low, icon: <TriangleAlert />, tone: 'text-warn-text', activeTone: 'border-warn bg-warn-soft' },
    { key: 'out', label: 'Закінчилось', value: stats.out, icon: <CircleAlert />, tone: 'text-danger-text', activeTone: 'border-danger bg-danger-soft' },
    { key: 'expiring', label: 'Скоро зіпсується', value: stats.expiring, icon: <CalendarClock />, tone: 'text-info-text', activeTone: 'border-info bg-info-soft' },
  ];
  return (
    <div className="grid grid-cols-4 gap-2" role="group" aria-label="Статистика та швидкі фільтри">
      {tiles.map((t) => {
        const active = t.key === status;
        return (
          <button
            key={t.label}
            type="button"
            aria-pressed={active}
            onClick={() => (t.key ? inventoryUi.setStatus(t.key) : useInventoryUi.setState({ status: null }))}
            className={cn(
              'flex min-h-[76px] flex-col items-start justify-between gap-1 rounded-2xl border bg-surface p-2.5 text-left shadow-card transition-colors sm:p-3',
              active ? t.activeTone : 'border-border hover:border-border-strong',
            )}
          >
            <span className={cn('flex items-center gap-1 [&>svg]:size-4', t.tone)} aria-hidden>
              {t.icon}
            </span>
            <span className={cn('text-2xl leading-none font-bold tabular', t.value > 0 || !t.key ? t.tone : 'text-muted')}>
              {t.value}
            </span>
            <span className="line-clamp-2 text-[11px] leading-tight font-medium text-muted sm:text-xs">{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

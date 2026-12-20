import { LayoutGrid, Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { openLocationSheet } from '@/features/locations/locationSheetStore';
import { LocationIcon } from '@/features/locations/icons';
import { cn } from '@/lib/cn';
import type { Item, Location } from '@/lib/types';
import { inventoryUi } from './inventoryUi';

interface Props {
  locations: readonly Location[];
  items: readonly Item[];
  value: string | null;
  canEdit: boolean;
}

/** Горизонтальні вкладки локацій (головне меню) з вкладкою «Усі», коли локацій кілька. */
export function LocationTabs({ locations, items, value, canEdit }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const counts = new Map<string, number>();
  for (const i of items) if (!i.deletedAt) counts.set(i.locationId, (counts.get(i.locationId) ?? 0) + 1);

  useEffect(() => {
    scroller.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  }, [value]);

  const tab = (active: boolean) =>
    cn(
      'inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full border px-4 text-[15px] font-medium whitespace-nowrap transition-colors',
      active ? 'border-fg bg-fg text-bg' : 'border-border bg-surface text-fg hover:bg-surface-2',
    );

  return (
    <nav aria-label="Локації" className="-mx-4 lg:mx-0">
      <div ref={scroller} className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-1 lg:px-0">
        {locations.length > 1 ? (
          <button type="button" aria-pressed={value === null} onClick={() => inventoryUi.setLocation(null)} className={tab(value === null)}>
            <LayoutGrid aria-hidden className="size-4" />
            Усі
            <span className="text-xs opacity-70 tabular">{items.filter((i) => !i.deletedAt).length}</span>
          </button>
        ) : null}
        {locations.map((loc) => (
          <button
            key={loc.id}
            type="button"
            aria-pressed={value === loc.id || (locations.length === 1 && value === null)}
            onClick={() => inventoryUi.setLocation(loc.id)}
            className={tab(value === loc.id || (locations.length === 1 && value === null))}
          >
            <span
              aria-hidden
              className="flex size-6 items-center justify-center rounded-full text-white"
              style={{ backgroundColor: loc.color }}
            >
              <LocationIcon icon={loc.icon} className="size-3.5" />
            </span>
            {loc.name}
            <span className="text-xs opacity-70 tabular">{counts.get(loc.id) ?? 0}</span>
          </button>
        ))}
        {canEdit ? (
          <button
            type="button"
            onClick={() => openLocationSheet('new', (id) => inventoryUi.setLocation(id))}
            className={cn(tab(false), 'border-dashed text-muted')}
          >
            <Plus aria-hidden className="size-4" />
            Нова локація
          </button>
        ) : null}
      </div>
    </nav>
  );
}

import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { formatQty } from '@/lib/format';
import { locationPath } from '@/lib/inventory';
import { fuzzySearch } from '@/lib/search';
import type { Item } from '@/lib/types';

/**
 * Пошук і вибір товару зі списку (для прив'язки штрихкоду чи об'єднання).
 * `disabledReason` повертає причину, чому товар не можна обрати, або null.
 */
export function ItemPicker({
  onPick,
  exclude,
  disabledReason,
  initialQuery = '',
  label = 'Знайти товар',
}: {
  onPick: (item: Item) => void;
  exclude?: string;
  disabledReason?: (item: Item) => string | null;
  initialQuery?: string;
  label?: string;
}) {
  const items = useSpaceData((s) => s.items);
  const locations = useSpaceData((s) => s.locations);
  const categories = useSpaceData((s) => s.categories);
  const [query, setQuery] = useState(initialQuery);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const list = useMemo(() => {
    const active = items.filter((i) => !i.deletedAt && i.id !== exclude);
    const found = fuzzySearch(active, query, (i) => [i.name, i.note, catById.get(i.categoryId)?.name]);
    return (query.trim() ? found : found.sort((a, b) => a.name.localeCompare(b.name, 'uk'))).slice(0, 50);
  }, [items, exclude, query, catById]);

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={label}
          placeholder="Назва товару…"
          className="min-h-12 w-full rounded-2xl border border-border bg-surface pr-4 pl-11 text-[16px] placeholder:text-muted focus:border-accent focus:outline-none"
        />
      </div>
      {list.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">Нічого не знайдено</p>
      ) : (
        <ul className="flex max-h-[45dvh] flex-col gap-1.5 overflow-y-auto" aria-label="Товари">
          {list.map((item) => {
            const reason = disabledReason?.(item) ?? null;
            const cat = catById.get(item.categoryId);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={Boolean(reason)}
                  onClick={() => onPick(item)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-border bg-surface px-3 py-2 text-left hover:bg-surface-2 disabled:opacity-50"
                >
                  <span aria-hidden className="text-xl">
                    {cat?.emoji ?? '📦'}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{item.name}</span>
                    <span className="block truncate text-sm text-muted">
                      {reason ?? locationPath(locations, item.locationId)}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular">
                    {formatQty(item.quantity)} {item.unit}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

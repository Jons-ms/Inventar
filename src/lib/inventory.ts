import { fuzzySearch } from './search';
import { isExpiringSoon, stockStatus } from './status';
import type { Category, Item, Location } from './types';

export type StatusFilter = 'low' | 'out' | 'expiring';
export type SortKey = 'name' | 'quantity' | 'status' | 'updated';

export const SORT_LABELS: Record<SortKey, string> = {
  name: 'За назвою',
  quantity: 'За кількістю',
  status: 'За станом',
  updated: 'Останні зміни',
};

export interface InventoryFilter {
  /** null — вкладка «Усі» */
  locationId: string | null;
  categoryIds: readonly string[];
  status: StatusFilter | null;
  query: string;
}

export interface InventoryStats {
  total: number;
  low: number;
  out: number;
  expiring: number;
}

export function activeItems(items: readonly Item[]): Item[] {
  return items.filter((i) => !i.deletedAt);
}

export function matchesStatus(item: Item, status: StatusFilter, now: Date): boolean {
  switch (status) {
    case 'low':
      return stockStatus(item) === 'low';
    case 'out':
      return stockStatus(item) === 'out';
    case 'expiring':
      return isExpiringSoon(item, now);
  }
}

export function computeStats(items: readonly Item[], now: Date = new Date()): InventoryStats {
  const stats: InventoryStats = { total: 0, low: 0, out: 0, expiring: 0 };
  for (const item of items) {
    if (item.deletedAt) continue;
    stats.total++;
    const status = stockStatus(item);
    if (status === 'low') stats.low++;
    if (status === 'out') stats.out++;
    if (isExpiringSoon(item, now)) stats.expiring++;
  }
  return stats;
}

/** Ідентифікатори локації та всіх її вкладених (для «Дім → Кухня → Шафа»). */
export function locationWithDescendants(
  locations: readonly Location[],
  rootId: string,
): Set<string> {
  const ids = new Set([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const loc of locations) {
      if (loc.parentId && ids.has(loc.parentId) && !ids.has(loc.id)) {
        ids.add(loc.id);
        added = true;
      }
    }
  }
  return ids;
}

const STATUS_RANK = { out: 0, low: 1, ok: 2 } as const;

export function sortItems(items: readonly Item[], key: SortKey): Item[] {
  const byName = (a: Item, b: Item) => a.name.localeCompare(b.name, 'uk');
  const copy = [...items];
  switch (key) {
    case 'name':
      return copy.sort(byName);
    case 'quantity':
      return copy.sort((a, b) => a.quantity - b.quantity || byName(a, b));
    case 'status':
      return copy.sort(
        (a, b) => STATUS_RANK[stockStatus(a)] - STATUS_RANK[stockStatus(b)] || byName(a, b),
      );
    case 'updated':
      return copy.sort(
        (a, b) => (b.updatedAt?.getTime() ?? Infinity) - (a.updatedAt?.getTime() ?? Infinity),
      );
  }
}

/**
 * Пошук іде по всіх локаціях одразу: якщо є запит, фільтр локації ігнорується,
 * а на картці показується підпис локації.
 */
export function filterItems(
  items: readonly Item[],
  filter: InventoryFilter,
  ctx: { locations: readonly Location[]; categories: readonly Category[]; now?: Date },
): Item[] {
  const now = ctx.now ?? new Date();
  const query = filter.query.trim();
  let list = activeItems(items);
  if (!query && filter.locationId) {
    const ids = locationWithDescendants(ctx.locations, filter.locationId);
    list = list.filter((i) => ids.has(i.locationId));
  }
  if (filter.categoryIds.length > 0) {
    const cats = new Set(filter.categoryIds);
    list = list.filter((i) => cats.has(i.categoryId));
  }
  if (filter.status) {
    const status = filter.status;
    list = list.filter((i) => matchesStatus(i, status, now));
  }
  if (query) {
    const catName = new Map(ctx.categories.map((c) => [c.id, c.name]));
    list = fuzzySearch(list, query, (i) => [i.name, i.note, catName.get(i.categoryId), i.barcode]);
  }
  return list;
}

/** Шукає «такий самий» товар (назва без регістру + одиниця) у локації — для злиття. */
export function findDuplicate(
  items: readonly Item[],
  probe: { nameLower: string; unit: string; locationId?: string },
  excludeId?: string,
): Item | undefined {
  return items.find(
    (i) =>
      !i.deletedAt &&
      i.id !== excludeId &&
      i.nameLower === probe.nameLower &&
      i.unit === probe.unit &&
      (probe.locationId === undefined || i.locationId === probe.locationId),
  );
}

/** Нормалізована назва для nameLower і порівняння дублікатів. */
export function toNameLower(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('uk');
}

/** Шлях локації: «Дім → Кухня → Шафа 2». */
export function locationPath(locations: readonly Location[], id: string): string {
  const byId = new Map(locations.map((l) => [l.id, l]));
  const parts: string[] = [];
  let current = byId.get(id);
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    parts.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return parts.join(' → ');
}

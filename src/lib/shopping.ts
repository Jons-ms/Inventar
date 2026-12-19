import { ceilToStep, roundQty, stepFor } from './quantity';
import { isOut, needsRestock } from './status';
import type { Item } from './types';

/** До якого рівня докуповувати: бажаний запас (target), а якщо його немає — мінімум. */
export function restockGoal(item: Pick<Item, 'minimum' | 'target'>): number {
  const target = item.target ?? null;
  if (target != null && target > 0) return Math.max(target, item.minimum);
  return item.minimum;
}

/**
 * Скільки докупити: «ціль − залишок», не менше нуля, округлено вгору до кроку одиниці.
 * Без target ціль — мінімум, тобто «докупити = мінімум − залишок».
 */
export function toBuyQty(item: Pick<Item, 'minimum' | 'target' | 'quantity' | 'unit'>): number {
  const missing = roundQty(restockGoal(item) - item.quantity);
  if (missing <= 0) return 0;
  return ceilToStep(missing, stepFor(item.unit));
}

export interface AutoShoppingEntry {
  key: string;
  itemId: string;
  name: string;
  qty: number;
  unit: Item['unit'];
  locationId: string;
  status: 'out' | 'low';
}

/** Автоматичний список: товари «мало» або «закінчився», яким справді треба щось докупити. */
export function buildAutoShoppingList(items: readonly Item[]): AutoShoppingEntry[] {
  const entries: AutoShoppingEntry[] = [];
  for (const item of items) {
    if (item.deletedAt || !needsRestock(item)) continue;
    const qty = toBuyQty(item);
    if (qty <= 0) continue;
    entries.push({
      key: `auto:${item.id}`,
      itemId: item.id,
      name: item.name,
      qty,
      unit: item.unit,
      locationId: item.locationId,
      status: isOut(item) ? 'out' : 'low',
    });
  }
  return entries.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'out' ? -1 : 1;
    return a.name.localeCompare(b.name, 'uk');
  });
}

/** Текст для «Поділитися» / «Копіювати». */
export function shoppingListText(
  lines: readonly { name: string; qty: number; unit: string }[],
  formatQty: (qty: number) => string,
  title = 'Що докупити',
): string {
  const body = lines.map((l) => `• ${l.name} — ${formatQty(l.qty)} ${l.unit}`).join('\n');
  return `${title}:\n${body}`;
}

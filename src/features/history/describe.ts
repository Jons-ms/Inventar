import { formatDelta, formatQty } from '@/lib/format';
import type { HistoryEntry } from '@/lib/types';

const FIELD_LABELS: Record<string, string> = {
  name: 'назва',
  categoryId: 'категорія',
  locationId: 'локація',
  quantity: 'кількість',
  unit: 'одиниця',
  minimum: 'мінімум',
  target: 'бажаний запас',
  expiresAt: 'термін',
  price: 'ціна',
  barcode: 'штрихкод',
  photoUrl: 'фото',
  note: 'нотатка',
};

type Snap = Record<string, unknown> | null;

/** Людський опис запису історії: «+7 (3 → 10)», «Дім → Склад, 3 шт» тощо. */
export function describeEntry(entry: HistoryEntry): { action: string; detail: string } {
  const unit = entry.unit ?? '';
  switch (entry.type) {
    case 'create': {
      const after = entry.after as Snap;
      const q = typeof after?.quantity === 'number' ? after.quantity : null;
      return { action: 'додано', detail: q != null ? `${formatQty(q)} ${unit}` : '' };
    }
    case 'qty': {
      const before = typeof entry.before === 'number' ? entry.before : null;
      const after = typeof entry.after === 'number' ? entry.after : null;
      const prefix =
        entry.source === 'restock'
          ? 'куплено '
          : entry.source === 'undo'
            ? 'скасовано: '
            : entry.source === 'merge'
              ? 'об’єднано: '
              : '';
      return {
        action: `${prefix}${formatDelta(entry.delta ?? 0)} ${unit}`.trim(),
        detail: before != null && after != null ? `${formatQty(before)} → ${formatQty(after)}` : '',
      };
    }
    case 'move': {
      return {
        action: entry.full ? 'переміщено' : `перенесено ${formatQty(entry.delta ?? 0)} ${unit}`,
        detail: entry.locationName,
      };
    }
    case 'update': {
      if (entry.source === 'merge') {
        const before = (entry.before as Snap) ?? {};
        const after = (entry.after as Snap) ?? {};
        const q = (v: unknown) => (typeof v === 'number' ? formatQty(v) : null);
        const detail = q(before.quantity) && q(after.quantity) ? `${q(before.quantity)} → ${q(after.quantity)} ${unit}` : '';
        return { action: 'об’єднано з іншим товаром', detail: detail.trim() };
      }
      const keys = Object.keys((entry.after as Snap) ?? {});
      const labels = keys.map((k) => FIELD_LABELS[k] ?? k);
      const before = (entry.before as Snap) ?? {};
      const after = (entry.after as Snap) ?? {};
      if (keys.length === 1 && keys[0] === 'barcode') {
        const count = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().split(/\s+/).length : 0);
        const diff = count(after.barcode) - count(before.barcode);
        return { action: diff > 0 ? 'додано штрихкод' : diff < 0 ? 'прибрано штрихкод' : 'змінено штрихкод', detail: '' };
      }
      if (keys.length === 1 && keys[0] && ['minimum', 'target', 'name', 'price'].includes(keys[0])) {
        const k = keys[0];
        const fmt = (v: unknown) => (typeof v === 'number' ? formatQty(v) : v == null ? '—' : String(v));
        return { action: `змінено ${labels[0]}`, detail: `${fmt(before[k])} → ${fmt(after[k])}` };
      }
      return { action: 'змінено', detail: labels.join(', ') };
    }
    case 'delete':
      return { action: 'видалено в кошик', detail: '' };
    case 'restore':
      return { action: 'відновлено', detail: '' };
  }
}

import {
  collection,
  limit,
  orderBy,
  query,
  startAfter,
  Timestamp,
  where,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { changeQty, moveItem, newOpId, restoreItem, softDelete, updateItem } from '@/features/items/itemsApi';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { snapData, toDate } from '@/lib/convert';
import { db } from '@/lib/firebase';
import type { HistoryEntry, HistoryType, Item } from '@/lib/types';

export const HISTORY_PAGE_SIZE = 30;

export type Period = 'all' | 'today' | '7d' | '30d';

export interface HistoryFilter {
  itemId: string | null;
  uid: string | null;
  period: Period;
}

export function toHistoryEntry(snap: QueryDocumentSnapshot<DocumentData>): HistoryEntry {
  const d = snapData(snap);
  return {
    id: snap.id,
    itemId: String(d.itemId ?? ''),
    itemName: String(d.itemName ?? ''),
    type: d.type as HistoryType,
    before: d.before ?? null,
    after: d.after ?? null,
    delta: typeof d.delta === 'number' ? d.delta : null,
    unit: typeof d.unit === 'string' ? d.unit : null,
    locationName: String(d.locationName ?? ''),
    uid: String(d.uid ?? ''),
    userName: String(d.userName ?? ''),
    at: toDate(d.at),
    startedAt: toDate(d.startedAt),
    count: typeof d.count === 'number' ? d.count : 1,
    source: typeof d.source === 'string' ? d.source : null,
    full: d.full === true,
  };
}

export function periodStart(period: Period, now = new Date()): Date | null {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (period) {
    case 'all':
      return null;
    case 'today':
      return start;
    case '7d':
      return new Date(start.getTime() - 6 * 86_400_000);
    case '30d':
      return new Date(start.getTime() - 29 * 86_400_000);
  }
}

/** Запит сторінки історії (по 30) з фільтрами. Індекси — у firestore.indexes.json. */
export function historyQuery(
  spaceId: string,
  filter: HistoryFilter,
  cursor?: QueryDocumentSnapshot<DocumentData> | null,
) {
  const constraints: QueryConstraint[] = [];
  if (filter.itemId) constraints.push(where('itemId', '==', filter.itemId));
  if (filter.uid) constraints.push(where('uid', '==', filter.uid));
  const since = periodStart(filter.period);
  if (since) constraints.push(where('at', '>=', Timestamp.fromDate(since)));
  constraints.push(orderBy('at', 'desc'));
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(HISTORY_PAGE_SIZE));
  return query(collection(db, 'spaces', spaceId, 'history'), ...constraints);
}

function findItem(id: string | null | undefined): Item | undefined {
  if (!id) return undefined;
  return useSpaceData.getState().items.find((i) => i.id === id);
}

type Snapshot = Record<string, unknown> | null;

/**
 * Чи можна скасувати запис: лише моя остання дія, і лише якщо після неї
 * ніхто не змінював цей товар (щоб не затерти чужі зміни).
 */
export function canUndo(entry: HistoryEntry, entries: readonly HistoryEntry[], uid: string): boolean {
  if (entry.uid !== uid) return false;
  const myLatest = entries.find((e) => e.uid === uid);
  if (myLatest?.id !== entry.id) return false;
  const latestForItem = entries.find((e) => e.itemId === entry.itemId);
  if (latestForItem?.id !== entry.id) return false;
  const item = findItem(entry.itemId);
  if (!item && entry.type !== 'move') return false;
  if (entry.type === 'move') return Boolean(findItem((entry.after as Snapshot)?.itemId as string));
  return true;
}

/** Скасовує дію: повертає товар у стан «до». Новий запис в історії зробить сервер. */
export function undoEntry(entry: HistoryEntry): void {
  const item = findItem(entry.itemId);
  const op = { id: newOpId(), kind: 'undo' as const, log: true };
  switch (entry.type) {
    case 'qty': {
      if (!item || entry.delta == null) return;
      changeQty(item, -entry.delta, op);
      break;
    }
    case 'create': {
      if (item) softDelete(item);
      break;
    }
    case 'delete': {
      if (item) restoreItem(item);
      break;
    }
    case 'restore': {
      if (item) softDelete(item);
      break;
    }
    case 'move': {
      const before = entry.before as Snapshot;
      const after = entry.after as Snapshot;
      const target = findItem(after?.itemId as string);
      const fromLocation = before?.locationId as string | undefined;
      if (!target || !fromLocation || entry.delta == null) return;
      moveItem(target, fromLocation, Math.min(entry.delta, target.quantity));
      break;
    }
    case 'update': {
      if (!item) return;
      const before = (entry.before as Snapshot) ?? {};
      const val = <T,>(key: string, current: T): T => {
        if (!(key in before)) return current;
        const v = before[key] as unknown;
        if (v && typeof (v as Timestamp).toDate === 'function') return (v as Timestamp).toDate() as T;
        return v as T;
      };
      updateItem(
        item,
        {
          name: val('name', item.name),
          categoryId: val('categoryId', item.categoryId),
          locationId: item.locationId,
          quantity: val('quantity', item.quantity),
          unit: val('unit', item.unit),
          minimum: val('minimum', item.minimum),
          target: val('target', item.target ?? null),
          expiresAt: val('expiresAt', item.expiresAt ?? null),
          price: val('price', item.price ?? null),
          barcode: val('barcode', item.barcode ?? null),
          note: val('note', item.note ?? null),
          ...('photoUrl' in before ? { photoUrl: (before.photoUrl as string | null) ?? null } : {}),
        },
        op,
      );
      break;
    }
  }
  toast.success('Дію скасовано');
}

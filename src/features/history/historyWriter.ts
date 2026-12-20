import { collection, doc, serverTimestamp, type WriteBatch } from 'firebase/firestore';
import { requireUser, type AuthUser } from '@/features/auth/authStore';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { currentSpaceId } from '@/features/spaces/spacesStore';
import { db } from '@/lib/firebase';
import {
  HISTORY_GROUP_WINDOW_MS,
  planHistory,
  roundQty,
  type HistoryPlan,
  type ItemOp,
  type ItemSnapshot,
} from '@/lib/historyPlan';
import type { Item } from '@/lib/types';

/** Ім'я учасника так само, як його перевіряють правила: displayName з токена або початок пошти. */
export function memberNameFor(user: Pick<AuthUser, 'name' | 'email' | 'rawName'>): string {
  if (user.rawName) return user.rawName;
  return user.email ? (user.email.split('@')[0] ?? user.name) : user.name;
}

export function snapOf(item: Item, patch: Partial<ItemSnapshot> = {}): ItemSnapshot {
  return {
    name: item.name,
    quantity: item.quantity,
    unit: item.unit,
    minimum: item.minimum,
    target: item.target ?? null,
    categoryId: item.categoryId,
    locationId: item.locationId,
    expiresAt: item.expiresAt ?? null,
    price: item.price ?? null,
    barcode: item.barcode ?? null,
    photoUrl: item.photoUrl ?? null,
    note: item.note ?? null,
    updatedBy: item.updatedBy,
    deletedAt: item.deletedAt ?? null,
    op: null,
    ...patch,
  };
}

interface Group {
  entryId: string;
  uid: string;
  delta: number;
  count: number;
  startedAtMs: number;
}

/** Мої відкриті групи дрібних змін кількості (за товаром). */
const groups = new Map<string, Group>();

function historyCol() {
  return collection(db, 'spaces', currentSpaceId(), 'history');
}

function locationName(id: string): string {
  return useSpaceData.getState().locations.find((l) => l.id === id)?.name ?? '—';
}

function userName(uid: string): string {
  const member = useSpaceData.getState().members.find((m) => m.uid === uid);
  return member?.name ?? memberNameFor(requireUser());
}

function payload(plan: HistoryPlan): Record<string, unknown> {
  switch (plan.type) {
    case 'create':
      return { before: null, after: plan.after, delta: null, locationName: locationName(plan.locationId) };
    case 'qty':
      return {
        before: plan.before,
        after: plan.after,
        delta: plan.delta,
        groupable: plan.groupable,
        locationName: locationName(plan.locationId),
      };
    case 'move':
      return {
        before: {
          locationId: plan.fromLocationId,
          locationName: locationName(plan.fromLocationId),
          quantity: plan.quantityBefore,
          itemId: plan.sourceItemId,
        },
        after: {
          locationId: plan.toLocationId,
          locationName: locationName(plan.toLocationId),
          itemId: plan.targetItemId,
        },
        delta: plan.amount,
        full: plan.full,
        locationName: `${locationName(plan.fromLocationId)} → ${locationName(plan.toLocationId)}`,
      };
    case 'update':
      return { before: plan.before, after: plan.after, delta: null, locationName: locationName(plan.locationId) };
    case 'delete':
      return { before: { quantity: plan.quantity }, after: null, delta: null, locationName: locationName(plan.locationId) };
    case 'restore':
      return { before: null, after: { quantity: plan.quantity }, delta: null, locationName: locationName(plan.locationId) };
  }
}

/**
 * Додає запис історії в той самий batch, що й зміну товару (атомарно, працює офлайн).
 * Дрібні зміни кількості однієї людини по товару протягом 60 с зливаються в один запис;
 * якщо вони взаємно скасувались (+1, −1) — запис прибирається.
 * @param historyItemId товар, до якого прив'язати запис (у batch його має змінити цей самий користувач)
 */
export function recordHistory(
  batch: WriteBatch,
  historyItemId: string,
  before: ItemSnapshot | null,
  after: ItemSnapshot | null,
  op: ItemOp | null = null,
): void {
  const uid = requireUser().uid;
  const plan = planHistory(before, after ? { ...after, updatedBy: uid, op } : null, historyItemId);
  if (!plan) return;
  const now = Date.now();

  if (plan.type === 'qty' && plan.groupable) {
    const group = groups.get(historyItemId);
    if (group && group.uid === uid && now - group.startedAtMs < HISTORY_GROUP_WINDOW_MS) {
      const delta = roundQty(group.delta + plan.delta);
      const ref = doc(historyCol(), group.entryId);
      if (delta === 0) {
        batch.delete(ref);
        groups.delete(historyItemId);
      } else {
        batch.update(ref, { after: plan.after, delta, count: group.count + 1, at: serverTimestamp() });
        group.delta = delta;
        group.count += 1;
      }
      return;
    }
  }

  const ref = doc(historyCol());
  batch.set(ref, {
    itemId: historyItemId,
    itemName: plan.itemName,
    type: plan.type,
    unit: plan.unit,
    source: plan.source,
    uid,
    userName: userName(uid),
    at: serverTimestamp(),
    startedAt: serverTimestamp(),
    count: 1,
    ...payload(plan),
  });
  if (plan.type === 'qty' && plan.groupable) {
    groups.set(historyItemId, { entryId: ref.id, uid, delta: plan.delta, count: 1, startedAtMs: now });
  } else {
    groups.delete(historyItemId);
  }
}

/** Скидання груп (зміна простору, вихід). */
export function resetHistoryGroups(): void {
  groups.clear();
}

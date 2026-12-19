import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  increment,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { requireUser } from '@/features/auth/authStore';
import { currentSpaceId } from '@/features/spaces/spacesStore';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { db } from '@/lib/firebase';
import { findDuplicate, toNameLower } from '@/lib/inventory';
import { clampQty, planQtyWrite, roundQty, type QtyWrite } from '@/lib/quantity';
import type { Item } from '@/lib/types';
import type { UnitId } from '@/lib/units';
import { track } from '@/lib/writes';

export interface ItemInput {
  name: string;
  categoryId: string;
  locationId: string;
  quantity: number;
  unit: UnitId;
  minimum: number;
  target: number | null;
  expiresAt: Date | null;
  price: number | null;
  barcode: string | null;
  note: string | null;
  photoUrl?: string | null;
}

type OpKind = 'move' | 'undo' | 'restock' | 'merge' | 'import';
export interface ItemOp {
  id: string;
  kind: OpKind;
  log: boolean;
  [key: string]: unknown;
}

export function newOpId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function itemsCol() {
  return collection(db, 'spaces', currentSpaceId(), 'items');
}

export function itemRef(id: string): DocumentReference {
  return doc(db, 'spaces', currentSpaceId(), 'items', id);
}

/** Обов'язкові службові поля кожного запису: правила звіряють updatedBy з автором. */
function stamp() {
  return { updatedBy: requireUser().uid, updatedAt: serverTimestamp() };
}

function qtyField(write: QtyWrite) {
  return write.kind === 'increment' ? increment(write.by) : write.value;
}

function cleanInput(input: ItemInput) {
  return {
    name: input.name.trim().replace(/\s+/g, ' '),
    nameLower: toNameLower(input.name),
    categoryId: input.categoryId,
    locationId: input.locationId,
    quantity: clampQty(input.quantity),
    unit: input.unit,
    minimum: clampQty(input.minimum),
    target: input.target != null && input.target > 0 ? clampQty(input.target) : null,
    expiresAt: input.expiresAt ? Timestamp.fromDate(input.expiresAt) : null,
    price: input.price != null && input.price >= 0 ? roundQty(input.price) : null,
    barcode: input.barcode?.trim() || null,
    note: input.note?.trim() || null,
    ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl } : {}),
  };
}

/** Створює товар. Запис іде в офлайн-чергу, id доступний одразу. */
export function createItem(input: ItemInput, id?: string): string {
  const ref = id ? itemRef(id) : doc(itemsCol());
  const uid = requireUser().uid;
  void track(
    setDoc(ref, {
      ...cleanInput(input),
      createdBy: uid,
      createdAt: serverTimestamp(),
      deletedAt: null,
      ...stamp(),
    }),
    'Не вдалося додати товар',
  );
  return ref.id;
}

export function newItemId(): string {
  return doc(itemsCol()).id;
}

export function updateItem(item: Item, input: ItemInput): void {
  const data = cleanInput(input);
  const { quantity, ...rest } = data;
  const qtyWrite = planQtyWrite(item.quantity, quantity - item.quantity);
  void track(
    updateDoc(itemRef(item.id), {
      ...rest,
      ...(qtyWrite ? { quantity: qtyField(qtyWrite) } : {}),
      ...stamp(),
    }),
    'Не вдалося зберегти товар',
  );
}

/**
 * Атомарна зміна кількості: increment() не губить одночасні зміни від різних людей
 * і працює офлайн (на відміну від транзакцій). Повертає фактичну зміну.
 */
export function changeQty(item: Item, delta: number, op?: ItemOp): number {
  const write = planQtyWrite(item.quantity, delta);
  if (!write) return 0;
  void track(
    updateDoc(itemRef(item.id), {
      quantity: qtyField(write),
      ...(op ? { op } : {}),
      ...stamp(),
    }),
    'Не вдалося змінити кількість',
  );
  return write.kind === 'increment' ? write.by : roundQty(write.value - item.quantity);
}

/** Точна кількість: записуємо як різницю, щоб не затерти чужі одночасні зміни. */
export function setQty(item: Item, value: number): void {
  changeQty(item, clampQty(value) - item.quantity);
}

export function softDelete(item: Item): void {
  void track(
    updateDoc(itemRef(item.id), { deletedAt: serverTimestamp(), ...stamp() }),
    'Не вдалося видалити товар',
  );
}

export function restoreItem(item: Item): void {
  void track(updateDoc(itemRef(item.id), { deletedAt: null, ...stamp() }), 'Не вдалося відновити товар');
}

export function purgeItem(item: Item): void {
  void track(deleteDoc(itemRef(item.id)), 'Не вдалося видалити назавжди');
}

export function setPhoto(item: Item, photoUrl: string | null): void {
  void track(
    updateDoc(itemRef(item.id), { photoUrl: photoUrl ?? deleteField(), ...stamp() }),
    'Не вдалося зберегти фото',
  );
}

function copyFields(item: Item, locationId: string, quantity: number) {
  const uid = requireUser().uid;
  return {
    name: item.name,
    nameLower: item.nameLower || toNameLower(item.name),
    categoryId: item.categoryId,
    locationId,
    quantity: clampQty(quantity),
    unit: item.unit,
    // Мінімум і бажаний запас у кожної локації свої
    minimum: 0,
    target: null,
    expiresAt: item.expiresAt ? Timestamp.fromDate(item.expiresAt) : null,
    price: item.price ?? null,
    barcode: item.barcode ?? null,
    note: item.note ?? null,
    photoUrl: item.photoUrl ?? null,
    createdBy: uid,
    createdAt: serverTimestamp(),
    deletedAt: null,
    ...stamp(),
  };
}

export interface MoveResult {
  targetItemId: string;
  merged: boolean;
}

/**
 * Переміщення між локаціями — повністю або частково («перенести 3 з 10»).
 * Якщо в цільовій локації вже є такий товар, кількості сумуються.
 * Обидві зміни йдуть одним атомарним batch (працює й офлайн).
 * В історію пише лише одна з половин (op.log), щоб вийшов один запис «move».
 */
export function moveItem(item: Item, toLocationId: string, amountRaw: number): MoveResult | null {
  if (toLocationId === item.locationId) return null;
  const amount = Math.min(clampQty(amountRaw), item.quantity);
  const full = amount >= item.quantity;
  const items = useSpaceData.getState().items;
  const dup = findDuplicate(items, { nameLower: item.nameLower, unit: item.unit, locationId: toLocationId }, item.id);
  const opBase = { id: newOpId(), kind: 'move' as const, from: item.locationId, to: toLocationId, amount, full };
  const batch = writeBatch(db);

  if (full && !dup) {
    batch.update(itemRef(item.id), {
      locationId: toLocationId,
      op: { ...opBase, log: true, sourceItemId: item.id, targetItemId: item.id },
      ...stamp(),
    });
    void track(batch.commit(), 'Не вдалося перемістити товар');
    return { targetItemId: item.id, merged: false };
  }

  if (dup) {
    batch.update(itemRef(dup.id), {
      quantity: increment(amount),
      op: { ...opBase, log: full, sourceItemId: item.id, targetItemId: dup.id },
      ...stamp(),
    });
    if (full) {
      batch.delete(itemRef(item.id));
    } else {
      const write = planQtyWrite(item.quantity, -amount);
      batch.update(itemRef(item.id), {
        ...(write ? { quantity: qtyField(write) } : {}),
        op: { ...opBase, log: true, sourceItemId: item.id, targetItemId: dup.id },
        ...stamp(),
      });
    }
    void track(batch.commit(), 'Не вдалося перемістити товар');
    return { targetItemId: dup.id, merged: true };
  }

  // Часткове переміщення в локацію, де такого товару ще немає
  const newRef = doc(itemsCol());
  const write = planQtyWrite(item.quantity, -amount);
  batch.update(itemRef(item.id), {
    ...(write ? { quantity: qtyField(write) } : {}),
    op: { ...opBase, log: true, sourceItemId: item.id, targetItemId: newRef.id },
    ...stamp(),
  });
  batch.set(newRef, {
    ...copyFields(item, toLocationId, amount),
    op: { ...opBase, log: false, sourceItemId: item.id, targetItemId: newRef.id },
  });
  void track(batch.commit(), 'Не вдалося перемістити товар');
  return { targetItemId: newRef.id, merged: false };
}

/**
 * «Купив»: додає кількість у вибрану локацію. Якщо там немає такого товару —
 * створює його копію. Повертає id товару, до якого додано.
 */
export function restock(
  probe: { item?: Item | null; name: string; unit: UnitId; categoryId?: string },
  qty: number,
  locationId: string,
): string | null {
  const amount = clampQty(qty);
  if (amount <= 0) return null;
  const items = useSpaceData.getState().items;
  const nameLower = toNameLower(probe.name);
  const target =
    probe.item && probe.item.locationId === locationId && !probe.item.deletedAt
      ? probe.item
      : findDuplicate(items, { nameLower, unit: probe.unit, locationId });
  const op = { id: newOpId(), kind: 'restock' as const, log: true };
  if (target) {
    changeQty(target, amount, op);
    return target.id;
  }
  const ref = doc(itemsCol());
  const base = probe.item
    ? copyFields(probe.item, locationId, amount)
    : {
        ...cleanInput({
          name: probe.name,
          categoryId: probe.categoryId ?? useSpaceData.getState().categories.at(-1)?.id ?? 'other',
          locationId,
          quantity: amount,
          unit: probe.unit,
          minimum: 0,
          target: null,
          expiresAt: null,
          price: null,
          barcode: null,
          note: null,
        }),
        createdBy: requireUser().uid,
        createdAt: serverTimestamp(),
        deletedAt: null,
        ...stamp(),
      };
  if (probe.item) {
    // Нова копія в іншій локації успадковує мінімум, щоб товар і далі потрапляв у покупки
    Object.assign(base, { minimum: probe.item.minimum, target: probe.item.target ?? null });
  }
  void track(setDoc(ref, base), 'Не вдалося додати покупку в запаси');
  return ref.id;
}

// ---------------- Масові дії ----------------

function chunked<T>(list: readonly T[], size = 400): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

function bulkUpdate(items: readonly Item[], patch: Record<string, unknown>, failText: string): void {
  for (const part of chunked(items)) {
    const batch = writeBatch(db);
    part.forEach((item) => batch.update(itemRef(item.id), { ...patch, ...stamp() }));
    void track(batch.commit(), failText);
  }
}

export function bulkSetCategory(items: readonly Item[], categoryId: string): void {
  bulkUpdate(items.filter((i) => i.categoryId !== categoryId), { categoryId }, 'Не вдалося змінити категорію');
}

export function bulkSoftDelete(items: readonly Item[]): void {
  bulkUpdate(items, { deletedAt: serverTimestamp() }, 'Не вдалося видалити товари');
}

export function bulkRestore(items: readonly Item[]): void {
  bulkUpdate(items, { deletedAt: null }, 'Не вдалося відновити товари');
}

/** Переміщує кожен товар повністю; дублікати в цільовій локації сумуються. */
export function bulkMove(items: readonly Item[], toLocationId: string): number {
  let moved = 0;
  for (const item of items) {
    const fresh = useSpaceData.getState().items.find((i) => i.id === item.id) ?? item;
    if (moveItem(fresh, toLocationId, fresh.quantity)) moved++;
  }
  return moved;
}

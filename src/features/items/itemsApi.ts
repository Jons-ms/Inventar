import {
  collection,
  doc,
  increment,
  serverTimestamp,
  Timestamp,
  writeBatch,
  type DocumentReference,
  type WriteBatch,
} from 'firebase/firestore';
import { requireUser } from '@/features/auth/authStore';
import { recordHistory, snapOf } from '@/features/history/historyWriter';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { currentSpaceId } from '@/features/spaces/spacesStore';
import { joinBarcodes, mergeBarcodes, parseBarcodes } from '@/lib/barcodes';
import { db } from '@/lib/firebase';
import type { ItemOp, ItemSnapshot } from '@/lib/historyPlan';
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

export type { ItemOp };

export function newOpId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function itemsCol() {
  return collection(db, 'spaces', currentSpaceId(), 'items');
}

export function itemRef(id: string): DocumentReference {
  return doc(db, 'spaces', currentSpaceId(), 'items', id);
}

/** Службові поля кожного запису: правила звіряють updatedBy з автором. */
function stamp() {
  return { updatedBy: requireUser().uid, updatedAt: serverTimestamp() };
}

function qtyField(write: QtyWrite) {
  return write.kind === 'increment' ? increment(write.by) : write.value;
}

function qtyAfter(current: number, write: QtyWrite | null): number {
  if (!write) return current;
  return write.kind === 'increment' ? clampQty(current + write.by) : write.value;
}

function findItem(id: string): Item | undefined {
  return useSpaceData.getState().items.find((i) => i.id === id);
}

function commit(batch: WriteBatch, failText: string): void {
  void track(batch.commit(), failText);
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
    barcode: joinBarcodes(parseBarcodes(input.barcode)),
    note: input.note?.trim() || null,
    ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl } : {}),
  };
}

/** Знімок для історії з даних, що записуються (дати — як Date). */
function snapFromData(data: ReturnType<typeof cleanInput>, uid: string): ItemSnapshot {
  return {
    name: data.name,
    quantity: data.quantity,
    unit: data.unit,
    minimum: data.minimum,
    target: data.target,
    categoryId: data.categoryId,
    locationId: data.locationId,
    expiresAt: data.expiresAt ? data.expiresAt.toDate() : null,
    price: data.price,
    barcode: data.barcode,
    photoUrl: data.photoUrl ?? null,
    note: data.note,
    updatedBy: uid,
    deletedAt: null,
  };
}

export function newItemId(): string {
  return doc(itemsCol()).id;
}

/** Створює товар (і запис історії). Запис іде в офлайн-чергу, id доступний одразу. */
export function createItem(input: ItemInput, id?: string): string {
  const ref = id ? itemRef(id) : doc(itemsCol());
  const uid = requireUser().uid;
  const data = cleanInput(input);
  const batch = writeBatch(db);
  batch.set(ref, { ...data, createdBy: uid, createdAt: serverTimestamp(), deletedAt: null, ...stamp() });
  recordHistory(batch, ref.id, null, snapFromData(data, uid));
  commit(batch, 'Не вдалося додати товар');
  return ref.id;
}

export function updateItem(item: Item, input: ItemInput, op?: ItemOp): void {
  const data = cleanInput(input);
  const { quantity, ...rest } = data;
  const write = planQtyWrite(item.quantity, quantity - item.quantity);
  const batch = writeBatch(db);
  batch.update(itemRef(item.id), {
    ...rest,
    ...(write ? { quantity: qtyField(write) } : {}),
    ...stamp(),
  });
  const after = snapFromData({ ...data, quantity: qtyAfter(item.quantity, write) }, requireUser().uid);
  if (input.photoUrl === undefined) after.photoUrl = item.photoUrl ?? null;
  recordHistory(batch, item.id, snapOf(item), after, op ?? null);
  commit(batch, 'Не вдалося зберегти товар');
}

/**
 * Атомарна зміна кількості: increment() не губить одночасні зміни від різних людей
 * і працює офлайн (на відміну від транзакцій). Повертає фактичну зміну.
 */
export function changeQty(item: Item, delta: number, op?: ItemOp): number {
  const write = planQtyWrite(item.quantity, delta);
  if (!write) return 0;
  const batch = writeBatch(db);
  batch.update(itemRef(item.id), { quantity: qtyField(write), ...stamp() });
  recordHistory(batch, item.id, snapOf(item), snapOf(item, { quantity: qtyAfter(item.quantity, write) }), op ?? null);
  commit(batch, 'Не вдалося змінити кількість');
  return roundQty(qtyAfter(item.quantity, write) - item.quantity);
}

/** Точна кількість: записуємо як різницю, щоб не затерти чужі одночасні зміни. */
export function setQty(item: Item, value: number): void {
  changeQty(item, clampQty(value) - item.quantity);
}

function softDeleteInto(batch: WriteBatch, item: Item): void {
  batch.update(itemRef(item.id), { deletedAt: serverTimestamp(), ...stamp() });
  recordHistory(batch, item.id, snapOf(item), snapOf(item, { deletedAt: new Date() }));
}

function restoreInto(batch: WriteBatch, item: Item): void {
  batch.update(itemRef(item.id), { deletedAt: null, ...stamp() });
  recordHistory(batch, item.id, snapOf(item, { deletedAt: item.deletedAt ?? new Date() }), snapOf(item, { deletedAt: null }));
}

export function softDelete(item: Item): void {
  const batch = writeBatch(db);
  softDeleteInto(batch, item);
  commit(batch, 'Не вдалося видалити товар');
}

export function restoreItem(item: Item): void {
  const fresh = findItem(item.id) ?? item;
  const batch = writeBatch(db);
  restoreInto(batch, fresh);
  commit(batch, 'Не вдалося відновити товар');
}

/** Прив'язати ще один штрихкод до наявного товару (інший бренд того самого товару). */
export function addBarcode(item: Item, code: string): void {
  const barcode = mergeBarcodes(item.barcode, code);
  if (barcode === (item.barcode ?? null)) return;
  const batch = writeBatch(db);
  batch.update(itemRef(item.id), { barcode, ...stamp() });
  recordHistory(batch, item.id, snapOf(item), snapOf(item, { barcode }));
  commit(batch, 'Не вдалося додати штрихкод');
}

/** Чи можна злити товар у інший: та сама одиниця, обидва не в кошику. */
export function canMerge(source: Item, target: Item): boolean {
  return source.id !== target.id && !source.deletedAt && !target.deletedAt && source.unit === target.unit;
}

/**
 * Об'єднати два товари в один: кількість і штрихкоди переходять у цільовий товар,
 * а вихідний іде в кошик (його можна відновити 30 днів). Один атомарний batch.
 */
export function mergeItems(source: Item, target: Item): boolean {
  if (!canMerge(source, target)) return false;
  const barcode = mergeBarcodes(target.barcode, source.barcode);
  const note = target.note ?? source.note ?? null;
  const write = planQtyWrite(target.quantity, source.quantity);
  const op: ItemOp = {
    id: newOpId(),
    kind: 'merge',
    log: true,
    amount: source.quantity,
    sourceItemId: source.id,
    targetItemId: target.id,
  };
  const batch = writeBatch(db);
  batch.update(itemRef(target.id), {
    ...(write ? { quantity: qtyField(write) } : {}),
    barcode,
    note,
    ...(target.photoUrl ? {} : source.photoUrl ? { photoUrl: source.photoUrl } : {}),
    ...stamp(),
  });
  recordHistory(
    batch,
    target.id,
    snapOf(target),
    snapOf(target, {
      quantity: qtyAfter(target.quantity, write),
      barcode,
      note,
      photoUrl: target.photoUrl ?? source.photoUrl ?? null,
    }),
    op,
  );
  softDeleteInto(batch, source);
  commit(batch, 'Не вдалося об’єднати товари');
  return true;
}

/** Скасувати об'єднання: повернути цільовому товару кількість і коди, відновити вихідний. */
export function unmergeItems(source: Item, targetBefore: Item): void {
  const target = findItem(targetBefore.id);
  const src = findItem(source.id) ?? source;
  if (!target) return;
  const write = planQtyWrite(target.quantity, -source.quantity);
  const barcode = targetBefore.barcode ?? null;
  const note = targetBefore.note ?? null;
  const batch = writeBatch(db);
  batch.update(itemRef(target.id), {
    ...(write ? { quantity: qtyField(write) } : {}),
    barcode,
    note,
    photoUrl: targetBefore.photoUrl ?? null,
    ...stamp(),
  });
  recordHistory(
    batch,
    target.id,
    snapOf(target),
    snapOf(target, { quantity: qtyAfter(target.quantity, write), barcode, note, photoUrl: targetBefore.photoUrl ?? null }),
    { id: newOpId(), kind: 'undo', log: true },
  );
  if (src.deletedAt) restoreInto(batch, src);
  commit(batch, 'Не вдалося скасувати об’єднання');
}

/** Остаточне видалення з кошика (історія вже містить запис про видалення). */
export function purgeItem(item: Item): void {
  const batch = writeBatch(db);
  batch.delete(itemRef(item.id));
  commit(batch, 'Не вдалося видалити назавжди');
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
 * Обидві зміни й запис історії — один атомарний batch (працює й офлайн).
 */
export function moveItem(item: Item, toLocationId: string, amountRaw: number, batchIn?: WriteBatch): MoveResult | null {
  if (toLocationId === item.locationId) return null;
  const amount = Math.min(clampQty(amountRaw), item.quantity);
  const full = amount >= item.quantity;
  const items = useSpaceData.getState().items;
  const dup = findDuplicate(items, { nameLower: item.nameLower, unit: item.unit, locationId: toLocationId }, item.id);
  const batch = batchIn ?? writeBatch(db);
  const op = (targetItemId: string): ItemOp => ({
    id: newOpId(),
    kind: 'move',
    log: true,
    from: item.locationId,
    to: toLocationId,
    amount,
    full,
    sourceItemId: item.id,
    targetItemId,
  });
  let result: MoveResult;

  if (full && !dup) {
    batch.update(itemRef(item.id), { locationId: toLocationId, ...stamp() });
    recordHistory(batch, item.id, snapOf(item), snapOf(item, { locationId: toLocationId }), op(item.id));
    result = { targetItemId: item.id, merged: false };
  } else if (dup) {
    batch.update(itemRef(dup.id), { quantity: increment(amount), ...stamp() });
    if (full) {
      batch.delete(itemRef(item.id));
      // Джерело зникає — запис прив'язуємо до цільового товару
      recordHistory(batch, dup.id, snapOf(item), snapOf(item, { locationId: toLocationId }), op(dup.id));
    } else {
      const write = planQtyWrite(item.quantity, -amount);
      batch.update(itemRef(item.id), { ...(write ? { quantity: qtyField(write) } : {}), ...stamp() });
      recordHistory(batch, item.id, snapOf(item), snapOf(item, { quantity: qtyAfter(item.quantity, write) }), op(dup.id));
    }
    result = { targetItemId: dup.id, merged: true };
  } else {
    // Часткове переміщення в локацію, де такого товару ще немає
    const newRef = doc(itemsCol());
    const write = planQtyWrite(item.quantity, -amount);
    batch.update(itemRef(item.id), { ...(write ? { quantity: qtyField(write) } : {}), ...stamp() });
    batch.set(newRef, copyFields(item, toLocationId, amount));
    recordHistory(batch, item.id, snapOf(item), snapOf(item, { quantity: qtyAfter(item.quantity, write) }), op(newRef.id));
    result = { targetItemId: newRef.id, merged: false };
  }
  if (!batchIn) commit(batch, 'Не вдалося перемістити товар');
  return result;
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
  if (target) {
    changeQty(target, amount, { id: newOpId(), kind: 'restock', log: true });
    return target.id;
  }
  const uid = requireUser().uid;
  const data = cleanInput({
    name: probe.item?.name ?? probe.name,
    categoryId: probe.item?.categoryId ?? probe.categoryId ?? useSpaceData.getState().categories.at(-1)?.id ?? 'other',
    locationId,
    quantity: amount,
    unit: probe.unit,
    // Нова копія в іншій локації успадковує мінімум, щоб товар і далі потрапляв у покупки
    minimum: probe.item?.minimum ?? 0,
    target: probe.item?.target ?? null,
    expiresAt: null,
    price: probe.item?.price ?? null,
    barcode: probe.item?.barcode ?? null,
    note: probe.item?.note ?? null,
  });
  const ref = doc(itemsCol());
  const batch = writeBatch(db);
  batch.set(ref, { ...data, createdBy: uid, createdAt: serverTimestamp(), deletedAt: null, ...stamp() });
  recordHistory(batch, ref.id, null, snapFromData(data, uid));
  commit(batch, 'Не вдалося додати покупку в запаси');
  return ref.id;
}

// ---------------- Масові дії ----------------

/** Правила перевіряють кожен запис історії окремо — тримаємо batch невеликим. */
const BULK_CHUNK = 8;

function chunked<T>(list: readonly T[], size = BULK_CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export function bulkSetCategory(items: readonly Item[], categoryId: string): void {
  for (const part of chunked(items.filter((i) => i.categoryId !== categoryId))) {
    const batch = writeBatch(db);
    for (const item of part) {
      batch.update(itemRef(item.id), { categoryId, ...stamp() });
      recordHistory(batch, item.id, snapOf(item), snapOf(item, { categoryId }));
    }
    commit(batch, 'Не вдалося змінити категорію');
  }
}

export function bulkSoftDelete(items: readonly Item[]): void {
  for (const part of chunked(items)) {
    const batch = writeBatch(db);
    part.forEach((item) => softDeleteInto(batch, item));
    commit(batch, 'Не вдалося видалити товари');
  }
}

export function bulkRestore(items: readonly Item[]): void {
  for (const part of chunked(items)) {
    const batch = writeBatch(db);
    part.forEach((item) => restoreInto(batch, findItem(item.id) ?? item));
    commit(batch, 'Не вдалося відновити товари');
  }
}

/** Переміщує кожен товар повністю; дублікати в цільовій локації сумуються. */
export function bulkMove(items: readonly Item[], toLocationId: string): number {
  let moved = 0;
  for (const item of items) {
    const fresh = findItem(item.id) ?? item;
    if (moveItem(fresh, toLocationId, fresh.quantity)) moved++;
  }
  return moved;
}

/** Кошик на 30 днів: прострочене видаляє будь-який редактор при відкритті застосунку. */
export const TRASH_RETENTION_DAYS = 30;

export function purgeExpiredTrash(items: readonly Item[]): number {
  const cutoff = Date.now() - TRASH_RETENTION_DAYS * 86_400_000;
  const expired = items.filter((i) => i.deletedAt && i.deletedAt.getTime() < cutoff);
  for (const part of chunked(expired, 400)) {
    const batch = writeBatch(db);
    part.forEach((i) => batch.delete(itemRef(i.id)));
    void track(batch.commit(), 'Не вдалося очистити кошик');
  }
  return expired.length;
}

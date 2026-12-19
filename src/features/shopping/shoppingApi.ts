import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { requireUser } from '@/features/auth/authStore';
import { currentSpaceId } from '@/features/spaces/spacesStore';
import { db } from '@/lib/firebase';
import { clampQty } from '@/lib/quantity';
import type { ShoppingEntry } from '@/lib/types';
import type { UnitId } from '@/lib/units';
import { track } from '@/lib/writes';

function col() {
  return collection(db, 'spaces', currentSpaceId(), 'shopping');
}

export function addShoppingEntry(input: { name: string; qty: number; unit: UnitId; itemId?: string | null }): void {
  void track(
    addDoc(col(), {
      name: input.name.trim(),
      qty: clampQty(input.qty),
      unit: input.unit,
      itemId: input.itemId ?? null,
      checked: false,
      addedBy: requireUser().uid,
      addedAt: serverTimestamp(),
    }),
    'Не вдалося додати пункт',
  );
}

export function setChecked(entry: ShoppingEntry, checked: boolean): void {
  void track(updateDoc(doc(col(), entry.id), { checked }), 'Не вдалося оновити пункт');
}

export function updateShoppingQty(entry: ShoppingEntry, qty: number): void {
  void track(updateDoc(doc(col(), entry.id), { qty: clampQty(qty) }), 'Не вдалося оновити пункт');
}

export function removeShoppingEntry(entry: ShoppingEntry): void {
  void track(deleteDoc(doc(col(), entry.id)), 'Не вдалося видалити пункт');
}

export function clearChecked(entries: readonly ShoppingEntry[]): void {
  const batch = writeBatch(db);
  entries.filter((e) => e.checked).forEach((e) => batch.delete(doc(col(), e.id)));
  void track(batch.commit(), 'Не вдалося очистити список');
}

import { collection, deleteDoc, doc, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { currentSpaceId } from '@/features/spaces/spacesStore';
import { db } from '@/lib/firebase';
import type { Category } from '@/lib/types';
import { track } from '@/lib/writes';

export interface CategoryInput {
  name: string;
  emoji: string;
  color: string;
}

function col() {
  return collection(db, 'spaces', currentSpaceId(), 'categories');
}

/** Створює категорію й одразу повертає її id (запис працює й офлайн). */
export function createCategory(input: CategoryInput, order: number): string {
  const ref = doc(col());
  void track(setDoc(ref, { ...input, name: input.name.trim(), order }), 'Не вдалося створити категорію');
  return ref.id;
}

export function updateCategory(cat: Category, input: CategoryInput): void {
  void track(updateDoc(doc(col(), cat.id), { ...input, name: input.name.trim() }), 'Не вдалося зберегти категорію');
}

export function deleteCategory(cat: Category): void {
  void track(deleteDoc(doc(col(), cat.id)), 'Не вдалося видалити категорію');
}

export function reorderCategories(list: readonly Category[]): void {
  const batch = writeBatch(db);
  list.forEach((cat, index) => {
    if (cat.order !== index) batch.update(doc(col(), cat.id), { order: index });
  });
  void track(batch.commit(), 'Не вдалося змінити порядок');
}

import { collection, deleteDoc, doc, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { currentSpaceId } from '@/features/spaces/spacesStore';
import { db } from '@/lib/firebase';
import type { Location } from '@/lib/types';
import { track } from '@/lib/writes';

export interface LocationInput {
  name: string;
  icon: string;
  color: string;
  parentId: string | null;
}

function col() {
  return collection(db, 'spaces', currentSpaceId(), 'locations');
}

export function createLocation(input: LocationInput, order: number): string {
  const ref = doc(col());
  void track(
    setDoc(ref, { ...input, name: input.name.trim(), order }),
    'Не вдалося створити локацію',
  );
  return ref.id;
}

export function updateLocation(loc: Location, input: LocationInput): void {
  void track(updateDoc(doc(col(), loc.id), { ...input, name: input.name.trim() }), 'Не вдалося зберегти локацію');
}

export function deleteLocation(loc: Location): void {
  void track(deleteDoc(doc(col(), loc.id)), 'Не вдалося видалити локацію');
}

/** Зберігає новий порядок (поле order) одним batch. */
export function reorderLocations(list: readonly Location[]): void {
  const batch = writeBatch(db);
  list.forEach((loc, index) => {
    if (loc.order !== index) batch.update(doc(col(), loc.id), { order: index });
  });
  void track(batch.commit(), 'Не вдалося змінити порядок');
}

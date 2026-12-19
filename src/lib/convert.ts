import type {
  DocumentData,
  QueryDocumentSnapshot,
  SnapshotOptions,
  Timestamp,
} from 'firebase/firestore';

const OPTIONS: SnapshotOptions = { serverTimestamps: 'estimate' };

export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof (value as Timestamp).toDate === 'function') return (value as Timestamp).toDate();
  return null;
}

/** Дані документа з оцінкою serverTimestamp() для ще не підтверджених записів. */
export function snapData(snap: QueryDocumentSnapshot<DocumentData>): DocumentData {
  return snap.data(OPTIONS);
}

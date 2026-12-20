import { toast } from 'sonner';
import { create } from 'zustand';
import { errorMessage } from './errors';

interface WritesState {
  pending: number;
}

/**
 * Лічильник незавершених записів. Офлайн записи Firestore застосовуються до
 * локального кешу одразу, а проміс завершується лише після підтвердження сервером —
 * тож це і є розмір черги змін для індикатора «немає мережі».
 */
export const useWrites = create<WritesState>(() => ({ pending: 0 }));

/** Запускає запис без очікування в UI; помилку показує тостом. */
export function track<T>(promise: Promise<T>, failText = 'Не вдалося зберегти зміни'): Promise<T | undefined> {
  useWrites.setState((s) => ({ pending: s.pending + 1 }));
  return promise
    .catch((err: unknown) => {
      console.error(err);
      toast.error(failText, { description: errorMessage(err) });
      return undefined;
    })
    .finally(() => useWrites.setState((s) => ({ pending: Math.max(0, s.pending - 1) })));
}

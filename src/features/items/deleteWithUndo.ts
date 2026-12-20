import { toast } from 'sonner';
import type { Item } from '@/lib/types';
import { restoreItem, softDelete } from './itemsApi';

/** Видалення в кошик з undo-тостом на 5 секунд. */
export function deleteWithUndo(item: Item): void {
  softDelete(item);
  toast(`«${item.name}» — у кошику`, {
    description: 'Можна відновити протягом 30 днів.',
    duration: 5000,
    action: { label: 'Скасувати', onClick: () => restoreItem(item) },
  });
}

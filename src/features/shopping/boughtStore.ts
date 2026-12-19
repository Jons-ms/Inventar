import { create } from 'zustand';
import type { UnitId } from '@/lib/units';

export interface BoughtTarget {
  name: string;
  qty: number;
  unit: UnitId;
  itemId: string | null;
  /** id ручного пункту списку, якщо купили саме його */
  entryId: string | null;
}

export const useBought = create<{ target: BoughtTarget | null }>(() => ({ target: null }));
export const openBought = (target: BoughtTarget) => useBought.setState({ target });

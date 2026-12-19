import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { SortKey, StatusFilter } from '@/lib/inventory';

interface InventoryUi {
  locationId: string | null;
  categoryIds: string[];
  status: StatusFilter | null;
  query: string;
  sort: SortKey;
}

export const useInventoryUi = create<InventoryUi>()(
  persist(
    (): InventoryUi => ({ locationId: null, categoryIds: [], status: null, query: '', sort: 'name' }),
    { name: 'inventar.inventory-ui', storage: createJSONStorage(() => sessionStorage) },
  ),
);

export const inventoryUi = {
  setLocation: (locationId: string | null) => useInventoryUi.setState({ locationId }),
  toggleCategory: (id: string) =>
    useInventoryUi.setState((s) => ({
      categoryIds: s.categoryIds.includes(id) ? s.categoryIds.filter((c) => c !== id) : [...s.categoryIds, id],
    })),
  setStatus: (status: StatusFilter | null) =>
    useInventoryUi.setState((s) => ({ status: s.status === status ? null : status })),
  setQuery: (query: string) => useInventoryUi.setState({ query }),
  setSort: (sort: SortKey) => useInventoryUi.setState({ sort }),
  reset: () => useInventoryUi.setState({ categoryIds: [], status: null, query: '' }),
};

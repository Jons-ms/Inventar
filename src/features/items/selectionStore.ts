import { create } from 'zustand';

/** Режим масового вибору товарів у списку. */
export const useSelection = create<{ active: boolean; ids: string[] }>(() => ({ active: false, ids: [] }));

export const selection = {
  start: (id?: string) => useSelection.setState({ active: true, ids: id ? [id] : [] }),
  stop: () => useSelection.setState({ active: false, ids: [] }),
  toggle: (id: string) =>
    useSelection.setState((s) => ({ ids: s.ids.includes(id) ? s.ids.filter((x) => x !== id) : [...s.ids, id] })),
  setAll: (ids: string[]) => useSelection.setState({ ids }),
};

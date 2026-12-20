import { create } from 'zustand';

/** null — закрито, 'new' — нова локація, інакше — id для редагування. */
export const useLocationSheet = create<{ target: string | null; onCreated?: (id: string) => void }>(() => ({
  target: null,
}));

export function openLocationSheet(target: string, onCreated?: (id: string) => void) {
  useLocationSheet.setState({ target, onCreated });
}

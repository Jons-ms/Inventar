import { create } from 'zustand';

export const useCategorySheet = create<{ target: string | null }>(() => ({ target: null }));

export function openCategorySheet(target: string) {
  useCategorySheet.setState({ target });
}

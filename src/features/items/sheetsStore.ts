import { create } from 'zustand';

export interface AddPreset {
  name?: string;
  barcode?: string;
  locationId?: string | null;
}

interface SheetsState {
  add: AddPreset | null;
  editId: string | null;
  qtyId: string | null;
  moveId: string | null;
  mergeId: string | null;
  detailsId: string | null;
  fabMenu: boolean;
  scanner: boolean;
}

/** Глобальний стан шторок: будь-яка частина UI може відкрити потрібну шторку. */
export const useSheets = create<SheetsState>(() => ({
  add: null,
  editId: null,
  qtyId: null,
  moveId: null,
  mergeId: null,
  detailsId: null,
  fabMenu: false,
  scanner: false,
}));

export const sheets = {
  openAdd: (preset: AddPreset = {}) => useSheets.setState({ add: preset, fabMenu: false }),
  closeAdd: () => useSheets.setState({ add: null }),
  openEdit: (id: string) => useSheets.setState({ editId: id }),
  closeEdit: () => useSheets.setState({ editId: null }),
  openQty: (id: string) => useSheets.setState({ qtyId: id }),
  closeQty: () => useSheets.setState({ qtyId: null }),
  openMove: (id: string) => useSheets.setState({ moveId: id }),
  closeMove: () => useSheets.setState({ moveId: null }),
  openMerge: (id: string) => useSheets.setState({ mergeId: id }),
  closeMerge: () => useSheets.setState({ mergeId: null }),
  openDetails: (id: string) => useSheets.setState({ detailsId: id }),
  closeDetails: () => useSheets.setState({ detailsId: null }),
  setFabMenu: (open: boolean) => useSheets.setState({ fabMenu: open }),
  openScanner: () => useSheets.setState({ scanner: true, fabMenu: false }),
  closeScanner: () => useSheets.setState({ scanner: false }),
};

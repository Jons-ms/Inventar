import type { UnitId } from './units';

export type Role = 'owner' | 'editor' | 'viewer';

export interface Space {
  id: string;
  name: string;
  ownerId: string;
  createdAt: Date | null;
}

export interface Member {
  uid: string;
  role: Role;
  name: string;
  email?: string | null;
  photoUrl?: string | null;
  joinedAt: Date | null;
}

export interface Invite {
  code: string;
  role: Exclude<Role, 'owner'>;
  createdBy: string;
  createdAt: Date | null;
  expiresAt: Date | null;
}

export interface Location {
  id: string;
  name: string;
  icon: string;
  color: string;
  parentId?: string | null;
  order: number;
}

export interface Category {
  id: string;
  name: string;
  emoji: string;
  color: string;
  order: number;
}

export interface Item {
  id: string;
  name: string;
  nameLower: string;
  categoryId: string;
  locationId: string;
  quantity: number;
  unit: UnitId;
  minimum: number;
  target?: number | null;
  expiresAt?: Date | null;
  price?: number | null;
  barcode?: string | null;
  photoUrl?: string | null;
  note?: string | null;
  createdBy: string;
  createdAt: Date | null;
  updatedBy: string;
  updatedAt: Date | null;
  deletedAt?: Date | null;
}

export type HistoryType = 'create' | 'update' | 'qty' | 'move' | 'delete' | 'restore';

export interface HistoryEntry {
  id: string;
  itemId: string;
  itemName: string;
  type: HistoryType;
  before: unknown;
  after: unknown;
  delta?: number | null;
  unit?: string | null;
  locationName: string;
  uid: string;
  userName: string;
  at: Date | null;
  startedAt?: Date | null;
  count?: number;
  /** Звідки зміна: undo, restock (покупка), move */
  source?: string | null;
  full?: boolean;
}

export interface ShoppingEntry {
  id: string;
  itemId?: string | null;
  name: string;
  qty: number;
  unit: UnitId;
  checked: boolean;
  addedBy: string;
  addedAt: Date | null;
}

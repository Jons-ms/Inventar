import {
  collection,
  onSnapshot,
  type DocumentData,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { create } from 'zustand';
import { snapData, toDate } from '@/lib/convert';
import { errorMessage } from '@/lib/errors';
import { announceOutOfStock } from '@/features/settings/notify';
import { auth, db } from '@/lib/firebase';
import type {
  Category,
  Invite,
  Item,
  Location,
  Member,
  Role,
  ShoppingEntry,
} from '@/lib/types';
import { DEFAULT_UNIT, isUnitId } from '@/lib/units';

type Collections = 'items' | 'locations' | 'categories' | 'members' | 'shopping' | 'invites';

interface SpaceDataState {
  spaceId: string | null;
  items: Item[];
  locations: Location[];
  categories: Category[];
  members: Member[];
  shopping: ShoppingEntry[];
  invites: Invite[];
  loaded: Record<Collections, boolean>;
  /** true, поки дані йдуть лише з локального кешу (немає зв'язку з сервером) */
  fromCache: boolean;
}

const emptyLoaded: Record<Collections, boolean> = {
  items: false,
  locations: false,
  categories: false,
  members: false,
  shopping: false,
  invites: false,
};

export const useSpaceData = create<SpaceDataState>(() => ({
  spaceId: null,
  items: [],
  locations: [],
  categories: [],
  members: [],
  shopping: [],
  invites: [],
  loaded: emptyLoaded,
  fromCache: false,
}));

function num(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}
function optStr(v: unknown): string | null {
  return typeof v === 'string' && v ? v : null;
}

export function toItem(snap: QueryDocumentSnapshot<DocumentData>): Item {
  const d = snapData(snap);
  return {
    id: snap.id,
    name: str(d.name, 'Без назви'),
    nameLower: str(d.nameLower),
    categoryId: str(d.categoryId),
    locationId: str(d.locationId),
    quantity: num(d.quantity),
    unit: isUnitId(d.unit) ? d.unit : DEFAULT_UNIT,
    minimum: num(d.minimum),
    target: typeof d.target === 'number' ? d.target : null,
    expiresAt: toDate(d.expiresAt),
    price: typeof d.price === 'number' ? d.price : null,
    barcode: optStr(d.barcode),
    photoUrl: optStr(d.photoUrl),
    note: optStr(d.note),
    createdBy: str(d.createdBy),
    createdAt: toDate(d.createdAt),
    updatedBy: str(d.updatedBy),
    updatedAt: toDate(d.updatedAt),
    deletedAt: toDate(d.deletedAt),
  };
}

function toLocation(snap: QueryDocumentSnapshot<DocumentData>): Location {
  const d = snapData(snap);
  return {
    id: snap.id,
    name: str(d.name, 'Локація'),
    icon: str(d.icon, 'box'),
    color: str(d.color, '#6b6760'),
    parentId: optStr(d.parentId),
    order: num(d.order),
  };
}

function toCategory(snap: QueryDocumentSnapshot<DocumentData>): Category {
  const d = snapData(snap);
  return {
    id: snap.id,
    name: str(d.name, 'Категорія'),
    emoji: str(d.emoji, '📦'),
    color: str(d.color, '#6b6760'),
    order: num(d.order),
  };
}

function toMember(snap: QueryDocumentSnapshot<DocumentData>): Member {
  const d = snapData(snap);
  return {
    uid: snap.id,
    role: (['owner', 'editor', 'viewer'].includes(d.role) ? d.role : 'viewer') as Role,
    name: str(d.name, 'Учасник'),
    email: optStr(d.email),
    photoUrl: optStr(d.photoUrl),
    joinedAt: toDate(d.joinedAt),
  };
}

function toShopping(snap: QueryDocumentSnapshot<DocumentData>): ShoppingEntry {
  const d = snapData(snap);
  return {
    id: snap.id,
    itemId: optStr(d.itemId),
    name: str(d.name),
    qty: num(d.qty),
    unit: isUnitId(d.unit) ? d.unit : DEFAULT_UNIT,
    checked: d.checked === true,
    addedBy: str(d.addedBy),
    addedAt: toDate(d.addedAt),
  };
}

function toInvite(snap: QueryDocumentSnapshot<DocumentData>): Invite {
  const d = snapData(snap);
  return {
    code: snap.id,
    role: d.role === 'viewer' ? 'viewer' : 'editor',
    createdBy: str(d.createdBy),
    createdAt: toDate(d.createdAt),
    expiresAt: toDate(d.expiresAt),
  };
}

const byOrder = <T extends { order: number; name: string }>(a: T, b: T) =>
  a.order - b.order || a.name.localeCompare(b.name, 'uk');

let unsubs: Unsubscribe[] = [];

/** Сповіщення «товар закінчився», якщо його вичерпав хтось інший. */
function detectOutOfStock(snap: QuerySnapshot<DocumentData>): void {
  const me = auth.currentUser?.uid;
  const state = useSpaceData.getState();
  const prev = new Map(state.items.map((i) => [i.id, i]));
  for (const change of snap.docChanges()) {
    if (change.type !== 'modified' || change.doc.metadata.hasPendingWrites) continue;
    const item = toItem(change.doc);
    const before = prev.get(item.id);
    if (before && !item.deletedAt && before.quantity > 0 && item.quantity <= 0 && item.updatedBy !== me) {
      announceOutOfStock(
        item.name,
        state.locations.find((l) => l.id === item.locationId)?.name ?? '',
        state.members.find((m) => m.uid === item.updatedBy)?.name ?? 'Хтось',
        item.id,
      );
    }
  }
}

/** Realtime-підписки на всі колекції простору. Повертає функцію відписки. */
export function watchSpaceData(spaceId: string, role: Role): () => void {
  stopSpaceData();
  useSpaceData.setState({
    spaceId,
    items: [],
    locations: [],
    categories: [],
    members: [],
    shopping: [],
    invites: [],
    loaded: { ...emptyLoaded, invites: role !== 'owner' },
    fromCache: false,
  });
  let errorShown = false;
  const onError = (err: unknown) => {
    console.error(err);
    if (!errorShown) {
      errorShown = true;
      toast.error('Не вдалося завантажити дані простору', { description: errorMessage(err) });
    }
  };

  function sub<K extends Collections, T>(
    name: K,
    map: (s: QueryDocumentSnapshot<DocumentData>) => T,
    sort?: (a: T, b: T) => number,
    attempt = 0,
  ) {
    unsubs.push(
      onSnapshot(
        collection(db, 'spaces', spaceId, name),
        { includeMetadataChanges: name === 'items' },
        (snap) => {
          if (name === 'items' && useSpaceData.getState().loaded.items) detectOutOfStock(snap);
          const list = snap.docs.map(map);
          if (sort) list.sort(sort);
          useSpaceData.setState((s) => ({
            [name]: list,
            loaded: { ...s.loaded, [name]: true },
            ...(name === 'items' ? { fromCache: snap.metadata.fromCache } : {}),
          }));
        },
        (err) => {
          // Щойно приєдналися: запис учасника міг ще не дійти до сервера — пробуємо ще раз
          if ((err as { code?: string }).code === 'permission-denied' && attempt < 3 && useSpaceData.getState().spaceId === spaceId) {
            window.setTimeout(() => {
              if (useSpaceData.getState().spaceId === spaceId) sub(name, map, sort, attempt + 1);
            }, 1500 * (attempt + 1));
            return;
          }
          onError(err);
        },
      ),
    );
  }

  sub('items', toItem);
  sub('locations', toLocation, byOrder);
  sub('categories', toCategory, byOrder);
  sub('members', toMember, (a, b) => a.name.localeCompare(b.name, 'uk'));
  sub('shopping', toShopping, (a, b) => (a.addedAt?.getTime() ?? 0) - (b.addedAt?.getTime() ?? 0));
  if (role === 'owner') sub('invites', toInvite);
  return stopSpaceData;
}

export function stopSpaceData(): void {
  unsubs.forEach((off) => off());
  unsubs = [];
}

export function useCoreLoaded(): boolean {
  return useSpaceData((s) => s.loaded.items && s.loaded.locations && s.loaded.categories);
}

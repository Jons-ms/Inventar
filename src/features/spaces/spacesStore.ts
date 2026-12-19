import {
  collectionGroup,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { create } from 'zustand';
import { db } from '@/lib/firebase';
import { track } from '@/lib/writes';
import type { Role } from '@/lib/types';

export interface Membership {
  spaceId: string;
  role: Role;
  name: string;
}

interface SpacesState {
  status: 'idle' | 'loading' | 'ready';
  memberships: Membership[];
  spaceNames: Record<string, string>;
  defaultSpaceId: string | null;
  currentSpaceId: string | null;
}

const LS_KEY = 'inventar.spaceId';

export const useSpaces = create<SpacesState>(() => ({
  status: 'idle',
  memberships: [],
  spaceNames: {},
  defaultSpaceId: null,
  currentSpaceId: null,
}));

function pickCurrent(state: SpacesState): string | null {
  const ids = state.memberships.map((m) => m.spaceId);
  const stored = localStorage.getItem(LS_KEY);
  if (state.currentSpaceId && ids.includes(state.currentSpaceId)) return state.currentSpaceId;
  if (stored && ids.includes(stored)) return stored;
  if (state.defaultSpaceId && ids.includes(state.defaultSpaceId)) return state.defaultSpaceId;
  return ids[0] ?? null;
}

let unsubs: Unsubscribe[] = [];
const spaceUnsubs = new Map<string, Unsubscribe>();

/** Підписка на «мої простори» (collectionGroup members) і профіль користувача. */
export function watchSpaces(uid: string): () => void {
  stopWatchingSpaces();
  useSpaces.setState({ status: 'loading' });

  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        const defaultSpaceId = (snap.get('defaultSpaceId') as string | undefined) ?? null;
        useSpaces.setState((s) => {
          const next = { ...s, defaultSpaceId };
          return { defaultSpaceId, currentSpaceId: pickCurrent(next) };
        });
      },
      () => undefined,
    ),
  );

  unsubs.push(
    onSnapshot(
      query(collectionGroup(db, 'members'), where('uid', '==', uid)),
      { includeMetadataChanges: true },
      (snap) => {
        const memberships: Membership[] = snap.docs
          .map((d) => ({
            spaceId: d.ref.parent.parent?.id ?? '',
            role: d.get('role') as Role,
            name: (d.get('name') as string) ?? '',
          }))
          .filter((m) => m.spaceId);
        // Підписки на назви просторів
        const ids = new Set(memberships.map((m) => m.spaceId));
        for (const [id, off] of spaceUnsubs) {
          if (!ids.has(id)) {
            off();
            spaceUnsubs.delete(id);
          }
        }
        for (const id of ids) {
          if (spaceUnsubs.has(id)) continue;
          spaceUnsubs.set(
            id,
            onSnapshot(
              doc(db, 'spaces', id),
              (s) =>
                useSpaces.setState((st) => ({
                  spaceNames: { ...st.spaceNames, [id]: (s.get('name') as string) ?? 'Простір' },
                })),
              () => undefined,
            ),
          );
        }
        // Порожній результат з кешу при першому старті ще не означає «немає просторів».
        const ready = !snap.metadata.fromCache || memberships.length > 0;
        useSpaces.setState((s) => {
          const next = { ...s, memberships };
          return {
            memberships,
            status: ready ? 'ready' : s.status === 'ready' ? 'ready' : 'loading',
            currentSpaceId: pickCurrent(next),
          };
        });
      },
      (err) => {
        console.error(err);
        useSpaces.setState({ status: 'ready' });
      },
    ),
  );
  return stopWatchingSpaces;
}

export function stopWatchingSpaces(): void {
  unsubs.forEach((off) => off());
  unsubs = [];
  spaceUnsubs.forEach((off) => off());
  spaceUnsubs.clear();
  useSpaces.setState({
    status: 'idle',
    memberships: [],
    spaceNames: {},
    defaultSpaceId: null,
    currentSpaceId: null,
  });
}

export function selectSpace(uid: string, spaceId: string): void {
  localStorage.setItem(LS_KEY, spaceId);
  useSpaces.setState({ currentSpaceId: spaceId });
  void track(setDoc(doc(db, 'users', uid), { defaultSpaceId: spaceId }, { merge: true }));
}

/** Після створення/приєднання: одразу перемкнутися, навіть до приходу snapshot. */
export function rememberSpace(spaceId: string): void {
  localStorage.setItem(LS_KEY, spaceId);
  useSpaces.setState({ currentSpaceId: spaceId });
}

export function useCurrentMembership(): Membership | null {
  return useSpaces((s) => s.memberships.find((m) => m.spaceId === s.currentSpaceId) ?? null);
}

export function useRole(): Role | null {
  return useCurrentMembership()?.role ?? null;
}

export function useCanEdit(): boolean {
  const role = useRole();
  return role === 'owner' || role === 'editor';
}

export function currentSpaceId(): string {
  const id = useSpaces.getState().currentSpaceId;
  if (!id) throw new Error('No space selected');
  return id;
}

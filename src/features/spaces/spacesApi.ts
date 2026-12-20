import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { setOwnName } from '@/features/auth/authApi';
import { requireUser } from '@/features/auth/authStore';
import { memberNameFor } from '@/features/history/historyWriter';
import { DEFAULT_CATEGORIES, DEFAULT_LOCATIONS } from '@/lib/defaults';
import { db } from '@/lib/firebase';
import type { Invite, Member, Role } from '@/lib/types';
import { track } from '@/lib/writes';
import { currentSpaceId, rememberSpace, useSpaces } from './spacesStore';

/**
 * Створює простір одним batch: простір, owner, локація «Дім», стандартні категорії.
 * Чекаємо підтвердження сервера: інакше підписки на дані простору стартують раніше,
 * ніж з'явиться запис учасника, і правила їх відхилять.
 */
export async function createSpace(name: string): Promise<string> {
  const user = requireUser();
  const trimmed = name.trim();
  const spaceRef = doc(collection(db, 'spaces'));
  const batch = writeBatch(db);
  batch.set(spaceRef, { name: trimmed, ownerId: user.uid, createdAt: serverTimestamp() });
  batch.set(doc(spaceRef, 'members', user.uid), {
    uid: user.uid,
    role: 'owner',
    name: memberNameFor(user),
    email: user.email,
    photoUrl: user.photoUrl,
    joinedAt: serverTimestamp(),
  });
  DEFAULT_LOCATIONS.forEach((loc, order) =>
    batch.set(doc(collection(spaceRef, 'locations')), { ...loc, order, parentId: null }),
  );
  DEFAULT_CATEGORIES.forEach((cat, order) => batch.set(doc(collection(spaceRef, 'categories')), { ...cat, order }));
  batch.set(doc(db, 'users', user.uid), { defaultSpaceId: spaceRef.id }, { merge: true });
  await batch.commit();
  rememberSpace(spaceRef.id);
  return spaceRef.id;
}

export function normalizeInviteCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Приєднання за кодом: правила пускають лише з дійсним запрошенням і роллю з нього. */
export async function joinSpace(rawCode: string): Promise<{ spaceId: string; spaceName: string; alreadyMember: boolean }> {
  const user = requireUser();
  const code = normalizeInviteCode(rawCode);
  if (!/^[A-Z0-9]{8}$/.test(code)) throw new Error('Код запрошення має складатися з 8 літер і цифр.');
  const invite = await getDocFromServer(doc(db, 'invites', code)).catch((err: unknown) => {
    throw (err as { code?: string }).code === 'unavailable' ? new Error('Потрібне з’єднання з мережею.') : err;
  });
  if (!invite.exists()) throw new Error('Запрошення не знайдено. Можливо, його скасували.');
  const spaceId = String(invite.get('spaceId'));
  const expiresAt = invite.get('expiresAt') as Timestamp | undefined;
  if (!expiresAt || expiresAt.toMillis() < Date.now()) throw new Error('Термін дії запрошення минув. Попросіть нове.');
  const memberRef = doc(db, 'spaces', spaceId, 'members', user.uid);
  // Не учасник — правила не дають прочитати документ, це очікувано
  const alreadyMember = await getDocFromServer(memberRef)
    .then((snap) => snap.exists())
    .catch(() => false);
  if (!alreadyMember) {
    await setDoc(memberRef, {
      uid: user.uid,
      role: invite.get('role') === 'viewer' ? 'viewer' : 'editor',
      name: memberNameFor(user),
      email: user.email,
      photoUrl: user.photoUrl,
      joinedAt: serverTimestamp(),
      inviteCode: code,
    });
  }
  await setDoc(doc(db, 'users', user.uid), { defaultSpaceId: spaceId }, { merge: true });
  const space = await getDoc(doc(db, 'spaces', spaceId));
  rememberSpace(spaceId);
  return { spaceId, spaceName: String(space.get('name') ?? ''), alreadyMember };
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** 8 символів без схожих (0/O, 1/I): ~10¹² варіантів. */
export function generateInviteCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

export function inviteLink(code: string): string {
  return `${window.location.origin}/join/${code}`;
}

/** Запрошення пишеться двічі: у простір (список для owner) і в /invites/{код} (пошук за кодом). */
export function createInvite(role: Exclude<Role, 'owner'>, days = 7): string {
  const code = generateInviteCode();
  const spaceId = currentSpaceId();
  const uid = requireUser().uid;
  const expiresAt = Timestamp.fromMillis(Date.now() + days * 86_400_000);
  const batch = writeBatch(db);
  batch.set(doc(db, 'spaces', spaceId, 'invites', code), {
    code,
    role,
    createdBy: uid,
    createdAt: serverTimestamp(),
    expiresAt,
  });
  batch.set(doc(db, 'invites', code), { spaceId, role, createdBy: uid, createdAt: serverTimestamp(), expiresAt });
  void track(batch.commit(), 'Не вдалося створити запрошення');
  return code;
}

export function revokeInvite(invite: Invite): void {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'spaces', currentSpaceId(), 'invites', invite.code));
  batch.delete(doc(db, 'invites', invite.code));
  void track(batch.commit(), 'Не вдалося скасувати запрошення');
}

/** Прострочені запрошення прибирає власник, коли відкриває список учасників. */
export function purgeExpiredInvites(invites: readonly Invite[]): void {
  const expired = invites.filter((i) => i.expiresAt && i.expiresAt.getTime() < Date.now());
  if (!expired.length) return;
  const batch = writeBatch(db);
  for (const inv of expired) {
    batch.delete(doc(db, 'spaces', currentSpaceId(), 'invites', inv.code));
    batch.delete(doc(db, 'invites', inv.code));
  }
  void track(batch.commit(), 'Не вдалося прибрати прострочені запрошення');
}

export function setMemberRole(member: Member, role: Exclude<Role, 'owner'>): void {
  void track(updateDoc(doc(db, 'spaces', currentSpaceId(), 'members', member.uid), { role }), 'Не вдалося змінити роль');
}

export function removeMember(member: Member): void {
  void track(deleteDoc(doc(db, 'spaces', currentSpaceId(), 'members', member.uid)), 'Не вдалося видалити учасника');
}

export async function leaveSpace(spaceId: string): Promise<void> {
  await deleteDoc(doc(db, 'spaces', spaceId, 'members', requireUser().uid));
}

export function renameSpace(name: string): void {
  void track(updateDoc(doc(db, 'spaces', currentSpaceId()), { name: name.trim() }), 'Не вдалося перейменувати простір');
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Власник',
  editor: 'Редактор',
  viewer: 'Лише перегляд',
};

/**
 * Нове ім'я/нікнейм: оновлюємо профіль (і токен), а потім — ім'я в усіх просторах,
 * де я учасник, щоб інші бачили нове ім'я в списку учасників та історії.
 */
export async function updateMyName(name: string): Promise<void> {
  await setOwnName(name);
  const user = requireUser();
  const fresh = memberNameFor(user);
  await Promise.all(
    useSpaces
      .getState()
      .memberships.filter((m) => m.name !== fresh)
      .map((m) => updateDoc(doc(db, 'spaces', m.spaceId, 'members', user.uid), { name: fresh })),
  );
}

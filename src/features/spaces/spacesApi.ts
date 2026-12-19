import { deleteDoc, doc, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { requireUser } from '@/features/auth/authStore';
import { db, functions } from '@/lib/firebase';
import type { Invite, Member, Role } from '@/lib/types';
import { track } from '@/lib/writes';
import { currentSpaceId, rememberSpace } from './spacesStore';

export async function createSpace(name: string): Promise<string> {
  const fn = httpsCallable<{ name: string }, { spaceId: string }>(functions, 'createSpace');
  const { data } = await fn({ name });
  rememberSpace(data.spaceId);
  return data.spaceId;
}

export async function joinSpace(code: string): Promise<{ spaceId: string; spaceName: string; alreadyMember: boolean }> {
  const fn = httpsCallable<{ code: string }, { spaceId: string; spaceName: string; alreadyMember: boolean }>(
    functions,
    'joinSpace',
  );
  const { data } = await fn({ code });
  rememberSpace(data.spaceId);
  return data;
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

export function createInvite(role: Exclude<Role, 'owner'>, days = 7): string {
  const code = generateInviteCode();
  void track(
    setDoc(doc(db, 'spaces', currentSpaceId(), 'invites', code), {
      code,
      role,
      createdBy: requireUser().uid,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + days * 86_400_000),
    }),
    'Не вдалося створити запрошення',
  );
  return code;
}

export function revokeInvite(invite: Invite): void {
  void track(deleteDoc(doc(db, 'spaces', currentSpaceId(), 'invites', invite.code)), 'Не вдалося скасувати запрошення');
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

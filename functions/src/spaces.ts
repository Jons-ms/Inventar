import { FieldValue, getFirestore, type Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { INVITE_CODE_PATTERN, REGION } from './config';
import { DEFAULT_CATEGORIES, DEFAULT_LOCATIONS } from './defaults';
import { displayNameFromToken, normalizeInviteCode } from './historyPlan';

function requireAuth(request: CallableRequest) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Спершу увійдіть в обліковий запис.');
  const token = request.auth.token;
  return {
    uid: request.auth.uid,
    name: displayNameFromToken(token),
    email: typeof token.email === 'string' ? token.email : null,
    photoUrl: typeof token.picture === 'string' ? token.picture : null,
  };
}

/** Створює простір: owner, стартові локації («Склад», «Дім») і категорії. */
export const createSpace = onCall({ region: REGION }, async (request) => {
  const profile = requireAuth(request);
  const data = (request.data ?? {}) as { name?: unknown };
  const name = String(data.name ?? '').trim();
  if (name.length < 1 || name.length > 60) {
    throw new HttpsError('invalid-argument', 'Назва простору має містити від 1 до 60 символів.');
  }
  const db = getFirestore();
  const spaceRef = db.collection('spaces').doc();
  const batch = db.batch();
  batch.set(spaceRef, { name, ownerId: profile.uid, createdAt: FieldValue.serverTimestamp() });
  batch.set(spaceRef.collection('members').doc(profile.uid), {
    uid: profile.uid,
    role: 'owner',
    name: profile.name,
    email: profile.email,
    photoUrl: profile.photoUrl,
    joinedAt: FieldValue.serverTimestamp(),
  });
  DEFAULT_LOCATIONS.forEach((loc, order) => {
    batch.set(spaceRef.collection('locations').doc(), { ...loc, order, parentId: null });
  });
  DEFAULT_CATEGORIES.forEach((cat, order) => {
    batch.set(spaceRef.collection('categories').doc(), { ...cat, order });
  });
  batch.set(
    db.doc(`users/${profile.uid}`),
    {
      name: profile.name,
      email: profile.email,
      photoUrl: profile.photoUrl,
      defaultSpaceId: spaceRef.id,
    },
    { merge: true },
  );
  await batch.commit();
  return { spaceId: spaceRef.id, spaceName: name };
});

/** Приєднання за кодом (або посиланням) запрошення. */
export const joinSpace = onCall({ region: REGION }, async (request) => {
  const profile = requireAuth(request);
  const code = normalizeInviteCode((request.data as { code?: unknown } | null)?.code);
  if (!INVITE_CODE_PATTERN.test(code)) {
    throw new HttpsError('invalid-argument', 'Код запрошення має складатися з 8 літер і цифр.');
  }
  const db = getFirestore();
  const snap = await db.collectionGroup('invites').where('code', '==', code).limit(1).get();
  const invite = snap.docs[0];
  if (!invite) {
    throw new HttpsError('not-found', 'Запрошення не знайдено. Можливо, його скасували.');
  }
  const expiresAt = invite.get('expiresAt') as Timestamp | undefined;
  if (!expiresAt || expiresAt.toMillis() < Date.now()) {
    throw new HttpsError('failed-precondition', 'Термін дії запрошення минув. Попросіть нове.');
  }
  const spaceRef = invite.ref.parent.parent;
  if (!spaceRef) throw new HttpsError('internal', 'Пошкоджене запрошення.');
  const role = invite.get('role') === 'viewer' ? 'viewer' : 'editor';

  const result = await db.runTransaction(async (tx) => {
    const memberRef = spaceRef.collection('members').doc(profile.uid);
    const [space, member] = await Promise.all([tx.get(spaceRef), tx.get(memberRef)]);
    if (!space.exists) throw new HttpsError('not-found', 'Простір більше не існує.');
    if (!member.exists) {
      tx.set(memberRef, {
        uid: profile.uid,
        role,
        name: profile.name,
        email: profile.email,
        photoUrl: profile.photoUrl,
        joinedAt: FieldValue.serverTimestamp(),
      });
    }
    tx.set(
      db.doc(`users/${profile.uid}`),
      {
        name: profile.name,
        email: profile.email,
        photoUrl: profile.photoUrl,
        defaultSpaceId: spaceRef.id,
      },
      { merge: true },
    );
    return { alreadyMember: member.exists, spaceName: String(space.get('name') ?? '') };
  });
  return { spaceId: spaceRef.id, ...result };
});

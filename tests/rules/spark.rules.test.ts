/**
 * Правила для роботи без Cloud Functions (план Spark):
 * створення простору batch'ем, приєднання за запрошенням, історія від клієнта.
 */
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { createEnv, SPACE, seedSpace } from './helpers';

type Firestore = ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>;

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await createEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await seedSpace(env);
});

const user = (uid: string, name = uid) =>
  env.authenticatedContext(uid, { name, email: `${uid}@example.com` }).firestore();

function member(uid: string, role: string, extra: Record<string, unknown> = {}) {
  return { uid, role, name: uid, email: `${uid}@example.com`, photoUrl: null, joinedAt: serverTimestamp(), ...extra };
}

describe('створення простору без сервера', () => {
  function createBatch(db: Firestore, uid: string, spaceId: string, memberData = member(uid, 'owner')) {
    const batch = writeBatch(db);
    batch.set(doc(db, 'spaces', spaceId), { name: 'Дача', ownerId: uid, createdAt: serverTimestamp() });
    batch.set(doc(db, 'spaces', spaceId, 'members', uid), memberData);
    batch.set(doc(db, 'spaces', spaceId, 'locations', 'l1'), { name: 'Склад', icon: 'warehouse', color: '#8a6a3f', order: 0, parentId: null });
    batch.set(doc(db, 'spaces', spaceId, 'categories', 'c1'), { name: 'Інше', emoji: '✨', color: '#7a6fb0', order: 0 });
    return batch.commit();
  }
  it('власник створює простір із локаціями й категоріями одним batch', async () => {
    await assertSucceeds(createBatch(user('alice'), 'alice', 'new1'));
  });
  it('не можна стати owner чужого чи наявного простору', async () => {
    await assertFails(setDoc(doc(user('mallory'), `spaces/${SPACE}/members/mallory`), member('mallory', 'owner')));
    await assertFails(createBatch(user('mallory'), 'mallory', SPACE));
  });
  it('ім’я учасника береться з облікового запису', async () => {
    await assertFails(createBatch(user('alice', 'Аліса'), 'alice', 'new2', member('alice', 'owner', { name: 'Адмін' })));
    await assertSucceeds(createBatch(user('alice', 'Аліса'), 'alice', 'new3', member('alice', 'owner', { name: 'Аліса' })));
  });
  it('простір без власника в batch не створюється', async () => {
    await assertFails(setDoc(doc(user('alice'), 'spaces/new4'), { name: 'X', ownerId: 'alice', createdAt: serverTimestamp() }));
  });
});

describe('запрошення і приєднання', () => {
  const inviteData = (role = 'editor', ms = 86_400_000) => ({
    spaceId: SPACE,
    role,
    createdBy: 'owner',
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + ms),
  });
  async function ownerInvite(code: string, role = 'editor') {
    const db = user('owner');
    const batch = writeBatch(db);
    batch.set(doc(db, `spaces/${SPACE}/invites/${code}`), { code, role, createdBy: 'owner', createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 86_400_000) });
    batch.set(doc(db, `invites/${code}`), inviteData(role));
    await batch.commit();
  }
  it('лише owner створює запрошення', async () => {
    await assertSucceeds(ownerInvite('JOIN2345'));
    await assertFails(setDoc(doc(user('editor'), 'invites/HACK2345'), { ...inviteData(), createdBy: 'editor' }));
  });
  it('код читається точково, але не списком', async () => {
    await ownerInvite('JOIN2345');
    await assertSucceeds(getDoc(doc(user('newbie'), 'invites/JOIN2345')));
    const { getDocs } = await import('firebase/firestore');
    await assertFails(getDocs(collection(user('newbie'), 'invites')));
  });
  it('приєднання з дійсним кодом і роллю з запрошення', async () => {
    await ownerInvite('JOIN2345', 'viewer');
    const db = user('newbie');
    await assertFails(setDoc(doc(db, `spaces/${SPACE}/members/newbie`), member('newbie', 'editor', { inviteCode: 'JOIN2345' })));
    await assertSucceeds(setDoc(doc(db, `spaces/${SPACE}/members/newbie`), member('newbie', 'viewer', { inviteCode: 'JOIN2345' })));
  });
  it('без коду, з чужим або простроченим кодом — відмова', async () => {
    const db = user('newbie');
    await assertFails(setDoc(doc(db, `spaces/${SPACE}/members/newbie`), member('newbie', 'editor')));
    await assertFails(setDoc(doc(db, `spaces/${SPACE}/members/newbie`), member('newbie', 'editor', { inviteCode: 'NOPE2345' })));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'invites/OLD23456'), { ...inviteData('editor', -1000), createdAt: Timestamp.now() });
    });
    await assertFails(setDoc(doc(db, `spaces/${SPACE}/members/newbie`), member('newbie', 'editor', { inviteCode: 'OLD23456' })));
  });
  it('не можна приєднати іншу людину', async () => {
    await ownerInvite('JOIN2345');
    await assertFails(setDoc(doc(user('newbie'), `spaces/${SPACE}/members/other`), member('other', 'editor', { inviteCode: 'JOIN2345' })));
  });
});

describe('історія від клієнта', () => {
  function entry(uid: string, extra: Record<string, unknown> = {}) {
    return {
      itemId: 'item1',
      itemName: 'Рис',
      type: 'qty',
      unit: 'шт',
      source: null,
      locationName: 'Дім',
      uid,
      userName: uid,
      at: serverTimestamp(),
      startedAt: serverTimestamp(),
      count: 1,
      before: 3,
      after: 4,
      delta: 1,
      groupable: true,
      ...extra,
    };
  }
  function qtyWithHistory(db: Firestore, uid: string, historyData: Record<string, unknown>, id = 'h-new') {
    const batch = writeBatch(db);
    batch.update(doc(db, `spaces/${SPACE}/items/item1`), { quantity: increment(1), updatedBy: uid, updatedAt: serverTimestamp() });
    batch.set(doc(db, `spaces/${SPACE}/history/${id}`), historyData);
    return batch.commit();
  }
  it('editor пише запис разом зі зміною товару', async () => {
    await assertSucceeds(qtyWithHistory(user('editor'), 'editor', entry('editor')));
  });
  it('не можна підробити автора, ім’я чи час', async () => {
    const db = user('editor');
    await assertFails(qtyWithHistory(db, 'editor', entry('owner')));
    await assertFails(qtyWithHistory(db, 'editor', entry('editor', { userName: 'Хтось інший' })));
    await assertFails(qtyWithHistory(db, 'editor', entry('editor', { at: Timestamp.fromMillis(0) })));
    await assertFails(qtyWithHistory(db, 'editor', entry('editor', { count: 5 })));
  });
  it('запис без зміни товару цим користувачем — відмова', async () => {
    await assertFails(setDoc(doc(user('editor'), `spaces/${SPACE}/history/lonely`), entry('editor')));
  });
  it('viewer і чужі не пишуть історію', async () => {
    await assertFails(qtyWithHistory(user('viewer'), 'viewer', entry('viewer')));
    await assertFails(qtyWithHistory(user('stranger'), 'stranger', entry('stranger')));
  });
  it('групування: автор доповнює свій запис, чужий — ні', async () => {
    const db = user('editor');
    await qtyWithHistory(db, 'editor', entry('editor'), 'g1');
    const grow = (d: Firestore, uid: string) => {
      const batch = writeBatch(d);
      batch.update(doc(d, `spaces/${SPACE}/items/item1`), { quantity: increment(1), updatedBy: uid, updatedAt: serverTimestamp() });
      batch.update(doc(d, `spaces/${SPACE}/history/g1`), { after: 5, delta: 2, count: 2, at: serverTimestamp() });
      return batch.commit();
    };
    await assertSucceeds(grow(db, 'editor'));
    await assertFails(grow(user('owner'), 'owner'));
    // підмінити автора в чужому записі не можна
    await assertFails(updateDoc(doc(db, `spaces/${SPACE}/history/h1`), { userName: 'x' }));
    await assertFails(deleteDoc(doc(db, `spaces/${SPACE}/history/h1`)));
  });
});

import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { createEnv, newItem, SPACE, seedSpace } from './helpers';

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

const db = (uid: string | null) =>
  uid ? env.authenticatedContext(uid, { name: uid }).firestore() : env.unauthenticatedContext().firestore();

describe('доступ без входу', () => {
  it('гість не читає простір, товари й історію', async () => {
    await assertFails(getDoc(doc(db(null), `spaces/${SPACE}`)));
    await assertFails(getDocs(collection(db(null), `spaces/${SPACE}/items`)));
    await assertFails(getDocs(collection(db(null), `spaces/${SPACE}/history`)));
  });
});

describe('чужий користувач', () => {
  it('не читає дані простору', async () => {
    const stranger = db('stranger');
    await assertFails(getDoc(doc(stranger, `spaces/${SPACE}`)));
    await assertFails(getDocs(collection(stranger, `spaces/${SPACE}/items`)));
    await assertFails(getDoc(doc(stranger, `spaces/${SPACE}/items/item1`)));
    await assertFails(getDocs(collection(stranger, `spaces/${SPACE}/members`)));
    await assertFails(getDocs(collection(stranger, `spaces/${SPACE}/history`)));
  });
  it('не пише в простір і не додає себе в учасники', async () => {
    const stranger = db('stranger');
    await assertFails(setDoc(doc(stranger, `spaces/${SPACE}/items/x`), newItem('stranger')));
    await assertFails(
      setDoc(doc(stranger, `spaces/${SPACE}/members/stranger`), {
        uid: 'stranger',
        role: 'owner',
        name: 'Я',
        joinedAt: serverTimestamp(),
      }),
    );
  });
  it('не може створити простір без запису власника в тому ж batch', async () => {
    await assertFails(
      setDoc(doc(db('stranger'), 'spaces/new'), {
        name: 'Мій',
        ownerId: 'stranger',
        createdAt: serverTimestamp(),
      }),
    );
  });
});

describe('viewer', () => {
  it('читає, але не пише', async () => {
    const viewer = db('viewer');
    await assertSucceeds(getDocs(collection(viewer, `spaces/${SPACE}/items`)));
    await assertSucceeds(getDocs(collection(viewer, `spaces/${SPACE}/history`)));
    await assertFails(setDoc(doc(viewer, `spaces/${SPACE}/items/x`), newItem('viewer')));
    await assertFails(
      updateDoc(doc(viewer, `spaces/${SPACE}/items/item1`), {
        quantity: increment(1),
        updatedBy: 'viewer',
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(deleteDoc(doc(viewer, `spaces/${SPACE}/items/item1`)));
    await assertFails(
      addDoc(collection(viewer, `spaces/${SPACE}/shopping`), {
        name: 'Молоко',
        qty: 1,
        unit: 'л',
        checked: false,
        addedBy: 'viewer',
        addedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      addDoc(collection(viewer, `spaces/${SPACE}/locations`), {
        name: 'Гараж',
        icon: 'car',
        color: '#336699',
        order: 5,
      }),
    );
  });
});

describe('editor: товари', () => {
  it('створює коректний товар', async () => {
    await assertSucceeds(setDoc(doc(db('editor'), `spaces/${SPACE}/items/x`), newItem('editor')));
  });
  it('від’ємна кількість відхиляється', async () => {
    const editor = db('editor');
    await assertFails(
      setDoc(doc(editor, `spaces/${SPACE}/items/x`), newItem('editor', { quantity: -1 })),
    );
    await assertFails(
      updateDoc(doc(editor, `spaces/${SPACE}/items/item1`), {
        quantity: -2,
        updatedBy: 'editor',
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(editor, `spaces/${SPACE}/items/item1`), {
        quantity: increment(-5),
        updatedBy: 'editor',
        updatedAt: serverTimestamp(),
      }),
    );
  });
  it('атомарний increment у межах дозволеного проходить', async () => {
    await assertSucceeds(
      updateDoc(doc(db('editor'), `spaces/${SPACE}/items/item1`), {
        quantity: increment(-3),
        updatedBy: 'editor',
        updatedAt: serverTimestamp(),
      }),
    );
  });
  it('не можна підробити автора зміни', async () => {
    await assertFails(
      updateDoc(doc(db('editor'), `spaces/${SPACE}/items/item1`), {
        quantity: increment(1),
        updatedBy: 'owner',
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      setDoc(doc(db('editor'), `spaces/${SPACE}/items/y`), newItem('editor', { createdBy: 'owner' })),
    );
  });
  it('перевіряє обов’язкові поля й типи', async () => {
    const editor = db('editor');
    const { name: _name, ...withoutName } = newItem('editor');
    await assertFails(setDoc(doc(editor, `spaces/${SPACE}/items/a`), withoutName));
    await assertFails(
      setDoc(doc(editor, `spaces/${SPACE}/items/b`), newItem('editor', { quantity: '5' })),
    );
    // Власна одиниця дозволена, але не порожня й не задовга
    await assertSucceeds(
      setDoc(doc(editor, `spaces/${SPACE}/items/c1`), newItem('editor', { unit: 'бочка' })),
    );
    await assertFails(
      setDoc(doc(editor, `spaces/${SPACE}/items/c2`), newItem('editor', { unit: '' })),
    );
    await assertFails(
      setDoc(doc(editor, `spaces/${SPACE}/items/c3`), newItem('editor', { unit: 'дуже-довга-одиниця' })),
    );
    await assertFails(
      setDoc(doc(editor, `spaces/${SPACE}/items/c4`), newItem('editor', { unit: 5 })),
    );
    await assertFails(
      setDoc(doc(editor, `spaces/${SPACE}/items/d`), newItem('editor', { hacked: true })),
    );
    await assertFails(
      setDoc(doc(editor, `spaces/${SPACE}/items/e`), newItem('editor', { name: '' })),
    );
    await assertFails(
      setDoc(doc(editor, `spaces/${SPACE}/items/f`), newItem('editor', { minimum: -1 })),
    );
    await assertSucceeds(
      setDoc(
        doc(editor, `spaces/${SPACE}/items/g`),
        newItem('editor', {
          quantity: 1.5,
          unit: 'кг',
          target: 3,
          expiresAt: Timestamp.fromDate(new Date(2030, 0, 1)),
          op: { id: 'op1', kind: 'move', log: false },
        }),
      ),
    );
  });
  it('м’яке видалення й відновлення', async () => {
    const ref = doc(db('editor'), `spaces/${SPACE}/items/item1`);
    await assertSucceeds(
      updateDoc(ref, {
        deletedAt: serverTimestamp(),
        updatedBy: 'editor',
        updatedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      updateDoc(ref, { deletedAt: null, updatedBy: 'editor', updatedAt: serverTimestamp() }),
    );
  });
});

describe('історія', () => {
  it('запис без супутньої зміни товару і видалення чужих записів відхиляються', async () => {
    for (const uid of ['owner', 'editor', 'viewer']) {
      await assertFails(
        addDoc(collection(db(uid), `spaces/${SPACE}/history`), {
          itemId: 'item1',
          itemName: 'Рис',
          type: 'qty',
          uid,
          userName: 'хтось',
          at: serverTimestamp(),
        }),
      );
      await assertFails(deleteDoc(doc(db(uid), `spaces/${SPACE}/history/h1`)));
    }
  });
});

describe('учасники', () => {
  it('лише owner змінює ролі та видаляє учасників', async () => {
    await assertFails(
      updateDoc(doc(db('editor'), `spaces/${SPACE}/members/viewer`), { role: 'editor' }),
    );
    await assertSucceeds(
      updateDoc(doc(db('owner'), `spaces/${SPACE}/members/viewer`), { role: 'editor' }),
    );
    await assertFails(
      updateDoc(doc(db('owner'), `spaces/${SPACE}/members/editor`), { role: 'owner' }),
    );
    await assertFails(deleteDoc(doc(db('editor'), `spaces/${SPACE}/members/viewer`)));
    await assertSucceeds(deleteDoc(doc(db('owner'), `spaces/${SPACE}/members/viewer`)));
  });
  it('учасник змінює власне ім’я лише на нікнейм зі свого токена', async () => {
    const renamed = env.authenticatedContext('editor', { name: 'Оля' }).firestore();
    await assertSucceeds(updateDoc(doc(renamed, `spaces/${SPACE}/members/editor`), { name: 'Оля' }));
    await assertFails(updateDoc(doc(renamed, `spaces/${SPACE}/members/editor`), { name: 'Хтось інший' }));
    await assertFails(updateDoc(doc(renamed, `spaces/${SPACE}/members/editor`), { name: 'Оля', role: 'owner' }));
    await assertFails(updateDoc(doc(renamed, `spaces/${SPACE}/members/viewer`), { name: 'Оля' }));
  });
  it('учасник може вийти сам, owner — ні', async () => {
    await assertSucceeds(deleteDoc(doc(db('editor'), `spaces/${SPACE}/members/editor`)));
    await assertFails(deleteDoc(doc(db('owner'), `spaces/${SPACE}/members/owner`)));
  });
  it('видно лише власні членства через collectionGroup', async () => {
    await assertSucceeds(
      getDocs(query(collectionGroup(db('editor'), 'members'), where('uid', '==', 'editor'))),
    );
    await assertFails(getDocs(collectionGroup(db('editor'), 'members')));
  });
});

describe('профіль користувача', () => {
  it('лише власний', async () => {
    await assertSucceeds(setDoc(doc(db('editor'), 'users/editor'), { defaultSpaceId: SPACE }));
    await assertFails(setDoc(doc(db('editor'), 'users/owner'), { defaultSpaceId: SPACE }));
    await assertFails(getDoc(doc(db('editor'), 'users/owner')));
  });
});

describe('пристрої для push', () => {
  it('лише власні токени', async () => {
    const data = { token: 'tok-1', createdAt: serverTimestamp(), userAgent: 'test' };
    await assertSucceeds(setDoc(doc(db('editor'), 'users/editor/devices/tok-1'), data));
    await assertFails(setDoc(doc(db('editor'), 'users/owner/devices/tok-1'), data));
    await assertFails(getDocs(collection(db('editor'), 'users/owner/devices')));
    await assertFails(setDoc(doc(db('editor'), 'users/editor/devices/tok-2'), { ...data, extra: 1 }));
  });
});

describe('локації, категорії, покупки', () => {
  it('editor керує локаціями й категоріями з валідацією', async () => {
    const editor = db('editor');
    await assertSucceeds(
      addDoc(collection(editor, `spaces/${SPACE}/locations`), {
        name: 'Гараж',
        icon: 'car',
        color: '#336699',
        order: 5,
        parentId: null,
      }),
    );
    await assertFails(
      addDoc(collection(editor, `spaces/${SPACE}/locations`), {
        name: 'Гараж',
        icon: 'car',
        color: 'red',
        order: 5,
      }),
    );
    await assertFails(
      setDoc(doc(editor, `spaces/${SPACE}/locations/loop`), {
        name: 'Петля',
        icon: 'box',
        color: '#336699',
        order: 1,
        parentId: 'loop',
      }),
    );
    await assertSucceeds(
      addDoc(collection(editor, `spaces/${SPACE}/categories`), {
        name: 'Напої',
        emoji: '🥤',
        color: '#336699',
        order: 7,
      }),
    );
  });
  it('editor додає пункт покупок, від’ємна кількість відхиляється', async () => {
    const editor = db('editor');
    const entry = {
      name: 'Молоко',
      qty: 2,
      unit: 'л',
      checked: false,
      itemId: null,
      addedBy: 'editor',
      addedAt: serverTimestamp(),
    };
    await assertSucceeds(addDoc(collection(editor, `spaces/${SPACE}/shopping`), entry));
    await assertFails(addDoc(collection(editor, `spaces/${SPACE}/shopping`), { ...entry, qty: -1 }));
    await assertFails(
      addDoc(collection(editor, `spaces/${SPACE}/shopping`), { ...entry, addedBy: 'owner' }),
    );
  });
});

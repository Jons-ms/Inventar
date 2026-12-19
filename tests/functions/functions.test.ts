/**
 * Інтеграційні тести Cloud Functions на емуляторах (Auth + Firestore + Functions):
 * створення простору, приєднання за кодом, історія з серверним групуванням.
 */
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  updateProfile,
  type Auth,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDocs,
  increment,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  terminate,
  Timestamp,
  updateDoc,
  where,
  type Firestore,
  initializeFirestore,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const PROJECT_ID = 'demo-inventar';
const REGION = 'europe-central2';

interface Client {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  call: <T>(name: string, data: unknown) => Promise<T>;
  uid: string;
}

async function client(name: string): Promise<Client> {
  const app = initializeApp({ projectId: PROJECT_ID, apiKey: 'demo-api-key' }, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const functions = getFunctions(app, REGION);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  const email = `${name}-${Date.now()}@example.com`;
  const cred = await createUserWithEmailAndPassword(auth, email, 'secret123');
  await updateProfile(cred.user, { displayName: name === 'olena' ? 'Олена' : name });
  await cred.user.getIdToken(true);
  return {
    app,
    auth,
    db,
    uid: cred.user.uid,
    call: async <T>(fn: string, data: unknown) =>
      (await httpsCallable<unknown, T>(functions, fn)(data)).data,
  };
}

async function waitFor<T>(fn: () => Promise<T | null | undefined>, timeoutMs = 15000): Promise<T> {
  const start = Date.now();
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() - start > timeoutMs) throw new Error('Timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 250));
  }
}

let olena: Client;
let petro: Client;
let spaceId: string;

beforeAll(async () => {
  olena = await client('olena');
  petro = await client('petro');
  ({ spaceId } = await olena.call<{ spaceId: string }>('createSpace', { name: 'Сім’я' }));
});

afterAll(async () => {
  for (const c of [olena, petro]) {
    await terminate(c.db);
    await deleteApp(c.app);
  }
});

describe('createSpace', () => {
  it('створює простір зі «Склад», «Дім» і стандартними категоріями', async () => {
    const locations = await getDocs(collection(olena.db, `spaces/${spaceId}/locations`));
    expect(locations.docs.map((d) => d.get('name')).sort()).toEqual(['Дім', 'Склад']);
    const categories = await getDocs(collection(olena.db, `spaces/${spaceId}/categories`));
    expect(categories.size).toBe(6);
    const members = await getDocs(collection(olena.db, `spaces/${spaceId}/members`));
    expect(members.docs[0]?.data()).toMatchObject({ role: 'owner', name: 'Олена' });
  });
});

describe('joinSpace', () => {
  it('приєднує за кодом з роллю із запрошення', async () => {
    await setDoc(doc(olena.db, `spaces/${spaceId}/invites/QWER5678`), {
      code: 'QWER5678',
      role: 'editor',
      createdBy: olena.uid,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + 86_400_000),
    });
    const res = await petro.call<{ spaceId: string; spaceName: string }>('joinSpace', {
      code: 'qwer-5678',
    });
    expect(res).toMatchObject({ spaceId, spaceName: 'Сім’я' });
    const members = await getDocs(
      query(collection(petro.db, `spaces/${spaceId}/members`), where('uid', '==', petro.uid)),
    );
    expect(members.docs[0]?.get('role')).toBe('editor');
  });
  it('невідомий код — помилка', async () => {
    await expect(petro.call('joinSpace', { code: 'ZZZZ9999' })).rejects.toThrow(/не знайдено/);
  });
});

describe('історія змін (тригер)', () => {
  it('пише створення і групує +1 × 7 у «+7, 3 → 10»', async () => {
    const itemRef = doc(collection(olena.db, `spaces/${spaceId}/items`));
    await setDoc(itemRef, {
      name: 'Рис',
      nameLower: 'рис',
      categoryId: 'c',
      locationId: 'l',
      quantity: 3,
      unit: 'шт',
      minimum: 1,
      createdBy: olena.uid,
      createdAt: serverTimestamp(),
      updatedBy: olena.uid,
      updatedAt: serverTimestamp(),
      deletedAt: null,
    });
    const historyQ = query(
      collection(olena.db, `spaces/${spaceId}/history`),
      where('itemId', '==', itemRef.id),
      orderBy('at', 'desc'),
    );
    await waitFor(async () => (await getDocs(historyQ)).docs.find((d) => d.get('type') === 'create'));

    for (let i = 0; i < 7; i++) {
      await updateDoc(itemRef, {
        quantity: increment(1),
        updatedBy: olena.uid,
        updatedAt: serverTimestamp(),
      });
    }
    const qty = await waitFor(async () => {
      const entries = (await getDocs(historyQ)).docs.filter((d) => d.get('type') === 'qty');
      return entries.length === 1 && entries[0]!.get('delta') === 7 ? entries[0] : null;
    });
    expect(qty.data()).toMatchObject({
      before: 3,
      after: 10,
      delta: 7,
      uid: olena.uid,
      userName: 'Олена',
      itemName: 'Рис',
    });

    // Зміна іншої людини — окремий запис, з її іменем із сервера.
    await updateDoc(doc(petro.db, itemRef.path), {
      quantity: increment(-2),
      updatedBy: petro.uid,
      updatedAt: serverTimestamp(),
    });
    const petroEntry = await waitFor(async () =>
      (await getDocs(historyQ)).docs.find((d) => d.get('uid') === petro.uid),
    );
    expect(petroEntry.data()).toMatchObject({ type: 'qty', delta: -2, before: 10, after: 8 });
  });

  it('м’яке видалення і відновлення потрапляють в історію', async () => {
    const itemRef = doc(collection(olena.db, `spaces/${spaceId}/items`));
    const base = {
      name: 'Сіль',
      nameLower: 'сіль',
      categoryId: 'c',
      locationId: 'l',
      quantity: 1,
      unit: 'шт',
      minimum: 0,
      createdBy: olena.uid,
      createdAt: serverTimestamp(),
      updatedBy: olena.uid,
      updatedAt: serverTimestamp(),
      deletedAt: null,
    };
    await setDoc(itemRef, base);
    await updateDoc(itemRef, {
      deletedAt: serverTimestamp(),
      updatedBy: olena.uid,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(itemRef, { deletedAt: null, updatedBy: olena.uid, updatedAt: serverTimestamp() });
    const historyQ = query(
      collection(olena.db, `spaces/${spaceId}/history`),
      where('itemId', '==', itemRef.id),
    );
    const types = await waitFor(async () => {
      const t = (await getDocs(historyQ)).docs.map((d) => d.get('type') as string).sort();
      return t.length === 3 ? t : null;
    });
    expect(types).toEqual(['create', 'delete', 'restore']);
  });
});

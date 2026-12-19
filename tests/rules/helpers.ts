import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';

export const PROJECT_ID = 'demo-inventar';
export const SPACE = 'space1';

export async function createEnv(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
    storage: {
      rules: readFileSync(resolve(process.cwd(), 'storage.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 9199,
    },
  });
}

/** Простір з owner, editor і viewer та одним товаром. */
export async function seedSpace(env: RulesTestEnvironment): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const now = Timestamp.now();
    await setDoc(doc(db, `spaces/${SPACE}`), { name: 'Сім’я', ownerId: 'owner', createdAt: now });
    for (const [uid, role] of [
      ['owner', 'owner'],
      ['editor', 'editor'],
      ['viewer', 'viewer'],
    ] as const) {
      await setDoc(doc(db, `spaces/${SPACE}/members/${uid}`), {
        uid,
        role,
        name: uid,
        joinedAt: now,
      });
    }
    await setDoc(doc(db, `spaces/${SPACE}/items/item1`), {
      name: 'Рис',
      nameLower: 'рис',
      categoryId: 'c1',
      locationId: 'l1',
      quantity: 3,
      unit: 'шт',
      minimum: 1,
      createdBy: 'owner',
      createdAt: now,
      updatedBy: 'owner',
      updatedAt: now,
      deletedAt: null,
    });
    await setDoc(doc(db, `spaces/${SPACE}/history/h1`), {
      itemId: 'item1',
      itemName: 'Рис',
      type: 'create',
      uid: 'owner',
      userName: 'owner',
      at: now,
    });
  });
}

export function newItem(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    name: 'Гречка',
    nameLower: 'гречка',
    categoryId: 'c1',
    locationId: 'l1',
    quantity: 2,
    unit: 'шт',
    minimum: 1,
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
    deletedAt: null,
    ...overrides,
  };
}

import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { getBytes, ref, uploadBytes } from 'firebase/storage';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { createEnv, SPACE, seedSpace } from './helpers';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.clearStorage();
  await seedSpace(env);
});

const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const path = `spaces/${SPACE}/items/item1/photo.jpg`;
const storage = (uid: string | null) =>
  uid ? env.authenticatedContext(uid).storage() : env.unauthenticatedContext().storage();

describe('Storage: фото товарів', () => {
  it('editor завантажує зображення, viewer і чужі — ні', async () => {
    await assertSucceeds(uploadBytes(ref(storage('editor'), path), PNG, { contentType: 'image/png' }));
    await assertFails(uploadBytes(ref(storage('viewer'), path), PNG, { contentType: 'image/png' }));
    await assertFails(uploadBytes(ref(storage('stranger'), path), PNG, { contentType: 'image/png' }));
    await assertFails(uploadBytes(ref(storage(null), path), PNG, { contentType: 'image/png' }));
  });
  it('лише зображення', async () => {
    await assertFails(
      uploadBytes(ref(storage('editor'), path), PNG, { contentType: 'application/pdf' }),
    );
  });
  it('читають лише учасники', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await uploadBytes(ref(ctx.storage(), path), PNG, { contentType: 'image/png' });
    });
    await assertSucceeds(getBytes(ref(storage('viewer'), path)));
    await assertFails(getBytes(ref(storage('stranger'), path)));
    await assertFails(getBytes(ref(storage(null), path)));
  });
});

import { expect, test } from '@playwright/test';
import { addItem, createSpace, findSpaceIdFor, readCollection, signInWithEmailLink, uniqueEmail } from './helpers';

test('офлайн-зміни стають у чергу й синхронізуються після появи мережі', async ({ page, context }) => {
  const email = uniqueEmail('offline');
  await signInWithEmailLink(page, email);
  await createSpace(page);
  await addItem(page, { name: 'Борошно', quantity: 5, minimum: 1, location: 'Склад' });
  const card = page.getByRole('article', { name: 'Борошно' });
  const qty = card.getByRole('button', { name: /кількість/ });
  await expect(qty).toHaveAccessibleName(/^5\s?шт/);
  const spaceId = await findSpaceIdFor(email);
  await expect.poll(async () => (await readCollection(`spaces/${spaceId}/items`)).length).toBe(1);

  await context.setOffline(true);
  await expect(page.getByText(/Немає мережі/)).toBeVisible();
  await card.getByRole('button', { name: 'Збільшити: Борошно' }).click();
  await card.getByRole('button', { name: 'Збільшити: Борошно' }).click();
  await expect(qty).toHaveAccessibleName(/^7\s?шт/);
  await expect(page.getByText(/чекають на синхронізацію|чекає на синхронізацію/)).toBeVisible();
  // На сервері ще старе значення
  expect((await readCollection(`spaces/${spaceId}/items`))[0]?.quantity).toBe(5);

  await context.setOffline(false);
  await expect
    .poll(async () => (await readCollection(`spaces/${spaceId}/items`))[0]?.quantity, { timeout: 30_000 })
    .toBe(7);
  await expect(page.getByText(/Немає мережі/)).toBeHidden();
});

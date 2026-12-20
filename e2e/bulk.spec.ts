import { expect, test } from '@playwright/test';
import { addItem, createSpace, signInWithEmailLink, uniqueEmail } from './helpers';

test('масові дії: вибрати кілька → змінити категорію → перемістити → видалити', async ({ page }) => {
  await signInWithEmailLink(page, uniqueEmail('bulk'));
  await createSpace(page);
  await addItem(page, { name: 'Мило', quantity: 3, minimum: 0, location: 'Склад' });
  await addItem(page, { name: 'Шампунь', quantity: 2, minimum: 0, location: 'Склад' });
  await addItem(page, { name: 'Зубна паста', quantity: 1, minimum: 0, location: 'Склад' });

  await page.getByRole('button', { name: 'Вибрати' }).click();
  await page.getByRole('button', { name: /^Мило.*вибрати/ }).click();
  await page.getByRole('button', { name: /^Шампунь.*вибрати/ }).click();
  const bar = page.getByRole('toolbar', { name: 'Масові дії' });
  await expect(bar.getByText('Вибрано: 2')).toBeVisible();

  await bar.getByRole('button', { name: 'Змінити категорію вибраних' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Побутова хімія/ }).click();
  await expect(page.getByRole('article', { name: 'Мило' }).getByText('Побутова хімія')).toBeVisible();

  await page.getByRole('button', { name: 'Вибрати' }).click();
  await page.getByRole('button', { name: /^Мило.*вибрати/ }).click();
  await page.getByRole('button', { name: /^Шампунь.*вибрати/ }).click();
  await bar.getByRole('button', { name: 'Перемістити вибрані' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Дім' }).click();
  await page.getByRole('button', { name: /^Дім/ }).click();
  await expect(page.getByRole('article', { name: 'Мило' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Шампунь' })).toBeVisible();

  await page.getByRole('button', { name: 'Вибрати' }).click();
  await bar.getByRole('button', { name: 'Вибрати всі видимі' }).click();
  await bar.getByRole('button', { name: 'Видалити вибрані' }).click();
  await expect(page.getByRole('article', { name: 'Мило' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Скасувати' }).click();
  await expect(page.getByRole('article', { name: 'Мило' })).toBeVisible();
});

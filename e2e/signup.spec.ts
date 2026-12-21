import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { createSpace, openAddItem, openMoreDetails, signUpWithPassword, uniqueEmail } from './helpers';

test('реєстрація з нікнеймом → лише «Дім» → своя категорія й колір → своя одиниця → сканування фото', async ({ page }) => {
  const email = uniqueEmail('signup');
  await signUpWithPassword(page, 'Оля', email);
  await expect(page.getByRole('heading', { name: 'Вітаємо, Оля!' })).toBeVisible();
  await createSpace(page, 'Моя хата', false);

  // Локації — нагорі, стартово лише «Дім» (без «Усі»)
  await expect(page.getByRole('navigation', { name: 'Локації' }).getByRole('button', { name: /^Дім/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Усі/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Склад/ })).toHaveCount(0);

  // Новий товар: нова категорія просто з форми, зі своїм кольором; власна одиниця
  await openAddItem(page);
  const dialog = page.getByRole('dialog', { name: 'Новий товар' });
  await dialog.getByLabel('Назва', { exact: true }).fill('Серветки');
  await dialog.getByRole('button', { name: '+ Нова категорія' }).click();
  await dialog.getByLabel('Назва', { exact: true }).nth(1).fill('Паперове');
  await dialog.getByRole('radio', { name: 'Колір 4' }).click();
  await dialog.locator('input[type="color"]').fill('#123abc');
  await dialog.getByRole('button', { name: 'Створити категорію' }).click();
  await expect(dialog.getByLabel('Категорія')).toHaveValue(/.+/);
  await expect(dialog.getByLabel('Категорія').locator('option:checked')).toHaveText(/Паперове/);
  await dialog.getByLabel('Своя одиниця').fill('пач');
  await dialog.getByLabel('Кількість', { exact: true }).fill('3');
  await openMoreDetails(dialog);
  await dialog.getByLabel('Штрихкоди').fill('4820000123457');
  await dialog.getByRole('button', { name: 'Додати штрихкод' }).click();
  await dialog.getByRole('button', { name: 'Додати товар', exact: true }).click();
  await expect(dialog).toBeHidden();
  const card = page.getByRole('article', { name: 'Серветки' });
  await expect(card.getByRole('button', { name: /кількість/ })).toHaveAccessibleName(/^3\s?пач/);
  await expect(card.getByText('Паперове')).toBeVisible();

  // Сканування штрихкоду з фото (у цьому браузері немає вбудованого BarcodeDetector — працює ZXing)
  await page.getByRole('button', { name: 'Додати товар або сканувати' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Сканувати штрихкод' }).click();
  const scanner = page.getByRole('dialog', { name: 'Сканувати штрихкод' });
  await expect(scanner).toBeVisible();
  await scanner.locator('input[type="file"]').setInputFiles({
    name: 'code.png',
    mimeType: 'image/png',
    buffer: readFileSync(resolve(import.meta.dirname, 'fixtures/ean13.png')),
  });
  await expect(page.getByRole('dialog', { name: 'Серветки' })).toBeVisible({ timeout: 20_000 });
});

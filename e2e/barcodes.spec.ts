import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { addItem, createSpace, findSpaceIdFor, openMoreDetails, readCollection, signUpWithPassword, uniqueEmail } from './helpers';

const CODE = '4820000123457';

test('новий штрихкод → додати до наявного товару; два бренди → об’єднати в один', async ({ page }) => {
  const email = uniqueEmail('barcodes');
  await signUpWithPassword(page, 'Тест', email);
  await createSpace(page, 'Дім', false);
  await addItem(page, { name: 'Гречка', quantity: 2, minimum: 0, location: 'Дім' });
  await addItem(page, { name: 'Гречка Сто пудів', quantity: 1, minimum: 0, location: 'Дім' });

  // Сканую код, якого ще немає → прив'язую до наявної «Гречки»
  await page.getByRole('button', { name: 'Додати товар або сканувати' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Сканувати штрихкод' }).click();
  const scanner = page.getByRole('dialog', { name: 'Сканувати штрихкод' });
  await scanner.locator('input[type="file"]').setInputFiles({
    name: 'code.png',
    mimeType: 'image/png',
    buffer: readFileSync(resolve(import.meta.dirname, 'fixtures/ean13.png')),
  });
  await expect(scanner.getByText(CODE)).toBeVisible({ timeout: 20_000 });
  await scanner.getByRole('button', { name: 'Додати до наявного товару' }).click();
  await scanner.getByRole('button', { name: /^Гречка Дім 2/ }).click();
  await expect(page.getByText('Штрихкод додано до «Гречка»')).toBeVisible();
  await page.keyboard.press('Escape');

  // Тепер той самий код відкриває «Гречку»
  await page.getByRole('button', { name: 'Додати товар або сканувати' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Сканувати штрихкод' }).click();
  await scanner.getByLabel('Код вручну').fill(CODE);
  await scanner.getByRole('button', { name: 'Знайти' }).click();
  const details = page.getByRole('dialog', { name: 'Гречка' });
  await expect(details.getByText(CODE)).toBeVisible();
  await page.keyboard.press('Escape');

  // Другий бренд отримує свій код у формі, потім об'єднуємо його з «Гречкою»
  await page.getByRole('article', { name: 'Гречка Сто пудів' }).getByRole('button', { name: /відкрити деталі/ }).click();
  const other = page.getByRole('dialog', { name: 'Гречка Сто пудів' });
  await other.getByRole('button', { name: 'Змінити' }).click();
  const form = page.getByRole('dialog', { name: 'Редагувати товар' });
  await openMoreDetails(form);
  await form.getByLabel('Штрихкоди').fill('5900000000001');
  await form.getByRole('button', { name: 'Додати штрихкод' }).click();
  await expect(form.getByRole('button', { name: 'Прибрати штрихкод 5900000000001' })).toBeVisible();
  await form.getByRole('button', { name: 'Зберегти' }).last().click();
  await expect(form).toBeHidden();

  await page.getByRole('article', { name: 'Гречка Сто пудів' }).getByRole('button', { name: /відкрити деталі/ }).click();
  await page.getByRole('dialog', { name: 'Гречка Сто пудів' }).getByRole('button', { name: 'Об’єднати з іншим товаром' }).click();
  const merge = page.getByRole('dialog', { name: 'Об’єднати «Гречка Сто пудів»' });
  await merge.getByRole('button', { name: /^Гречка Дім 2/ }).click();
  await merge.getByRole('button', { name: 'Об’єднати', exact: true }).click();

  const merged = page.getByRole('dialog', { name: 'Гречка' });
  await expect(merged.getByText(CODE)).toBeVisible();
  await expect(merged.getByText('5900000000001')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('article', { name: 'Гречка Сто пудів' })).toHaveCount(0);
  await expect(page.getByRole('article', { name: 'Гречка' }).getByRole('button', { name: /кількість/ })).toHaveAccessibleName(/^3\s?шт/);

  // Сервер прийняв об'єднання (правила пропустили обидва записи історії)
  const spaceId = await findSpaceIdFor(email);
  await expect
    .poll(async () => {
      const items = await readCollection(`spaces/${spaceId}/items`);
      const main = items.find((i) => i.name === 'Гречка');
      const gone = items.find((i) => i.name === 'Гречка Сто пудів');
      return [main?.quantity, main?.barcode, Boolean((gone?.deletedAt as { timestampValue?: string } | undefined)?.timestampValue)];
    })
    .toEqual([3, `${CODE} 5900000000001`, true]);
  await expect(page.getByText(/Не вдалося/)).toHaveCount(0);
});

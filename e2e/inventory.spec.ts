import { expect, test } from '@playwright/test';
import { addItem, createSpace, signInWithEmailLink, uniqueEmail } from './helpers';

test('вхід → додати товар → +/− → перемістити → «Покупки» → «Купив»', async ({ page }) => {
  // Без входу дані недоступні — редірект на вхід
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);

  await signInWithEmailLink(page, uniqueEmail('flow'));
  await createSpace(page);

  // Додати товар: 2 шт при мінімумі 3 → «мало»
  await addItem(page, { name: 'Гречка', quantity: 2, minimum: 3, location: 'Склад' });
  const card = page.getByRole('article', { name: 'Гречка' });
  await expect(card).toBeVisible();
  await expect(card.getByText('Мало')).toBeVisible();
  const qty = card.getByRole('button', { name: /^Кількість:/ });
  await expect(qty).toHaveAccessibleName(/Кількість: 2 шт/);

  // +/−
  await card.getByRole('button', { name: 'Збільшити: Гречка' }).click();
  await expect(qty).toHaveAccessibleName(/Кількість: 3 шт/);
  await card.getByRole('button', { name: 'Збільшити: Гречка' }).click();
  await card.getByRole('button', { name: 'Зменшити: Гречка' }).click();
  await card.getByRole('button', { name: 'Зменшити: Гречка' }).click();
  await expect(qty).toHaveAccessibleName(/Кількість: 2 шт/);

  // Точна кількість числом
  await qty.click();
  const qtyDialog = page.getByRole('dialog', { name: 'Гречка' });
  await qtyDialog.getByLabel('Кількість, шт').fill('1');
  await qtyDialog.getByRole('button', { name: 'Зберегти' }).click();
  await expect(qty).toHaveAccessibleName(/Кількість: 1 шт/);

  // Перемістити все в «Дім»
  await card.getByRole('button', { name: 'Гречка: відкрити деталі' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Перемістити' }).click();
  const move = page.getByRole('dialog', { name: 'Перемістити «Гречка»' });
  await move.getByRole('radio', { name: /Дім/ }).click();
  await move.getByRole('button', { name: 'Перемістити все' }).click();
  await expect(move).toBeHidden();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Дім/ }).click();
  await expect(page.getByRole('article', { name: 'Гречка' })).toBeVisible();
  await page.getByRole('button', { name: /^Склад/ }).click();
  await expect(page.getByRole('article', { name: 'Гречка' })).toHaveCount(0);

  // Товар у «Покупках»: докупити = 3 − 1 = 2
  await page.getByRole('link', { name: /Покупки/ }).click();
  await expect(page.getByRole('heading', { name: 'Покупки' })).toBeVisible();
  const row = page.getByRole('checkbox', { name: 'Купив: Гречка' });
  await expect(row).toBeVisible();
  await expect(page.getByText('Мало · Дім')).toBeVisible();

  // «Купив» → скільки купили → у вибрану локацію
  await row.click();
  const bought = page.getByRole('dialog', { name: 'Скільки купили?' });
  await expect(bought.getByLabel('Кількість, шт')).toHaveValue('2');
  await bought.getByLabel('Кількість, шт').fill('4');
  await bought.getByLabel('Куди покласти').selectOption({ label: 'Дім' });
  await bought.getByRole('button', { name: 'Додати в запаси' }).click();
  await expect(bought).toBeHidden();
  await expect(page.getByRole('checkbox', { name: 'Купив: Гречка' })).toHaveCount(0);
  await expect(page.getByText('Нічого не треба докуповувати')).toBeVisible();

  // Запас оновився: 1 + 4 = 5
  await page.getByRole('link', { name: /Запаси/ }).click();
  await page.getByRole('button', { name: /^Дім/ }).click();
  await expect(page.getByRole('article', { name: 'Гречка' }).getByRole('button', { name: /^Кількість:/ })).toHaveAccessibleName(
    /Кількість: 5 шт/,
  );

  // Історію записав сервер (Cloud Function), з групуванням дрібних змін
  await page.getByRole('link', { name: /Історія/ }).click();
  await expect(page.getByText('куплено +4 шт')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/перемiщено|переміщено/)).toBeVisible();
  await expect(page.getByText('додано · 2 шт')).toBeVisible();
});

test('видалення з undo-тостом і відновлення з кошика', async ({ page }) => {
  await signInWithEmailLink(page, uniqueEmail('trash'));
  await createSpace(page);
  await addItem(page, { name: 'Сіль', quantity: 1, minimum: 0, location: 'Дім' });
  const card = page.getByRole('article', { name: 'Сіль' });
  await card.getByRole('button', { name: 'Сіль: відкрити деталі' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Видалити' }).click();
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: 'Скасувати' }).click();
  await expect(page.getByRole('article', { name: 'Сіль' })).toBeVisible();

  await page.getByRole('article', { name: 'Сіль' }).getByRole('button', { name: 'Сіль: відкрити деталі' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Видалити' }).click();
  await page.getByRole('link', { name: /Ще/ }).click();
  await page.getByRole('link', { name: /Кошик/ }).click();
  await page.getByRole('button', { name: 'Відновити' }).click();
  await page.getByRole('link', { name: /Запаси/ }).click();
  await expect(page.getByRole('article', { name: 'Сіль' })).toBeVisible();
});

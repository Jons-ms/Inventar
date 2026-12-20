import { expect, test } from '@playwright/test';
import { addItem, createSpace, signInWithEmailLink, uniqueEmail } from './helpers';

test('запрошення: друга людина приєднується за посиланням і бачить зміни в реальному часі', async ({ browser }) => {
  const owner = await (await browser.newContext()).newPage();
  await signInWithEmailLink(owner, uniqueEmail('owner'));
  await createSpace(owner, 'Сімейний склад');
  await addItem(owner, { name: 'Кава', quantity: 2, minimum: 1, location: 'Склад' });

  await owner.getByRole('link', { name: /Ще/ }).click();
  await owner.getByRole('link', { name: /Учасники/ }).click();
  await owner.getByRole('button', { name: 'Створити запрошення' }).click();
  const code = (await owner.getByRole('dialog', { name: 'Запрошення створено' }).locator('.font-mono').innerText()).replace('-', '');
  expect(code).toMatch(/^[A-Z0-9]{8}$/);
  await owner.keyboard.press('Escape');

  const guestCtx = await browser.newContext();
  const guest = await guestCtx.newPage();
  await signInWithEmailLink(guest, uniqueEmail('guest'));
  await expect(guest.getByRole('heading', { name: /Вітаємо/ })).toBeVisible();
  await guest.goto(`/join/${code}`);
  await guest.getByRole('button', { name: 'Приєднатися' }).click();
  await expect(guest.getByRole('heading', { name: 'Запаси' })).toBeVisible();
  const guestCard = guest.getByRole('article', { name: 'Кава' });
  await expect(guestCard).toBeVisible();

  // Зміна власника доходить до гостя в реальному часі
  await owner.getByRole('link', { name: /Запаси/ }).click();
  await owner.getByRole('article', { name: 'Кава' }).getByRole('button', { name: 'Збільшити: Кава' }).click();
  await expect(guestCard.getByRole('button', { name: /кількість/ })).toHaveAccessibleName(/^3\s?шт/);

  // Гість (editor) змінює — власник бачить; в історії ім'я гостя з облікового запису
  await guestCard.getByRole('button', { name: 'Зменшити: Кава' }).click();
  await expect(owner.getByRole('article', { name: 'Кава' }).getByRole('button', { name: /кількість/ })).toHaveAccessibleName(/^2\s?шт/);
  await owner.getByRole('link', { name: /Історія/ }).click();
  await expect(owner.getByRole('listitem').getByText(/^guest-/).first()).toBeVisible();

  // Невідомий код — зрозуміла помилка
  await guest.goto('/join/ZZZZ9999');
  await guest.getByRole('button', { name: 'Приєднатися' }).click();
  await expect(guest.getByRole('alert')).toContainText('не знайдено');
  await guestCtx.close();
});

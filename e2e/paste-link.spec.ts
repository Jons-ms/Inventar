import { expect, test } from '@playwright/test';
import { PROJECT_ID, uniqueEmail } from './helpers';

test('вхід вставленим посиланням з листа (якщо сторінка Firebase не відкривається)', async ({ page }) => {
  const email = uniqueEmail('paste');
  await page.goto('/login');
  await page.getByRole('button', { name: 'Увійти без пароля — посиланням на пошту' }).click();
  await page.getByLabel('Електронна пошта').fill(email);
  await page.getByRole('button', { name: 'Надіслати посилання для входу' }).click();
  await expect(page.getByText('Перевірте пошту')).toBeVisible();
  const data = (await (await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT_ID}/oobCodes`)).json()) as {
    oobCodes: { email: string; oobLink: string }[];
  };
  const link = data.oobCodes.filter((c) => c.email === email).at(-1)!.oobLink;
  await page.getByText('Посилання відкривається з помилкою?').click();
  // Як у Gmail: посилання з HTML-екрануванням
  await page.getByLabel('Посилання з листа').fill(link.replace(/&/g, '&amp;'));
  await page.getByRole('button', { name: 'Увійти за посиланням' }).click();
  await expect(page.getByRole('heading', { name: /Вітаємо/ })).toBeVisible();
});

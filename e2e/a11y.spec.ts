import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addItem, createSpace, signInWithEmailLink, uniqueEmail } from './helpers';

async function audit(page: Page, label: string) {
  await page.waitForTimeout(400);
  // Типи @axe-core/playwright можуть бути з новішого playwright-core — сумісні під час виконання
  const results = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('[data-sonner-toaster]')
    .analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    serious.map((v) => `${label}: ${v.id} — ${v.help} (${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')})`),
  ).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  test(`доступність (axe, WCAG AA) — ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.goto('/login');
    await audit(page, 'login');
    await signInWithEmailLink(page, uniqueEmail(`a11y-${scheme}`));
    await createSpace(page);
    await addItem(page, { name: 'Молоко', quantity: 0, minimum: 2, location: 'Дім', unit: 'л' });
    await addItem(page, { name: 'Цукор', quantity: 1, minimum: 2, location: 'Склад', unit: 'кг' });
    await audit(page, 'inventory');
    await page.getByRole('link', { name: /Покупки/ }).first().click();
    await audit(page, 'shopping');
    await page.getByRole('link', { name: /Терміни/ }).first().click();
    await audit(page, 'expiry');
    await page.getByRole('link', { name: /Історія/ }).first().click();
    await expect(page.getByRole('listitem').getByText('Молоко', { exact: true }).first()).toBeVisible({ timeout: 20_000 });
    await audit(page, 'history');
    await page.getByRole('link', { name: /Ще/ }).first().click();
    await audit(page, 'more');
    await page.getByRole('link', { name: /Запаси/ }).first().click();
    await page.getByRole('article', { name: 'Молоко' }).getByRole('button', { name: /^Молоко.*відкрити деталі/  }).click();
    await audit(page, 'details');
  });
}

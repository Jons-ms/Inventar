import { expect, type Page } from '@playwright/test';

export const PROJECT_ID = 'demo-inventar';
const AUTH = 'http://127.0.0.1:9099';
const FIRESTORE = 'http://127.0.0.1:8080';

/** Вхід за email-посиланням: емулятор Auth зберігає посилання, дістаємо його через REST. */
export async function signInWithEmailLink(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Електронна пошта').fill(email);
  await page.getByRole('button', { name: 'Надіслати посилання для входу' }).click();
  await expect(page.getByText('Перевірте пошту')).toBeVisible();
  const res = await fetch(`${AUTH}/emulator/v1/projects/${PROJECT_ID}/oobCodes`);
  const data = (await res.json()) as { oobCodes: { email: string; oobLink: string }[] };
  const link = data.oobCodes.filter((c) => c.email === email).at(-1)?.oobLink;
  expect(link, 'посилання для входу в емуляторі').toBeTruthy();
  await page.goto(link!);
}

export async function createSpace(page: Page, name = 'Тестовий дім'): Promise<void> {
  await expect(page.getByRole('heading', { name: /Вітаємо/ })).toBeVisible();
  await page.getByLabel('Назва простору').fill(name);
  await page.getByRole('button', { name: 'Створити', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Запаси' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Склад/ })).toBeVisible();
}

export function uniqueEmail(prefix = 'e2e'): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

export async function openAddItem(page: Page): Promise<void> {
  const fab = page.getByRole('button', { name: 'Додати товар або сканувати' });
  if (await fab.isVisible()) {
    await fab.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Додати товар' }).click();
  } else {
    await page.getByRole('button', { name: 'Додати товар' }).first().click();
  }
  await expect(page.getByRole('dialog', { name: 'Новий товар' })).toBeVisible();
}

export async function addItem(
  page: Page,
  item: { name: string; quantity: number; minimum: number; location: string; unit?: string },
): Promise<void> {
  await openAddItem(page);
  const dialog = page.getByRole('dialog', { name: 'Новий товар' });
  await dialog.getByLabel('Назва', { exact: true }).fill(item.name);
  await dialog.getByLabel('Кількість', { exact: true }).fill(String(item.quantity));
  await dialog.getByLabel('Мінімум').fill(String(item.minimum));
  await dialog.getByLabel('Локація', { exact: true }).selectOption({ label: item.location });
  if (item.unit) await dialog.getByLabel('Одиниця').selectOption(item.unit);
  await dialog.getByRole('button', { name: 'Додати товар', exact: true }).click();
  await expect(dialog).toBeHidden();
}

/** Читає документи напряму з емулятора Firestore в обхід правил (Bearer owner). */
export async function readCollection(path: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${FIRESTORE}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${path}`, {
    headers: { Authorization: 'Bearer owner' },
  });
  const data = (await res.json()) as { documents?: { name: string; fields: Record<string, Record<string, unknown>> }[] };
  return (data.documents ?? []).map((d) => {
    const out: Record<string, unknown> = { id: d.name.split('/').at(-1) };
    for (const [k, v] of Object.entries(d.fields)) {
      out[k] = v.integerValue !== undefined ? Number(v.integerValue) : v.doubleValue ?? v.stringValue ?? v.booleanValue ?? v.nullValue ?? v;
    }
    return out;
  });
}

export async function findSpaceIdFor(email: string): Promise<string> {
  const res = await fetch(`${FIRESTORE}/v1/projects/${PROJECT_ID}/databases/(default)/documents:runQuery`, {
    method: 'POST',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'members', allDescendants: true }],
        where: { fieldFilter: { field: { fieldPath: 'email' }, op: 'EQUAL', value: { stringValue: email } } },
      },
    }),
  });
  const rows = (await res.json()) as { document?: { name: string } }[];
  const name = rows.find((r) => r.document)?.document?.name ?? '';
  return name.split('/spaces/')[1]?.split('/')[0] ?? '';
}

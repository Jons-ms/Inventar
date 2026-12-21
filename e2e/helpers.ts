import { expect, type Locator, type Page } from '@playwright/test';

export const PROJECT_ID = 'demo-inventar';
const AUTH = 'http://127.0.0.1:9099';
const FIRESTORE = 'http://127.0.0.1:8080';

/** Вхід за email-посиланням: емулятор Auth зберігає посилання, дістаємо його через REST. */
export async function signInWithEmailLink(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Увійти без пароля — посиланням на пошту' }).click();
  await page.getByLabel('Електронна пошта').fill(email);
  await page.getByRole('button', { name: 'Надіслати посилання для входу' }).click();
  await expect(page.getByText('Перевірте пошту')).toBeVisible();
  const res = await fetch(`${AUTH}/emulator/v1/projects/${PROJECT_ID}/oobCodes`);
  const data = (await res.json()) as { oobCodes: { email: string; oobLink: string }[] };
  const link = data.oobCodes.filter((c) => c.email === email).at(-1)?.oobLink;
  expect(link, 'посилання для входу в емуляторі').toBeTruthy();
  await page.goto(link!);
}

/** Реєстрація за поштою й паролем з ім'ям/нікнеймом. */
export async function signUpWithPassword(page: Page, name: string, email: string, password = 'secret123'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('radio', { name: 'Реєстрація' }).click();
  await page.getByLabel('Ім’я або нікнейм').fill(name);
  await page.getByLabel('Електронна пошта').fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Створити обліковий запис' }).click();
}

/**
 * Новий простір: стартово лише локація «Дім». Для сценаріїв із переміщенням
 * (withStore) додаємо другу локацію «Склад».
 */
export async function createSpace(page: Page, name = 'Тестовий дім', withStore = true): Promise<void> {
  await expect(page.getByRole('heading', { name: /Вітаємо/ })).toBeVisible();
  await page.getByLabel('Назва простору').fill(name);
  await page.getByRole('button', { name: 'Створити', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Запаси' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Дім/ })).toBeVisible();
  if (withStore) {
    await page.getByRole('button', { name: 'Нова локація' }).click();
    const dialog = page.getByRole('dialog', { name: 'Нова локація' });
    await dialog.getByLabel('Назва', { exact: true }).fill('Склад');
    await dialog.getByRole('button', { name: 'Створити локацію' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: /^Склад/ })).toBeVisible();
    await page.getByRole('button', { name: /^Усі/ }).click();
  }
}

export function uniqueEmail(prefix = 'e2e'): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

export async function openAddItem(page: Page): Promise<void> {
  const fab = page.getByRole('button', { name: 'Додати товар або сканувати' });
  const addButton = page.getByRole('button', { name: 'Додати товар', exact: true }).first();
  // Меню «Додати» ще може доанімовувати закриття, а щойно закрита форма — тримати сторінку
  // під aria-hidden: чекаємо, поки діалогів немає і кнопки знову доступні
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(fab.or(addButton).first()).toBeVisible();
  if (await fab.isVisible()) {
    await fab.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Додати товар' }).click();
  } else {
    await addButton.click();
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
  if (item.unit) await dialog.getByRole('button', { name: item.unit, exact: true }).click();
  await dialog.getByRole('button', { name: 'Додати товар', exact: true }).click();
  await expect(dialog).toBeHidden();
}

/** Розгортає «Більше деталей» у формі товару (ціна, штрихкоди, нотатка, фото), якщо згорнуто. */
export async function openMoreDetails(dialog: Locator): Promise<void> {
  const toggle = dialog.getByRole('button', { name: /^Більше деталей/ });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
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

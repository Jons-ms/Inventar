import { roundQty } from './quantity';

export type StockStatus = 'out' | 'low' | 'ok';
export type ExpiryStatus = 'expired' | 'soon' | 'ok';

export const EXPIRY_SOON_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

interface StockLike {
  quantity: number;
  minimum: number;
}

/** «Закінчився»: quantity === 0 (з урахуванням похибки дробів). */
export function isOut(item: StockLike): boolean {
  return roundQty(item.quantity) === 0;
}

/** «Мало»: minimum > 0 && quantity <= minimum. Товар з мінімумом 0 ніколи не «закінчується». */
export function isLow(item: StockLike): boolean {
  return item.minimum > 0 && roundQty(item.quantity) <= roundQty(item.minimum);
}

/** Взаємовиключний статус для бейджа: закінчився важливіший за «мало». */
export function stockStatus(item: StockLike): StockStatus {
  if (isOut(item)) return 'out';
  if (isLow(item)) return 'low';
  return 'ok';
}

/** Потрапляє в список покупок: «мало» або «закінчився». */
export function needsRestock(item: StockLike): boolean {
  return isOut(item) || isLow(item);
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Скільки календарних днів до кінця терміну (від'ємне — прострочено). */
export function daysUntil(date: Date, now: Date = new Date()): number {
  return Math.round((startOfDay(date) - startOfDay(now)) / DAY_MS);
}

/**
 * Статус терміну придатності. Товар, якого немає (кількість 0), не «псується».
 * expired — термін минув (до вчора включно), soon — сьогодні й наступні N днів.
 */
export function expiryStatus(
  item: { quantity: number; expiresAt?: Date | null },
  now: Date = new Date(),
  soonDays: number = EXPIRY_SOON_DAYS,
): ExpiryStatus | null {
  if (!item.expiresAt || roundQty(item.quantity) === 0) return null;
  const days = daysUntil(item.expiresAt, now);
  if (days < 0) return 'expired';
  if (days <= soonDays) return 'soon';
  return 'ok';
}

/** «Скоро зіпсується» на плитці й у фільтрі: прострочені + ті, що спливають найближчим часом. */
export function isExpiringSoon(
  item: { quantity: number; expiresAt?: Date | null },
  now: Date = new Date(),
  soonDays: number = EXPIRY_SOON_DAYS,
): boolean {
  const status = expiryStatus(item, now, soonDays);
  return status === 'expired' || status === 'soon';
}

import { roundQty } from './quantity';

const LOCALE = 'uk-UA';

const qtyFormatter = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 3, useGrouping: true });

/** 1.5 → «1,5»; 1000 → «1 000». */
export function formatQty(value: number): string {
  return qtyFormatter.format(roundQty(value)).replace(/\u00a0/g, '\u202f');
}

/** Знакова зміна з типографським мінусом: +7, −3. */
export function formatDelta(delta: number): string {
  const rounded = roundQty(delta);
  if (rounded > 0) return `+${formatQty(rounded)}`;
  if (rounded < 0) return `\u2212${formatQty(Math.abs(rounded))}`;
  return '0';
}

const priceFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'UAH',
  maximumFractionDigits: 2,
});

export function formatPrice(value: number): string {
  return priceFormatter.format(value);
}

/** Українська множина: plural(5, ['товар', 'товари', 'товарів']) → «товарів». */
export function plural(count: number, forms: readonly [string, string, string]): string {
  const n = Math.abs(Math.trunc(count));
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (!Number.isInteger(count)) return forms[1];
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

export function countLabel(count: number, forms: readonly [string, string, string]): string {
  return `${count} ${plural(count, forms)}`;
}

const dateFormatter = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' });
const dateYearFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const timeFormatter = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });

export function formatDate(date: Date, now: Date = new Date()): string {
  return date.getFullYear() === now.getFullYear()
    ? dateFormatter.format(date)
    : dateYearFormatter.format(date);
}

export function formatTime(date: Date): string {
  return timeFormatter.format(date);
}

/** Для історії: «щойно», «5 хв тому», «сьогодні, 14:05», «вчора, 09:10», «12 груд., 18:00». */
export function formatRelative(date: Date, now: Date = new Date()): string {
  const diffSec = Math.round((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 45) return 'щойно';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin} хв тому`;
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 86_400_000;
  if (date.getTime() >= startToday) return `сьогодні, ${formatTime(date)}`;
  if (date.getTime() >= startToday - dayMs) return `вчора, ${formatTime(date)}`;
  return `${formatDate(date, now)}, ${formatTime(date)}`;
}

/** Підпис для терміну придатності. */
export function formatExpiry(days: number): string {
  if (days < -1) return `прострочено ${Math.abs(days)} ${plural(Math.abs(days), ['день', 'дні', 'днів'])} тому`;
  if (days === -1) return 'прострочено вчора';
  if (days === 0) return 'спливає сьогодні';
  if (days === 1) return 'спливає завтра';
  return `ще ${days} ${plural(days, ['день', 'дні', 'днів'])}`;
}

/** Дата у форматі для <input type="date"> у локальному часі. */
export function toDateInputValue(date: Date | null | undefined): string {
  if (!date) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromDateInputValue(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
  return Number.isNaN(date.getTime()) ? null : date;
}

import { unitDef } from './units';

/** Точність зберігання кількості: 3 знаки після коми (грами в кілограмах). */
const PRECISION = 1000;
export const MAX_QUANTITY = 1_000_000;

export function roundQty(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value * PRECISION) / PRECISION;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Кількість ніколи не буває від'ємною і не перевищує ліміт. */
export function clampQty(value: number): number {
  return Math.min(MAX_QUANTITY, Math.max(0, roundQty(value)));
}

/** Крок кнопок −/+ для одиниці: шт = 1, кг/л = 0,1, г/мл = 10. */
export function stepFor(unit: string | undefined | null): number {
  return unitDef(unit).step;
}

export function quickDeltas(unit: string | undefined | null): readonly number[] {
  return unitDef(unit).quick;
}

export function isFractionalStep(unit: string | undefined | null): boolean {
  return !Number.isInteger(stepFor(unit));
}

export function applyDelta(current: number, delta: number): number {
  return clampQty(current + delta);
}

/**
 * Перетворює бажану зміну на запис для Firestore.
 * Зазвичай це атомарний increment (не губить одночасні зміни й працює офлайн).
 * Якщо результат дійшов би до нуля або нижче — пишемо точне значення 0,
 * щоб похибки дробів не дали -0.0000001 (правила відхиляють від'ємні значення).
 */
export type QtyWrite = { kind: 'increment'; by: number } | { kind: 'set'; value: number };

export function planQtyWrite(current: number, delta: number): QtyWrite | null {
  const by = roundQty(delta);
  if (by === 0) return null;
  const next = roundQty(current + by);
  if (next <= 0) {
    return current <= 0 ? null : { kind: 'set', value: 0 };
  }
  if (next > MAX_QUANTITY) return { kind: 'set', value: MAX_QUANTITY };
  return { kind: 'increment', by };
}

/** Фактична зміна з урахуванням того, що кількість не може піти нижче нуля. */
export function effectiveDelta(current: number, delta: number): number {
  return roundQty(applyDelta(current, delta) - roundQty(current));
}

/**
 * Розбирає введене користувачем число: «1,5», «1.5», « 2 ».
 * Повертає null для порожнього, нечислового чи від'ємного значення.
 */
export function parseQuantityInput(raw: string): number | null {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (normalized === '' || !/^\d*(\.\d*)?$/.test(normalized) || normalized === '.') return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0 || value > MAX_QUANTITY) return null;
  return roundQty(value);
}

/** Округлює вгору до кратного кроку (скільки купити, щоб вистачило). */
export function ceilToStep(value: number, step: number): number {
  if (value <= 0) return 0;
  if (step <= 0) return roundQty(value);
  return roundQty(Math.ceil(roundQty(value / step) - 1e-9) * step);
}

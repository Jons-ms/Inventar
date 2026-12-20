/** Одиниці виміру, крок кнопок −/+ і швидкі кнопки точного введення. */
export interface UnitDef {
  id: string;
  label: string;
  /** Повна назва для доступності та підказок */
  title: string;
  step: number;
  quick: readonly number[];
}

const PIECES = { step: 1, quick: [-1, 1, 5, 10] } as const;
const FRACTION = { step: 0.1, quick: [-0.1, 0.1, 0.5, 1] } as const;
const SMALL = { step: 10, quick: [-10, 10, 100, 500] } as const;

/** Базові одиниці, які пропонуємо у формах. Будь-яке інше позначення користувач пише сам. */
export const UNITS = [
  { id: 'шт', label: 'шт', title: 'штуки', ...PIECES },
  { id: 'кг', label: 'кг', title: 'кілограми', ...FRACTION },
  { id: 'г', label: 'г', title: 'грами', ...SMALL },
  { id: 'л', label: 'л', title: 'літри', ...FRACTION },
  { id: 'мл', label: 'мл', title: 'мілілітри', ...SMALL },
] as const satisfies readonly UnitDef[];

/** Колишні вбудовані одиниці: лишаємо їм зручний крок, щоб старі товари працювали як раніше. */
const LEGACY: readonly UnitDef[] = [
  { id: 'м', label: 'м', title: 'метри', ...FRACTION },
];

/** Одиниця — короткий текст: базова (шт, кг…) або власна («уп», «пляш», «рулон»). */
export type UnitId = string;

export const UNIT_MAX = 12;
export const BASE_UNIT_IDS: readonly string[] = UNITS.map((u) => u.id);
export const DEFAULT_UNIT: UnitId = 'шт';

export function unitDef(unit: string | undefined | null): UnitDef {
  const id = (unit ?? '').trim();
  return (
    UNITS.find((u) => u.id === id) ??
    LEGACY.find((u) => u.id === id) ?? { id, label: id, title: id, ...PIECES }
  );
}

/** Прибирає зайві пробіли та крапку в кінці: «уп.» → «уп». */
export function cleanUnit(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').replace(/\.$/, '').trim();
}

export function isUnitId(value: unknown): value is UnitId {
  return typeof value === 'string' && cleanUnit(value).length >= 1 && cleanUnit(value).length <= UNIT_MAX;
}

export function normalizeUnit(value: unknown): UnitId {
  return isUnitId(value) ? cleanUnit(value) : DEFAULT_UNIT;
}

/** Власні одиниці, які вже використовуються в товарах (для підказок). */
export function customUnits(used: readonly string[]): string[] {
  return [...new Set(used.map(cleanUnit))].filter((u) => u && !BASE_UNIT_IDS.includes(u)).sort((a, b) => a.localeCompare(b, 'uk'));
}

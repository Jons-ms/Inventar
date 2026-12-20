/** Одиниці виміру, крок кнопок −/+ і швидкі кнопки точного введення. */
export interface UnitDef {
  id: string;
  label: string;
  /** Повна назва для доступності та підказок */
  title: string;
  step: number;
  quick: readonly number[];
}

export const UNITS = [
  { id: 'шт', label: 'шт', title: 'штуки', step: 1, quick: [-1, 1, 5, 10] },
  { id: 'уп', label: 'уп', title: 'упаковки', step: 1, quick: [-1, 1, 5, 10] },
  { id: 'пач', label: 'пач', title: 'пачки', step: 1, quick: [-1, 1, 5, 10] },
  { id: 'бан', label: 'бан', title: 'банки', step: 1, quick: [-1, 1, 5, 10] },
  { id: 'пл', label: 'пл', title: 'пляшки', step: 1, quick: [-1, 1, 5, 10] },
  { id: 'рул', label: 'рул', title: 'рулони', step: 1, quick: [-1, 1, 5, 10] },
  { id: 'кг', label: 'кг', title: 'кілограми', step: 0.1, quick: [-0.1, 0.1, 0.5, 1] },
  { id: 'г', label: 'г', title: 'грами', step: 10, quick: [-10, 10, 100, 500] },
  { id: 'л', label: 'л', title: 'літри', step: 0.1, quick: [-0.1, 0.1, 0.5, 1] },
  { id: 'мл', label: 'мл', title: 'мілілітри', step: 10, quick: [-10, 10, 100, 500] },
  { id: 'м', label: 'м', title: 'метри', step: 0.1, quick: [-0.1, 0.1, 0.5, 1] },
] as const satisfies readonly UnitDef[];

export type UnitId = (typeof UNITS)[number]['id'];

export const UNIT_IDS = UNITS.map((u) => u.id) as UnitId[];

export const DEFAULT_UNIT: UnitId = 'шт';

export function unitDef(unit: string | undefined | null): UnitDef {
  return UNITS.find((u) => u.id === unit) ?? UNITS[0];
}

export function isUnitId(value: unknown): value is UnitId {
  return typeof value === 'string' && (UNIT_IDS as string[]).includes(value);
}

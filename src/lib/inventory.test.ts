import { describe, expect, it } from 'vitest';
import {
  computeStats,
  filterItems,
  findDuplicate,
  locationPath,
  sortItems,
  toNameLower,
} from './inventory';
import type { Item, Location } from './types';

const now = new Date(2026, 11, 19, 12);
let n = 0;
function item(partial: Partial<Item>): Item {
  n++;
  const name = partial.name ?? `Товар ${n}`;
  return {
    id: partial.id ?? `i${n}`,
    name,
    nameLower: toNameLower(name),
    categoryId: 'food',
    locationId: 'home',
    quantity: 5,
    unit: 'шт',
    minimum: 1,
    createdBy: 'u',
    createdAt: null,
    updatedBy: 'u',
    updatedAt: null,
    ...partial,
  };
}

const locations: Location[] = [
  { id: 'home', name: 'Дім', icon: 'home', color: '#000', order: 0 },
  { id: 'kitchen', name: 'Кухня', icon: 'utensils', color: '#000', order: 1, parentId: 'home' },
  { id: 'shelf', name: 'Шафа 2', icon: 'box', color: '#000', order: 2, parentId: 'kitchen' },
  { id: 'store', name: 'Склад', icon: 'warehouse', color: '#000', order: 3 },
];

describe('computeStats', () => {
  it('рахує плитки, ігнорує кошик', () => {
    const stats = computeStats(
      [
        item({ quantity: 0, minimum: 1 }),
        item({ quantity: 1, minimum: 2 }),
        item({ quantity: 3, minimum: 0, expiresAt: new Date(2026, 11, 20) }),
        item({ quantity: 3, deletedAt: new Date() }),
      ],
      now,
    );
    expect(stats).toEqual({ total: 3, low: 1, out: 1, expiring: 1 });
  });
});

describe('filterItems', () => {
  const items = [
    item({ id: 'a', name: 'Рис', locationId: 'home' }),
    item({ id: 'b', name: 'Гречка', locationId: 'store', quantity: 0 }),
    item({ id: 'c', name: 'Сіль', locationId: 'shelf', categoryId: 'spice' }),
  ];
  const ctx = { locations, categories: [], now };
  const base = { locationId: null, categoryIds: [], status: null, query: '' };

  it('вкладка локації включає вкладені', () => {
    expect(filterItems(items, { ...base, locationId: 'home' }, ctx).map((i) => i.id)).toEqual([
      'a',
      'c',
    ]);
  });
  it('пошук іде по всіх локаціях', () => {
    expect(
      filterItems(items, { ...base, locationId: 'home', query: 'греч' }, ctx).map((i) => i.id),
    ).toEqual(['b']);
  });
  it('фільтр за статусом і категорією', () => {
    expect(filterItems(items, { ...base, status: 'out' }, ctx).map((i) => i.id)).toEqual(['b']);
    expect(filterItems(items, { ...base, categoryIds: ['spice'] }, ctx).map((i) => i.id)).toEqual([
      'c',
    ]);
  });
});

describe('sortItems', () => {
  it('за станом: закінчились → мало → норма', () => {
    const list = sortItems(
      [
        item({ id: 'ok', name: 'А', quantity: 9 }),
        item({ id: 'low', name: 'Б', quantity: 1, minimum: 1 }),
        item({ id: 'out', name: 'В', quantity: 0 }),
      ],
      'status',
    );
    expect(list.map((i) => i.id)).toEqual(['out', 'low', 'ok']);
  });
  it('за назвою з українським порядком літер', () => {
    const list = sortItems(
      [item({ name: 'Яблука' }), item({ name: 'Ґудзики' }), item({ name: 'Гречка' })],
      'name',
    );
    expect(list.map((i) => i.name)).toEqual(['Гречка', 'Ґудзики', 'Яблука']);
  });
});

describe('findDuplicate / locationPath', () => {
  it('знаходить дублікат за назвою й одиницею', () => {
    const items = [item({ id: 'x', name: 'Рис  Басматі', locationId: 'home' })];
    expect(findDuplicate(items, { nameLower: 'рис басматі', unit: 'шт' })?.id).toBe('x');
    expect(findDuplicate(items, { nameLower: 'рис басматі', unit: 'кг' })).toBeUndefined();
    expect(
      findDuplicate(items, { nameLower: 'рис басматі', unit: 'шт', locationId: 'store' }),
    ).toBeUndefined();
  });
  it('будує шлях вкладених локацій', () => {
    expect(locationPath(locations, 'shelf')).toBe('Дім → Кухня → Шафа 2');
  });
});

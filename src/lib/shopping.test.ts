import { describe, expect, it } from 'vitest';
import { buildAutoShoppingList, restockGoal, shoppingListText, toBuyQty } from './shopping';
import type { Item } from './types';

function item(partial: Partial<Item>): Item {
  return {
    id: partial.id ?? 'i1',
    name: 'Рис',
    nameLower: 'рис',
    categoryId: 'c',
    locationId: 'l',
    quantity: 0,
    unit: 'шт',
    minimum: 0,
    createdBy: 'u',
    createdAt: null,
    updatedBy: 'u',
    updatedAt: null,
    ...partial,
  };
}

describe('toBuyQty', () => {
  it('докупити = мінімум − залишок', () => {
    expect(toBuyQty(item({ quantity: 1, minimum: 4 }))).toBe(3);
    expect(toBuyQty(item({ quantity: 0, minimum: 2 }))).toBe(2);
  });
  it('якщо є бажаний запас — докупити до нього', () => {
    expect(toBuyQty(item({ quantity: 1, minimum: 2, target: 6 }))).toBe(5);
    expect(restockGoal({ minimum: 2, target: 6 })).toBe(6);
  });
  it('target менший за мінімум не зменшує ціль', () => {
    expect(toBuyQty(item({ quantity: 1, minimum: 4, target: 2 }))).toBe(3);
  });
  it('не від’ємне й округлене до кроку', () => {
    expect(toBuyQty(item({ quantity: 10, minimum: 2 }))).toBe(0);
    expect(toBuyQty(item({ quantity: 0.25, minimum: 1, unit: 'кг' }))).toBe(0.8);
  });
});

describe('buildAutoShoppingList', () => {
  it('бере лише «мало» і «закінчився», спершу закінчені', () => {
    const list = buildAutoShoppingList([
      item({ id: 'a', name: 'Борошно', nameLower: 'борошно', quantity: 1, minimum: 2 }),
      item({ id: 'b', name: 'Сіль', nameLower: 'сіль', quantity: 0, minimum: 1 }),
      item({ id: 'c', name: 'Цукор', nameLower: 'цукор', quantity: 5, minimum: 2 }),
      item({ id: 'd', name: 'Ваза', nameLower: 'ваза', quantity: 0, minimum: 0 }),
      item({ id: 'e', name: 'Олія', quantity: 0, minimum: 1, deletedAt: new Date() }),
    ]);
    expect(list.map((e) => [e.itemId, e.qty, e.status])).toEqual([
      ['b', 1, 'out'],
      ['a', 1, 'low'],
    ]);
  });
  it('закінчений товар без мінімуму, але з target — у списку', () => {
    const list = buildAutoShoppingList([item({ quantity: 0, minimum: 0, target: 3 })]);
    expect(list[0]?.qty).toBe(3);
  });
});

describe('shoppingListText', () => {
  it('формує текст для поширення', () => {
    expect(shoppingListText([{ name: 'Рис', qty: 2, unit: 'кг' }], String)).toBe(
      'Що докупити:\n• Рис — 2 кг',
    );
  });
});

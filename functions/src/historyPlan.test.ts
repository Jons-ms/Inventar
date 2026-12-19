import { describe, expect, it } from 'vitest';
import {
  canMergeQty,
  displayNameFromToken,
  isEmptyGroup,
  mergeQty,
  normalizeInviteCode,
  planHistory,
  type ItemSnapshot,
  type QtyGroup,
} from './historyPlan';

const base: ItemSnapshot = {
  name: 'Рис',
  quantity: 3,
  unit: 'шт',
  minimum: 1,
  categoryId: 'c1',
  locationId: 'home',
  updatedBy: 'u1',
};

describe('planHistory', () => {
  it('створення', () => {
    const plan = planHistory(null, base, 'i1');
    expect(plan?.type).toBe('create');
  });
  it('лише кількість → qty з дельтою, групується', () => {
    const plan = planHistory(base, { ...base, quantity: 10 }, 'i1');
    expect(plan).toMatchObject({ type: 'qty', before: 3, after: 10, delta: 7, groupable: true });
  });
  it('скасування — qty, але не групується', () => {
    const plan = planHistory(
      base,
      { ...base, quantity: 1, op: { id: 'x', kind: 'undo', log: true } },
      'i1',
    );
    expect(plan).toMatchObject({ type: 'qty', groupable: false, source: 'undo' });
  });
  it('лише локація → повне переміщення', () => {
    const plan = planHistory(base, { ...base, locationId: 'store' }, 'i1');
    expect(plan).toMatchObject({
      type: 'move',
      fromLocationId: 'home',
      toLocationId: 'store',
      amount: 3,
      full: true,
    });
  });
  it('часткове переміщення з op', () => {
    const plan = planHistory(
      { ...base, quantity: 10 },
      {
        ...base,
        quantity: 7,
        op: { id: 'm1', kind: 'move', log: true, from: 'home', to: 'store', amount: 3 },
      },
      'i1',
    );
    expect(plan).toMatchObject({ type: 'move', amount: 3, full: false, quantityBefore: 10 });
  });
  it('op з log:false не пишеться (друга половина переміщення)', () => {
    expect(
      planHistory(null, { ...base, op: { id: 'm1', kind: 'move', log: false } }, 'i2'),
    ).toBeNull();
  });
  it('та сама op повторно не вважається новою', () => {
    const op = { id: 'm1', kind: 'move' as const, log: true };
    const plan = planHistory({ ...base, op }, { ...base, quantity: 4, op }, 'i1');
    expect(plan).toMatchObject({ type: 'qty', groupable: true, source: null });
  });
  it('редагування кількох полів → update з лише зміненими полями', () => {
    const plan = planHistory(base, { ...base, name: 'Рис круглий', minimum: 2 }, 'i1');
    expect(plan).toMatchObject({
      type: 'update',
      before: { name: 'Рис', minimum: 1 },
      after: { name: 'Рис круглий', minimum: 2 },
    });
  });
  it('м’яке видалення й відновлення', () => {
    expect(planHistory(base, { ...base, deletedAt: new Date() }, 'i1')?.type).toBe('delete');
    expect(planHistory({ ...base, deletedAt: new Date() }, base, 'i1')?.type).toBe('restore');
  });
  it('остаточне видалення й службові поля не пишуться', () => {
    expect(planHistory(base, null, 'i1')).toBeNull();
    expect(planHistory(base, { ...base, updatedBy: 'u2' }, 'i1')).toBeNull();
  });
  it('порівнює Timestamp за значенням', () => {
    const ts = (ms: number) => ({ toMillis: () => ms });
    expect(planHistory({ ...base, expiresAt: ts(1) }, { ...base, expiresAt: ts(1) }, 'i')).toBeNull();
    expect(planHistory({ ...base, expiresAt: ts(1) }, { ...base, expiresAt: ts(2) }, 'i')?.type).toBe(
      'update',
    );
  });
});

describe('групування за 60 с', () => {
  const group: QtyGroup = {
    type: 'qty',
    uid: 'u1',
    groupable: true,
    before: 3,
    after: 4,
    delta: 1,
    startedAtMs: 1_000,
    lastAtMs: 1_000,
    count: 1,
    eventIds: ['e1'],
  };
  const change = (atMs: number, before: number, after: number, uid = 'u1') => ({
    uid,
    atMs,
    before,
    after,
    delta: after - before,
    eventId: `e${atMs}`,
  });

  it('та сама людина в межах вікна — зливається', () => {
    expect(canMergeQty(group, change(30_000, 4, 5), 60_000)).toBe(true);
  });
  it('інша людина або поза вікном — новий запис', () => {
    expect(canMergeQty(group, change(30_000, 4, 5, 'u2'), 60_000)).toBe(false);
    expect(canMergeQty(group, change(61_000, 4, 5), 60_000)).toBe(false);
    expect(canMergeQty({ ...group, groupable: false }, change(2_000, 4, 5), 60_000)).toBe(false);
    expect(canMergeQty({ ...group, type: 'update' }, change(2_000, 4, 5), 60_000)).toBe(false);
    expect(canMergeQty(null, change(2_000, 4, 5), 60_000)).toBe(false);
  });
  it('«+7, 3 → 10» після семи натискань', () => {
    let g = group;
    for (let i = 1; i < 7; i++) g = mergeQty(g, change(1_000 + i * 200, 3 + i, 4 + i));
    expect(g).toMatchObject({ before: 3, after: 10, delta: 7, count: 7 });
  });
  it('події не по порядку дають правильні «до» і «після»', () => {
    const late = { ...group, before: 5, after: 6, startedAtMs: 3_000, lastAtMs: 3_000 };
    const merged = mergeQty(mergeQty(late, change(1_000, 3, 4)), change(2_000, 4, 5));
    expect(merged).toMatchObject({ before: 3, after: 6, delta: 3, startedAtMs: 1_000 });
  });
  it('+1 і −1 взаємно скасовуються', () => {
    expect(isEmptyGroup(mergeQty(group, change(2_000, 4, 3)))).toBe(true);
  });
});

describe('допоміжне', () => {
  it('ім’я — з облікового запису', () => {
    expect(displayNameFromToken({ name: 'Олена' })).toBe('Олена');
    expect(displayNameFromToken({ email: 'petro@example.com' })).toBe('petro');
    expect(displayNameFromToken({})).toBe('Користувач');
  });
  it('нормалізує код запрошення', () => {
    expect(normalizeInviteCode(' abcd-2345 ')).toBe('ABCD2345');
  });
});

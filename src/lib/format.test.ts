import { describe, expect, it } from 'vitest';
import {
  formatDelta,
  formatExpiry,
  formatQty,
  formatRelative,
  fromDateInputValue,
  plural,
  toDateInputValue,
} from './format';

describe('formatQty', () => {
  it('українська десяткова кома', () => {
    expect(formatQty(1.5)).toBe('1,5');
    expect(formatQty(0.1 + 0.2)).toBe('0,3');
    expect(formatQty(3)).toBe('3');
  });
});

describe('formatDelta', () => {
  it('знак плюс і типографський мінус', () => {
    expect(formatDelta(7)).toBe('+7');
    expect(formatDelta(-3)).toBe('\u22123');
    expect(formatDelta(0)).toBe('0');
  });
});

describe('plural', () => {
  const forms = ['товар', 'товари', 'товарів'] as const;
  it('обирає правильну форму', () => {
    expect(plural(1, forms)).toBe('товар');
    expect(plural(3, forms)).toBe('товари');
    expect(plural(5, forms)).toBe('товарів');
    expect(plural(11, forms)).toBe('товарів');
    expect(plural(21, forms)).toBe('товар');
    expect(plural(1.5, forms)).toBe('товари');
  });
});

describe('formatRelative', () => {
  const now = new Date(2026, 11, 19, 15, 0, 0);
  it('щойно та хвилини', () => {
    expect(formatRelative(new Date(2026, 11, 19, 14, 59, 50), now)).toBe('щойно');
    expect(formatRelative(new Date(2026, 11, 19, 14, 55, 0), now)).toBe('5 хв тому');
  });
  it('сьогодні та вчора', () => {
    expect(formatRelative(new Date(2026, 11, 19, 9, 5), now)).toMatch(/^сьогодні, 09:05$/);
    expect(formatRelative(new Date(2026, 11, 18, 9, 5), now)).toMatch(/^вчора, 09:05$/);
  });
});

describe('formatExpiry', () => {
  it('підписи термінів', () => {
    expect(formatExpiry(0)).toBe('спливає сьогодні');
    expect(formatExpiry(1)).toBe('спливає завтра');
    expect(formatExpiry(5)).toBe('ще 5 днів');
    expect(formatExpiry(-1)).toBe('прострочено вчора');
    expect(formatExpiry(-3)).toBe('прострочено 3 дні тому');
  });
});

describe('date input', () => {
  it('туди й назад у локальному часі', () => {
    const d = fromDateInputValue('2026-12-31');
    expect(d && toDateInputValue(d)).toBe('2026-12-31');
    expect(fromDateInputValue('31.12.2026')).toBeNull();
  });
});

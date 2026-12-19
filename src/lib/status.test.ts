import { describe, expect, it } from 'vitest';
import { daysUntil, expiryStatus, isExpiringSoon, isLow, isOut, stockStatus } from './status';

describe('статуси запасу', () => {
  it('закінчився, коли кількість 0', () => {
    expect(isOut({ quantity: 0, minimum: 2 })).toBe(true);
    expect(stockStatus({ quantity: 0, minimum: 2 })).toBe('out');
  });
  it('мало, коли minimum > 0 і кількість ≤ мінімуму', () => {
    expect(isLow({ quantity: 2, minimum: 2 })).toBe(true);
    expect(isLow({ quantity: 1, minimum: 2 })).toBe(true);
    expect(isLow({ quantity: 3, minimum: 2 })).toBe(false);
    expect(stockStatus({ quantity: 2, minimum: 2 })).toBe('low');
  });
  it('товар з мінімумом 0 ніколи не «закінчується» (не «мало»)', () => {
    expect(isLow({ quantity: 0, minimum: 0 })).toBe(false);
    expect(isLow({ quantity: 1, minimum: 0 })).toBe(false);
    expect(stockStatus({ quantity: 1, minimum: 0 })).toBe('ok');
  });
  it('похибка дробів не заважає визначити нуль', () => {
    expect(isOut({ quantity: 0.3 - 0.1 - 0.2 + 1e-12, minimum: 0 })).toBe(true);
  });
});

describe('терміни придатності', () => {
  const now = new Date(2026, 11, 19, 15, 0);
  it('рахує календарні дні', () => {
    expect(daysUntil(new Date(2026, 11, 20, 1, 0), now)).toBe(1);
    expect(daysUntil(new Date(2026, 11, 19, 23, 0), now)).toBe(0);
    expect(daysUntil(new Date(2026, 11, 18, 23, 0), now)).toBe(-1);
  });
  it('визначає прострочені, скоро і нормальні', () => {
    expect(expiryStatus({ quantity: 1, expiresAt: new Date(2026, 11, 18) }, now)).toBe('expired');
    expect(expiryStatus({ quantity: 1, expiresAt: new Date(2026, 11, 19) }, now)).toBe('soon');
    expect(expiryStatus({ quantity: 1, expiresAt: new Date(2026, 11, 26) }, now)).toBe('soon');
    expect(expiryStatus({ quantity: 1, expiresAt: new Date(2026, 11, 27) }, now)).toBe('ok');
    expect(expiryStatus({ quantity: 1, expiresAt: null }, now)).toBeNull();
  });
  it('товар, якого немає, не псується', () => {
    expect(isExpiringSoon({ quantity: 0, expiresAt: new Date(2026, 11, 18) }, now)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { becameOutOfStock, isDeadTokenError, outOfStockMessage } from './notifyPlan';

describe('becameOutOfStock', () => {
  it('спрацьовує, коли кількість стала 0', () => {
    expect(becameOutOfStock({ name: 'Рис', quantity: 1 }, { name: 'Рис', quantity: 0 })).toBe(true);
    expect(becameOutOfStock({ name: 'Рис', quantity: 0.1 }, { name: 'Рис', quantity: 1e-12 })).toBe(true);
  });
  it('не спрацьовує на створення, видалення та інші зміни', () => {
    expect(becameOutOfStock(null, { name: 'Рис', quantity: 0 })).toBe(false);
    expect(becameOutOfStock({ name: 'Рис', quantity: 0 }, { name: 'Рис', quantity: 0 })).toBe(false);
    expect(becameOutOfStock({ name: 'Рис', quantity: 2 }, { name: 'Рис', quantity: 1 })).toBe(false);
    expect(becameOutOfStock({ name: 'Рис', quantity: 2 }, { name: 'Рис', quantity: 0, deletedAt: new Date() })).toBe(false);
    expect(becameOutOfStock({ name: 'Рис', quantity: 2 }, null)).toBe(false);
  });
  it('текст і мертві токени', () => {
    expect(outOfStockMessage('Рис', 'Склад', 'Олена').body).toBe('«Рис» закінчився у «Склад» · Олена');
    expect(isDeadTokenError('messaging/registration-token-not-registered')).toBe(true);
    expect(isDeadTokenError('messaging/internal-error')).toBe(false);
  });
});

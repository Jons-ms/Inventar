import { describe, expect, it } from 'vitest';
import {
  applyDelta,
  ceilToStep,
  clampQty,
  effectiveDelta,
  isFractionalStep,
  parseQuantityInput,
  planQtyWrite,
  quickDeltas,
  roundQty,
  stepFor,
} from './quantity';

describe('stepFor', () => {
  it('дає крок 1 для штук і 0,1 для кг/л', () => {
    expect(stepFor('шт')).toBe(1);
    expect(stepFor('кг')).toBe(0.1);
    expect(stepFor('л')).toBe(0.1);
    expect(stepFor('г')).toBe(10);
  });
  it('невідома одиниця — як штуки', () => {
    expect(stepFor('xyz')).toBe(1);
    expect(stepFor(undefined)).toBe(1);
  });
  it('визначає дробовий крок', () => {
    expect(isFractionalStep('кг')).toBe(true);
    expect(isFractionalStep('шт')).toBe(false);
  });
  it('швидкі кнопки для штук: −1, +1, +5, +10', () => {
    expect(quickDeltas('шт')).toEqual([-1, 1, 5, 10]);
  });
});

describe('roundQty / clampQty / applyDelta', () => {
  it('прибирає похибку дробів', () => {
    expect(roundQty(0.1 + 0.2)).toBe(0.3);
    expect(roundQty(0.3 - 0.1 - 0.2)).toBe(0);
    expect(Object.is(roundQty(-0.0000001), 0)).toBe(true);
  });
  it('не дає піти нижче нуля', () => {
    expect(clampQty(-5)).toBe(0);
    expect(applyDelta(2, -5)).toBe(0);
    expect(applyDelta(0.3, -0.1)).toBe(0.2);
  });
  it('рахує фактичну зміну', () => {
    expect(effectiveDelta(2, -5)).toBe(-2);
    expect(effectiveDelta(2, 3)).toBe(3);
  });
});

describe('planQtyWrite', () => {
  it('звичайна зміна — атомарний increment', () => {
    expect(planQtyWrite(3, 1)).toEqual({ kind: 'increment', by: 1 });
    expect(planQtyWrite(3, -2)).toEqual({ kind: 'increment', by: -2 });
  });
  it('до нуля і нижче — точне значення 0', () => {
    expect(planQtyWrite(1, -1)).toEqual({ kind: 'set', value: 0 });
    expect(planQtyWrite(0.3, -0.1 - 0.2)).toEqual({ kind: 'set', value: 0 });
    expect(planQtyWrite(2, -10)).toEqual({ kind: 'set', value: 0 });
  });
  it('нічого не пише, якщо змін немає', () => {
    expect(planQtyWrite(0, -1)).toBeNull();
    expect(planQtyWrite(5, 0)).toBeNull();
  });
});

describe('parseQuantityInput', () => {
  it('приймає кому й крапку', () => {
    expect(parseQuantityInput('1,5')).toBe(1.5);
    expect(parseQuantityInput(' 2.25 ')).toBe(2.25);
    expect(parseQuantityInput('10')).toBe(10);
    expect(parseQuantityInput('0')).toBe(0);
  });
  it('відхиляє від’ємні, порожні й нечислові', () => {
    expect(parseQuantityInput('-1')).toBeNull();
    expect(parseQuantityInput('')).toBeNull();
    expect(parseQuantityInput('abc')).toBeNull();
    expect(parseQuantityInput('1,2,3')).toBeNull();
    expect(parseQuantityInput('.')).toBeNull();
  });
});

describe('ceilToStep', () => {
  it('округлює вгору до кроку', () => {
    expect(ceilToStep(2.3, 1)).toBe(3);
    expect(ceilToStep(2, 1)).toBe(2);
    expect(ceilToStep(0.25, 0.1)).toBe(0.3);
    expect(ceilToStep(0.3, 0.1)).toBe(0.3);
    expect(ceilToStep(-1, 1)).toBe(0);
  });
});

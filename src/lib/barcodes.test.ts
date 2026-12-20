import { describe, expect, it } from 'vitest';
import { hasBarcode, joinBarcodes, MAX_BARCODES, mergeBarcodes, parseBarcodes } from './barcodes';

describe('кілька штрихкодів', () => {
  it('розбирає рядок, прибирає повтори й порожні', () => {
    expect(parseBarcodes(' 482001 , 590002;482001\n  ')).toEqual(['482001', '590002']);
    expect(parseBarcodes(null)).toEqual([]);
    expect(parseBarcodes('')).toEqual([]);
  });
  it('старий товар з одним кодом працює як раніше', () => {
    expect(parseBarcodes('4820000123457')).toEqual(['4820000123457']);
    expect(hasBarcode('4820000123457', '4820000123457')).toBe(true);
  });
  it('шукає код серед кількох', () => {
    expect(hasBarcode('111 222 333', '222')).toBe(true);
    expect(hasBarcode('111 222 333', '22')).toBe(false);
    expect(hasBarcode('111', ' ')).toBe(false);
  });
  it('зберігає списком через пробіл або null', () => {
    expect(joinBarcodes(['1', '2', '1'])).toBe('1 2');
    expect(joinBarcodes([])).toBeNull();
  });
  it('об’єднує коди двох товарів', () => {
    expect(mergeBarcodes('1 2', '2 3')).toBe('1 2 3');
    expect(mergeBarcodes(null, null)).toBeNull();
  });
  it('обмежує кількість і довжину', () => {
    const many = Array.from({ length: 30 }, (_, i) => String(i)).join(' ');
    expect(parseBarcodes(many)).toHaveLength(MAX_BARCODES);
    expect(parseBarcodes('x'.repeat(65))).toEqual([]);
  });
});

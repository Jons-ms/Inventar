import { describe, expect, it } from 'vitest';
import { editDistance, fuzzyScore, fuzzySearch, normalizeText } from './search';

describe('normalizeText', () => {
  it('ігнорує регістр, апострофи й діакритику', () => {
    expect(normalizeText('Пам’ять')).toBe('память');
    expect(normalizeText('ЇЖАК')).toBe('іжак');
    expect(normalizeText('Йогурт')).toBe('иогурт');
  });
});

describe('editDistance', () => {
  it('рахує одруківки й перестановки', () => {
    expect(editDistance('рис', 'рис')).toBe(0);
    expect(editDistance('гречка', 'грчека')).toBe(1);
    expect(editDistance('макарони', 'макорони')).toBe(1);
    expect(editDistance('abc', 'xyzabc', 2)).toBe(3);
  });
});

describe('fuzzyScore', () => {
  it('точний збіг і префікс', () => {
    expect(fuzzyScore('рис', 'Рис басматі')).toBe(1);
    expect(fuzzyScore('гре', 'Гречка')).toBeGreaterThan(0);
    expect(fuzzyScore('греч', 'Гречка')).toBeGreaterThan(0.8);
  });
  it('допускає одруківку', () => {
    expect(fuzzyScore('макорони', 'Макарони')).toBeGreaterThan(0);
    expect(fuzzyScore('огірки', 'Огирки мариновані')).toBeGreaterThan(0);
  });
  it('усі слова мають знайтися', () => {
    expect(fuzzyScore('рис чорний', 'Рис басматі')).toBe(0);
    expect(fuzzyScore('чай', 'Кава мелена')).toBe(0);
  });
});

describe('fuzzySearch', () => {
  const list = [{ name: 'Гречка' }, { name: 'Рис' }, { name: 'Рисове борошно' }];
  it('сортує за релевантністю', () => {
    expect(fuzzySearch(list, 'рис', (i) => [i.name]).map((i) => i.name)).toEqual([
      'Рис',
      'Рисове борошно',
    ]);
  });
  it('порожній запит повертає все', () => {
    expect(fuzzySearch(list, '  ', (i) => [i.name])).toHaveLength(3);
  });
});

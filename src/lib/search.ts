/**
 * Нечіткий пошук для українських назв: без урахування регістру, апострофів,
 * діакритики (й→и, ї→і, ё→е) і з допуском на 1–2 одруківки.
 */
export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'ʼ`"«»]/g, '')
    .replace(/ё/g, 'е')
    .replace(/ґ/g, 'г')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function tokens(value: string): string[] {
  const normalized = normalizeText(value);
  return normalized ? normalized.split(' ') : [];
}

/** Обмежена відстань Дамерау–Левенштейна (оптимальне вирівнювання рядків). */
export function editDistance(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i++) d[i]![0] = i;
  for (let j = 0; j < cols; j++) d[0]![j] = j;
  for (let i = 1; i < rows; i++) {
    let rowMin = Infinity;
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, d[i - 2]![j - 2]! + 1);
      }
      d[i]![j] = value;
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > max) return max + 1;
  }
  return d[rows - 1]![cols - 1]!;
}

function allowedTypos(length: number): number {
  if (length <= 3) return 0;
  if (length <= 6) return 1;
  return 2;
}

function isSubsequence(needle: string, haystack: string): boolean {
  let i = 0;
  for (const ch of haystack) {
    if (ch === needle[i]) i++;
    if (i === needle.length) return true;
  }
  return needle.length === 0;
}

/** Оцінка збігу одного слова запиту з набором слів тексту (0 — не збігається). */
function tokenScore(queryToken: string, words: readonly string[], joined: string): number {
  let best = 0;
  for (const word of words) {
    if (word === queryToken) return 1;
    if (word.startsWith(queryToken)) best = Math.max(best, 0.9);
    else if (word.includes(queryToken)) best = Math.max(best, 0.7);
    else {
      const typos = allowedTypos(queryToken.length);
      if (typos > 0) {
        const prefix = word.slice(0, queryToken.length);
        const dist = Math.min(
          editDistance(queryToken, prefix, typos),
          editDistance(queryToken, word, typos),
        );
        if (dist <= typos) best = Math.max(best, 0.6 - dist * 0.1);
      }
    }
  }
  if (best === 0 && queryToken.length >= 3 && joined.includes(queryToken)) best = 0.5;
  if (best === 0 && queryToken.length >= 3 && isSubsequence(queryToken, joined.replace(/ /g, ''))) {
    best = 0.25;
  }
  return best;
}

/** Оцінка 0..1: кожне слово запиту має знайтися в тексті. */
export function fuzzyScore(query: string, text: string): number {
  const qTokens = tokens(query);
  if (qTokens.length === 0) return 1;
  const words = tokens(text);
  if (words.length === 0) return 0;
  const joined = words.join(' ');
  let total = 0;
  for (const qt of qTokens) {
    const s = tokenScore(qt, words, joined);
    if (s === 0) return 0;
    total += s;
  }
  return total / qTokens.length;
}

/** Фільтрує й сортує за релевантністю. Найкращий збіг — з будь-якого з полів. */
export function fuzzySearch<T>(
  list: readonly T[],
  query: string,
  fields: (entry: T) => readonly (string | null | undefined)[],
): T[] {
  if (!normalizeText(query)) return [...list];
  const scored: { entry: T; score: number }[] = [];
  for (const entry of list) {
    let score = 0;
    for (const [index, field] of fields(entry).entries()) {
      if (!field) continue;
      const weight = index === 0 ? 1 : 0.8;
      score = Math.max(score, fuzzyScore(query, field) * weight);
    }
    if (score > 0) scored.push({ entry, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((s) => s.entry);
}

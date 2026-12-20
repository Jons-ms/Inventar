/**
 * Кілька штрихкодів в одного товару (та сама гречка від різних брендів).
 * Зберігаються в полі `barcode` одним рядком через пробіл — так сумісно зі старими
 * товарами, історією й резервними копіями, де штрихкод був один.
 */
export const MAX_BARCODES = 20;
export const MAX_BARCODE_LEN = 64;

/** Рядок → список кодів без повторів (роздільники: пробіли, коми, крапки з комою). */
export function parseBarcodes(value: string | null | undefined): string[] {
  if (!value) return [];
  const out: string[] = [];
  for (const raw of value.split(/[\s,;]+/)) {
    const code = raw.trim();
    if (code && code.length <= MAX_BARCODE_LEN && !out.includes(code)) out.push(code);
  }
  return out.slice(0, MAX_BARCODES);
}

/** Список → рядок для збереження (або null, якщо кодів немає). */
export function joinBarcodes(codes: readonly string[]): string | null {
  const list = parseBarcodes(codes.join(' '));
  return list.length ? list.join(' ') : null;
}

export function hasBarcode(value: string | null | undefined, code: string): boolean {
  const needle = code.trim();
  return Boolean(needle) && parseBarcodes(value).includes(needle);
}

/** Об'єднання кодів двох товарів без повторів. */
export function mergeBarcodes(a: string | null | undefined, b: string | null | undefined): string | null {
  return joinBarcodes([...parseBarcodes(a), ...parseBarcodes(b)]);
}

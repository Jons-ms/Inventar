/** Коротка вібрація на −/+ (якщо пристрій підтримує). */
export function tick(pattern: number | number[] = 8): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
  } catch {
    // деякі браузери кидають виняток без жесту користувача — ігноруємо
  }
}

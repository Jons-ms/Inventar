type ClassValue = string | false | null | undefined | 0;

/** Мінімальний аналог clsx: склеює класи, пропускаючи порожні. */
export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(' ');
}

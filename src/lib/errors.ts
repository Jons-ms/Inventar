const MESSAGES: Record<string, string> = {
  'permission-denied': 'Недостатньо прав для цієї дії.',
  'unauthenticated': 'Сесія завершилась. Увійдіть знову.',
  'unavailable': 'Сервер недоступний. Перевірте з’єднання з мережею.',
  'deadline-exceeded': 'Сервер довго не відповідає. Спробуйте ще раз.',
  'not-found': 'Не знайдено.',
  'already-exists': 'Такий запис уже існує.',
  'resource-exhausted': 'Забагато запитів. Спробуйте трохи пізніше.',
  'failed-precondition': 'Дію зараз неможливо виконати.',
  'invalid-argument': 'Некоректні дані.',
  'internal': 'Внутрішня помилка сервера.',
  'auth/popup-closed-by-user': 'Вікно входу закрито.',
  'auth/cancelled-popup-request': 'Вікно входу закрито.',
  'auth/popup-blocked': 'Браузер заблокував вікно входу.',
  'auth/network-request-failed': 'Немає з’єднання з мережею.',
  'auth/invalid-email': 'Некоректна адреса пошти.',
  'auth/invalid-action-code': 'Посилання для входу недійсне або вже використане.',
  'auth/expired-action-code': 'Термін дії посилання минув. Надішліть нове.',
  'auth/too-many-requests': 'Забагато спроб. Спробуйте пізніше.',
  'auth/unauthorized-domain': 'Цей домен не дозволено в налаштуваннях Firebase Auth.',
  'storage/unauthorized': 'Недостатньо прав для завантаження фото.',
  'storage/canceled': 'Завантаження скасовано.',
};

interface CodedError {
  code?: string;
  message?: string;
}

/** Людське повідомлення українською для помилок Firebase. */
export function errorMessage(error: unknown, fallback = 'Щось пішло не так.'): string {
  const err = error as CodedError | null;
  const code = err?.code?.replace(/^functions\//, '').replace(/^firestore\//, '');
  if (code && MESSAGES[code]) {
    // Повідомлення Cloud Functions уже українською — показуємо їх як є.
    if (err?.code?.startsWith('functions/') && err.message && /[а-яіїєґ]/i.test(err.message)) {
      return err.message;
    }
    return MESSAGES[code];
  }
  if (err?.message && /[а-яіїєґ]/i.test(err.message)) return err.message;
  return fallback;
}

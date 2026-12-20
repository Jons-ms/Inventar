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
  'auth/invalid-credential': 'Неправильна пошта або пароль.',
  'auth/wrong-password': 'Неправильна пошта або пароль.',
  'auth/user-not-found': 'Користувача з такою поштою не знайдено. Зареєструйтеся.',
  'auth/email-already-in-use': 'Ця пошта вже зареєстрована. Увійдіть або відновіть пароль.',
  'auth/weak-password': 'Пароль заслабкий — щонайменше 6 символів.',
  'auth/missing-password': 'Введіть пароль.',
  'auth/user-disabled': 'Цей обліковий запис вимкнено.',
  'auth/requires-recent-login': 'Увійдіть знову, щоб виконати цю дію.',
  'auth/invalid-action-code': 'Посилання для входу недійсне або вже використане.',
  'auth/expired-action-code': 'Термін дії посилання минув. Надішліть нове.',
  'auth/too-many-requests': 'Забагато спроб. Спробуйте пізніше.',
  'auth/quota-exceeded':
    'Вичерпано денний ліміт листів (5 на добу на безкоштовному плані). Спробуйте завтра або увійдіть через Google.',
  'auth/operation-not-allowed': 'Цей спосіб входу вимкнено в налаштуваннях Firebase Authentication.',
  'auth/missing-continue-uri': 'Помилка налаштування посилання для входу.',
  'auth/unauthorized-domain': 'Цей домен не дозволено в налаштуваннях Firebase Auth.',
};

interface CodedError {
  code?: string;
  message?: string;
}

/** Людське повідомлення українською для помилок Firebase. */
export function errorMessage(error: unknown, fallback = 'Щось пішло не так.'): string {
  const err = error as CodedError | null;
  const code = err?.code?.replace(/^firestore\//, '');
  if (code && MESSAGES[code]) return MESSAGES[code];
  if (err?.message && /[а-яіїєґ]/i.test(err.message)) return err.message;
  // Показуємо код, щоб було зрозуміло, що саме сталося
  return err?.code ? `${fallback} (${err.code})` : fallback;
}

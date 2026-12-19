/** Регіон функцій. Має збігатися з VITE_FIREBASE_FUNCTIONS_REGION у клієнті. */
export const REGION = 'europe-central2';

/** Дрібні зміни кількості однієї людини по одному товару в цьому вікні стають одним записом. */
export const HISTORY_GROUP_WINDOW_MS = 60_000;

/** Скільки днів товар лежить у кошику до остаточного видалення. */
export const TRASH_RETENTION_DAYS = 30;

export const INVITE_CODE_PATTERN = /^[A-Z0-9]{8}$/;

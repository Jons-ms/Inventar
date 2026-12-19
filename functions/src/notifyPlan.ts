/** Чиста логіка сповіщень: коли товар «закінчився» і що написати. */
interface StockSnapshot {
  name: string;
  quantity: number;
  deletedAt?: unknown;
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** Кількість щойно стала 0 (не видалення в кошик і не створення з нулем). */
export function becameOutOfStock(before: StockSnapshot | null, after: StockSnapshot | null): boolean {
  if (!before || !after) return false;
  if (after.deletedAt || before.deletedAt) return false;
  return round(before.quantity) > 0 && round(after.quantity) === 0;
}

export function outOfStockMessage(itemName: string, locationName: string, userName: string) {
  return {
    title: 'Закінчився товар',
    body: `«${itemName}» закінчився${locationName ? ` у «${locationName}»` : ''} · ${userName}`,
  };
}

/** Коди FCM, після яких токен треба видалити. */
export function isDeadTokenError(code: string | undefined): boolean {
  return (
    code === 'messaging/registration-token-not-registered' ||
    code === 'messaging/invalid-registration-token' ||
    code === 'messaging/invalid-argument'
  );
}

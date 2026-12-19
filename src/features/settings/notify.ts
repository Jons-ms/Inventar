import { toast } from 'sonner';

/**
 * Сповіщення «товар закінчився» без сервера (безкоштовний план): застосунок стежить
 * за змінами в реальному часі й показує тост і системне сповіщення, поки він відкритий
 * (у т. ч. у фоновій вкладці чи встановленому PWA).
 */
const KEY = 'inventar.notify';

export type NotifyAvailability = 'ok' | 'unsupported' | 'denied';

export function notifyAvailability(): NotifyAvailability {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}

export function notifyEnabled(): boolean {
  return localStorage.getItem(KEY) === '1' && notifyAvailability() === 'ok' && Notification.permission === 'granted';
}

export async function enableNotify(): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Дозвіл на сповіщення не надано.');
  localStorage.setItem(KEY, '1');
}

export function disableNotify(): void {
  localStorage.removeItem(KEY);
}

async function showSystem(title: string, body: string, tag: string): Promise<void> {
  const options: NotificationOptions = { body, tag, icon: '/pwa-192x192.png', badge: '/pwa-64x64.png', lang: 'uk' };
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
  if (reg) await reg.showNotification(title, options);
  else new Notification(title, options);
}

export function announceOutOfStock(itemName: string, locationName: string, byName: string, itemId: string): void {
  const body = `«${itemName}» закінчився${locationName ? ` у «${locationName}»` : ''} · ${byName}`;
  toast.warning('Закінчився товар', { description: body });
  if (notifyEnabled()) void showSystem('Закінчився товар', body, `out-${itemId}`).catch(() => undefined);
}

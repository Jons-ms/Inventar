import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging';
import { requireUser } from '@/features/auth/authStore';
import { useEmulators, vapidKey } from '@/lib/env';
import { app, db } from '@/lib/firebase';

const KEY = 'inventar.pushToken';
const SW_SCOPE = '/push/';

export type PushAvailability = 'ok' | 'unsupported' | 'not-configured' | 'emulator' | 'denied';

export async function pushAvailability(): Promise<PushAvailability> {
  if (useEmulators) return 'emulator';
  if (!vapidKey) return 'not-configured';
  if (!('Notification' in window) || !(await isSupported().catch(() => false))) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}

export function pushEnabled(): boolean {
  return Boolean(localStorage.getItem(KEY));
}

/** Вмикає сповіщення «товар закінчився» на цьому пристрої. */
export async function enablePush(): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Дозвіл на сповіщення не надано.');
  const registration = await navigator.serviceWorker.register('/push-sw.js', { scope: SW_SCOPE });
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: registration });
  if (!token) throw new Error('Не вдалося отримати токен сповіщень.');
  await setDoc(doc(db, 'users', requireUser().uid, 'devices', token), {
    token,
    createdAt: serverTimestamp(),
    userAgent: navigator.userAgent.slice(0, 500),
  });
  localStorage.setItem(KEY, token);
}

export async function disablePush(): Promise<void> {
  const token = localStorage.getItem(KEY);
  localStorage.removeItem(KEY);
  if (!token) return;
  await deleteDoc(doc(db, 'users', requireUser().uid, 'devices', token)).catch(() => undefined);
  await deleteToken(getMessaging(app)).catch(() => undefined);
}

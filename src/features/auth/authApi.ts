import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { emulatorHost, firebaseConfig, useEmulators } from '@/lib/env';

const EMAIL_KEY = 'inventar.emailForSignIn';
const NEXT_KEY = 'inventar.nextAfterSignIn';

export function rememberNext(next: string | null): void {
  if (next && next.startsWith('/')) sessionStorage.setItem(NEXT_KEY, next);
}

export function takeNext(): string {
  const next = sessionStorage.getItem(NEXT_KEY) ?? localStorage.getItem(NEXT_KEY);
  sessionStorage.removeItem(NEXT_KEY);
  localStorage.removeItem(NEXT_KEY);
  return next && next.startsWith('/') ? next : '/';
}

export async function signInWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    const code = (err as { code?: string }).code;
    // У встановленому PWA на iOS спливаючі вікна часто блокуються — переходимо на redirect
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider);
      return;
    }
    throw err;
  }
}

export const NAME_MIN = 2;
export const NAME_MAX = 40;

/** Нікнейм або ім'я: обрізаємо пробіли, згортаємо повтори. */
export function cleanName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function nameError(raw: string): string | null {
  const name = cleanName(raw);
  if (name.length < NAME_MIN) return `Ім'я має містити щонайменше ${NAME_MIN} символи`;
  if (name.length > NAME_MAX) return `Ім'я задовге (до ${NAME_MAX} символів)`;
  return null;
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

/** Реєстрація за поштою й паролем з одразу заданим ім'ям/нікнеймом. */
export async function registerWithPassword(name: string, email: string, password: string): Promise<void> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: cleanName(name) });
  // Оновлюємо токен, щоб ім'я потрапило в нього (його перевіряють правила Firestore)
  await cred.user.getIdToken(true);
}

export async function resetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim(), { url: `${window.location.origin}/login` });
}

/** Змінити власне ім'я/нікнейм (displayName) і оновити токен. */
export async function setOwnName(name: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Спершу увійдіть.');
  await updateProfile(user, { displayName: cleanName(name) });
  await user.getIdToken(true);
}

export async function sendEmailLink(email: string): Promise<void> {
  const next = sessionStorage.getItem(NEXT_KEY);
  if (next) localStorage.setItem(NEXT_KEY, next);
  await sendSignInLinkToEmail(auth, email, {
    url: `${window.location.origin}/auth/finish`,
    handleCodeInApp: true,
  });
  localStorage.setItem(EMAIL_KEY, email);
}

export function isEmailLink(href: string): boolean {
  return isSignInWithEmailLink(auth, href);
}

export function storedEmail(): string | null {
  return localStorage.getItem(EMAIL_KEY);
}

/**
 * Посилання, скопійоване з листа: прибирає HTML-екранування (&amp;) і обгортки
 * поштових клієнтів (google.com/url?q=…), щоб Firebase розпізнав параметри входу.
 */
export function normalizePastedLink(raw: string): string | null {
  let link = raw.trim().replace(/&amp;/g, '&');
  for (let i = 0; i < 3; i++) {
    try {
      const url = new URL(link);
      const inner = url.searchParams.get('q') ?? url.searchParams.get('url') ?? url.searchParams.get('link');
      if (!url.searchParams.get('oobCode') && inner && /^https?:\/\//.test(inner)) {
        link = inner;
        continue;
      }
      return url.searchParams.get('oobCode') ? url.toString() : null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function completeEmailLink(email: string, href: string): Promise<void> {
  await signInWithEmailLink(auth, email, href);
  localStorage.removeItem(EMAIL_KEY);
}

/**
 * Лише для локальних емуляторів: емулятор Auth не надсилає листів, а зберігає
 * посилання — дістаємо останнє для цієї адреси, щоб увійти в один клік.
 */
export async function emulatorSignInLink(email: string): Promise<string | null> {
  if (!useEmulators) return null;
  const res = await fetch(
    `http://${emulatorHost}:9099/emulator/v1/projects/${firebaseConfig.projectId}/oobCodes`,
  );
  const data = (await res.json()) as { oobCodes?: { email: string; requestType: string; oobLink: string }[] };
  const codes = (data.oobCodes ?? []).filter((c) => c.email === email && c.requestType === 'EMAIL_SIGNIN');
  return codes.at(-1)?.oobLink ?? null;
}

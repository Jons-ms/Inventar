import { onIdTokenChanged, signOut as fbSignOut, type User } from 'firebase/auth';
import { create } from 'zustand';
import { auth } from '@/lib/firebase';

export interface AuthUser {
  uid: string;
  name: string;
  email: string | null;
  photoUrl: string | null;
  /** displayName як у токені (для перевірки імені правилами) */
  rawName: string | null;
}

interface AuthState {
  status: 'loading' | 'signedIn' | 'signedOut';
  user: AuthUser | null;
}

/** Ім'я — нікнейм користувача (displayName), або з облікового запису Google, або з пошти. */
export function displayName(user: Pick<User, 'displayName' | 'email'>): string {
  if (user.displayName?.trim()) return user.displayName.trim();
  if (user.email) return user.email.split('@')[0] ?? 'Користувач';
  return 'Користувач';
}

export const useAuth = create<AuthState>(() => ({ status: 'loading', user: null }));

let started = false;
export function startAuthListener(): void {
  if (started) return;
  started = true;
  // onIdTokenChanged спрацьовує і після оновлення токена — так підхоплюємо нове ім'я
  onIdTokenChanged(auth, (user) => {
    useAuth.setState(
      user
        ? {
            status: 'signedIn',
            user: {
              uid: user.uid,
              name: displayName(user),
              email: user.email,
              photoUrl: user.photoURL,
              rawName: user.displayName,
            },
          }
        : { status: 'signedOut', user: null },
    );
  });
}

export async function signOut(): Promise<void> {
  await fbSignOut(auth);
}

export function requireUser(): AuthUser {
  const user = useAuth.getState().user;
  if (!user) throw new Error('Not signed in');
  return user;
}

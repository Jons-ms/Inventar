import { useEffect, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/features/auth/authStore';
import { Logo } from '@/features/auth/Logo';
import { useSpaces, watchSpaces } from '@/features/spaces/spacesStore';
import { useOnline } from '@/hooks/useOnline';

export function Splash({ text }: { text?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4" role="status" aria-label="Завантаження">
      <Logo size={64} className="animate-shimmer" />
      {text ? <p className="max-w-xs text-center text-sm text-muted">{text}</p> : null}
    </div>
  );
}

/** Без входу дані недоступні: перенаправляємо на /login з поверненням назад. */
export function RequireAuth() {
  const status = useAuth((s) => s.status);
  const uid = useAuth((s) => s.user?.uid);
  const location = useLocation();
  useEffect(() => {
    if (uid) return watchSpaces(uid);
  }, [uid]);
  if (status === 'loading') return <Splash />;
  if (status === 'signedOut') {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} replace />;
  }
  return <Outlet />;
}

/** Потрібен простір: інакше — онбординг (створити / приєднатися). */
export function RequireSpace() {
  const status = useSpaces((s) => s.status);
  const count = useSpaces((s) => s.memberships.length);
  const current = useSpaces((s) => s.currentSpaceId);
  const online = useOnline();
  if (status !== 'ready' && count === 0) {
    return <Splash text={online ? undefined : 'Немає мережі. Дані з’являться, щойно буде з’єднання.'} />;
  }
  if (count === 0 || !current) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

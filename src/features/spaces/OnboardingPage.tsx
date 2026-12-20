import { Home, LogIn } from 'lucide-react';
import { useState } from 'react';
import { Navigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/features/auth/Logo';
import { NameForm } from '@/features/auth/NameForm';
import { signOut, useAuth } from '@/features/auth/authStore';
import { SpaceForm } from '@/features/settings/SpacesSection';
import { cn } from '@/lib/cn';
import { useSpaces } from './spacesStore';

/** Після першого входу: створити простір або приєднатися за кодом. */
export function OnboardingPage() {
  const name = useAuth((s) => s.user?.name);
  const { status, memberships } = useSpaces();
  const [mode, setMode] = useState<'create' | 'join'>('create');
  if (status === 'ready' && memberships.length > 0) return <Navigate to="/" replace />;

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="w-full max-w-md animate-fade-in">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo size={56} className="mb-3" />
          <h1 className="text-2xl font-bold tracking-tight">Вітаємо{name ? `, ${name}` : ''}!</h1>
          <p className="mt-2 text-[15px] text-muted">
            Простір — це спільні запаси сім’ї чи команди. Створіть свій або приєднайтеся до наявного за кодом запрошення.
          </p>
        </div>
        <details className="mb-4 rounded-[var(--radius-sheet)] border border-border bg-surface px-5 py-3 shadow-card">
          <summary className="cursor-pointer py-1 text-[15px] font-medium">
            Ваше ім’я: <b>{name}</b> <span className="text-sm font-normal text-accent-text">· змінити</span>
          </summary>
          <div className="pt-3 pb-1">
            <NameForm compact />
          </div>
        </details>
        <div className="mb-4 grid grid-cols-2 gap-2" role="tablist" aria-label="Спосіб початку">
          {(
            [
              { key: 'create', label: 'Створити простір', icon: <Home aria-hidden className="size-6" /> },
              { key: 'join', label: 'Маю код', icon: <LogIn aria-hidden className="size-6" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={mode === t.key}
              onClick={() => setMode(t.key)}
              className={cn(
                'flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-3xl border text-[15px] font-semibold transition-colors',
                mode === t.key ? 'border-accent bg-accent-soft text-accent-text' : 'border-border bg-surface text-fg hover:bg-surface-2',
              )}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
        <div className="rounded-[var(--radius-sheet)] border border-border bg-surface p-5 shadow-card" role="tabpanel">
          <SpaceForm key={mode} mode={mode} />
          {mode === 'create' ? (
            <p className="mt-3 text-sm text-muted">Ми одразу додамо локацію «Дім» і базові категорії — їх можна змінити й доповнити.</p>
          ) : null}
        </div>
        <div className="mt-6 text-center">
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            Увійти іншим обліковим записом
          </Button>
        </div>
      </div>
    </main>
  );
}

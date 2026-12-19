import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/features/auth/Logo';
import { rememberNext } from '@/features/auth/authApi';
import { useAuth } from '@/features/auth/authStore';
import { errorMessage } from '@/lib/errors';
import { formatInviteCode, joinSpace } from './spacesApi';

/** Посилання-запрошення /join/:code. */
export function JoinPage() {
  const { code = '' } = useParams();
  const status = useAuth((s) => s.status);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');

  if (status === 'signedOut') {
    rememberNext(`/join/${clean}`);
    return <Navigate to={`/login?next=${encodeURIComponent(`/join/${clean}`)}`} replace />;
  }

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await joinSpace(clean);
      toast.success(res.alreadyMember ? `Ви вже учасник «${res.spaceName}»` : `Ви приєдналися до «${res.spaceName}»`);
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center px-5">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-[var(--radius-sheet)] border border-border bg-surface p-6 text-center shadow-card">
        <Logo size={56} />
        <h1 className="text-2xl font-bold">Запрошення</h1>
        <p className="text-muted">Вас запросили до спільного простору в «Інвентар».</p>
        <div className="rounded-2xl bg-surface-2 px-5 py-3 font-mono text-2xl font-bold tracking-[0.15em]">
          {formatInviteCode(clean)}
        </div>
        {error ? (
          <p role="alert" className="text-sm text-danger-text">
            {error}
          </p>
        ) : null}
        <Button size="lg" block loading={busy} disabled={status !== 'signedIn'} onClick={() => void join()}>
          Приєднатися
        </Button>
        <Button variant="ghost" block onClick={() => navigate('/', { replace: true })}>
          Не зараз
        </Button>
      </div>
    </main>
  );
}

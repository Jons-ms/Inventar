import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { errorMessage } from '@/lib/errors';
import { completeEmailLink, isEmailLink, storedEmail, takeNext } from './authApi';
import { Logo } from './Logo';

/** Завершення входу за посиланням з листа. */
export function FinishSignInPage() {
  const navigate = useNavigate();
  const href = window.location.href;
  const valid = isEmailLink(href);
  const [email, setEmail] = useState(storedEmail() ?? '');
  const [needEmail, setNeedEmail] = useState(!storedEmail());
  const [error, setError] = useState<string | null>(valid ? null : 'Посилання для входу недійсне.');
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const finish = async (address: string) => {
    setBusy(true);
    setError(null);
    try {
      await completeEmailLink(address, href);
      navigate(takeNext(), { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Не вдалося увійти за посиланням.'));
      setNeedEmail(true);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (started.current || !valid) return;
    started.current = true;
    const stored = storedEmail();
    if (!stored) return;
    completeEmailLink(stored, href)
      .then(() => navigate(takeNext(), { replace: true }))
      .catch((err: unknown) => {
        setError(errorMessage(err, 'Не вдалося увійти за посиланням.'));
        setNeedEmail(true);
      });
  }, [valid, href, navigate]);

  return (
    <main className="flex min-h-dvh items-center justify-center px-5">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 text-center">
        <Logo size={56} />
        <h1 className="text-2xl font-bold">Вхід за посиланням</h1>
        {needEmail && valid ? (
          <form
            className="flex w-full flex-col gap-3 text-left"
            onSubmit={(e) => {
              e.preventDefault();
              void finish(email.trim());
            }}
          >
            <p className="text-center text-sm text-muted">
              Схоже, посилання відкрито на іншому пристрої. Підтвердіть адресу пошти.
            </p>
            <Field label="Електронна пошта" error={error ?? undefined}>
              {(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
            </Field>
            <Button type="submit" size="lg" block loading={busy}>
              Увійти
            </Button>
          </form>
        ) : error ? (
          <>
            <p role="alert" className="text-danger-text">
              {error}
            </p>
            <Link to="/login" className="font-medium text-accent-text underline">
              Повернутися до входу
            </Link>
          </>
        ) : (
          <p className="text-muted" role="status">
            Входимо…
          </p>
        )}
      </div>
    </main>
  );
}

import { Mail, MailCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { useEmulators } from '@/lib/env';
import { errorMessage } from '@/lib/errors';
import {
  completeEmailLink,
  emulatorSignInLink,
  isEmailLink,
  normalizePastedLink,
  rememberNext,
  sendEmailLink,
  signInWithGoogle,
  takeNext,
} from './authApi';
import { useAuth } from './authStore';
import { Logo } from './Logo';

function GoogleIcon() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-5">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

export function LoginPage() {
  const status = useAuth((s) => s.status);
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState<'google' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pasted, setPasted] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);

  useEffect(() => {
    rememberNext(params.get('next'));
  }, [params]);

  if (status === 'signedIn') return <Navigate to={takeNext()} replace />;

  const google = async () => {
    setBusy('google');
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError(errorMessage(err, 'Не вдалося увійти через Google.'));
      }
    } finally {
      setBusy(null);
    }
  };

  const sendLink = async () => {
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError('Введіть коректну адресу пошти');
      return;
    }
    setBusy('email');
    setError(null);
    try {
      await sendEmailLink(value);
      setSent(value);
    } catch (err) {
      setError(errorMessage(err, 'Не вдалося надіслати посилання.'));
    } finally {
      setBusy(null);
    }
  };

  const signInWithPastedLink = async () => {
    const link = normalizePastedLink(pasted);
    if (!sent || !link || !isEmailLink(link)) {
      setPasteError('Це не схоже на посилання для входу. Скопіюйте кнопку або посилання з листа повністю.');
      return;
    }
    setBusy('email');
    setPasteError(null);
    try {
      await completeEmailLink(sent, link);
    } catch (err) {
      setPasteError(errorMessage(err, 'Не вдалося увійти за цим посиланням.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-5 py-10">
      <div className="w-full max-w-sm animate-fade-in">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo size={72} className="mb-4 drop-shadow-sm" />
          <h1 className="text-3xl font-bold tracking-tight">Інвентар</h1>
          <p className="mt-2 text-[15px] text-muted">
            Спільний облік запасів: що є, де лежить і що докупити.
          </p>
        </div>

        {sent ? (
          <div className="flex flex-col items-center gap-3 rounded-[var(--radius-sheet)] border border-border bg-surface p-6 text-center shadow-card" role="status">
            <MailCheck aria-hidden className="size-10 text-accent-text" />
            <h2 className="text-lg font-semibold">Перевірте пошту</h2>
            <p className="text-sm text-muted">
              Ми надіслали посилання для входу на <b className="text-fg">{sent}</b>. Відкрийте його на цьому пристрої.
            </p>
            {useEmulators ? (
              <Button
                variant="soft"
                onClick={async () => {
                  const link = await emulatorSignInLink(sent);
                  if (link) window.location.href = link;
                  else toast.error('Посилання в емуляторі не знайдено');
                }}
              >
                Відкрити посилання з емулятора
              </Button>
            ) : null}
            <details className="w-full text-left">
              <summary className="cursor-pointer py-2 text-center text-sm font-medium text-accent-text">
                Посилання відкривається з помилкою?
              </summary>
              <form
                className="mt-2 flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void signInWithPastedLink();
                }}
              >
                <p className="text-sm text-muted">
                  Утримуйте кнопку входу в листі → «Скопіювати посилання» і вставте його сюди. Лист може бути в «Спамі».
                </p>
                <Field label="Посилання з листа" error={pasteError ?? undefined}>
                  {(p) => (
                    <Input
                      {...p}
                      inputMode="url"
                      autoComplete="off"
                      placeholder="https://…"
                      value={pasted}
                      onChange={(e) => {
                        setPasted(e.target.value);
                        setPasteError(null);
                      }}
                    />
                  )}
                </Field>
                <Button type="submit" block loading={busy === 'email'} disabled={!pasted.trim()}>
                  Увійти за посиланням
                </Button>
              </form>
            </details>
            <Button variant="ghost" onClick={() => setSent(null)}>
              Інша адреса
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 rounded-[var(--radius-sheet)] border border-border bg-surface p-5 shadow-card">
            <Button variant="outline" size="lg" block onClick={google} loading={busy === 'google'} disabled={busy !== null}>
              {busy === 'google' ? null : <GoogleIcon />}
              Увійти через Google
            </Button>
            <div className="flex items-center gap-3 text-xs font-medium text-muted uppercase">
              <span className="h-px flex-1 bg-border" />
              або
              <span className="h-px flex-1 bg-border" />
            </div>
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void sendLink();
              }}
              noValidate
            >
              <Field label="Електронна пошта" error={error ?? undefined}>
                {(p) => (
                  <Input
                    {...p}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="ви@приклад.ua"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setError(null);
                    }}
                  />
                )}
              </Field>
              <Button type="submit" size="lg" block loading={busy === 'email'} disabled={busy !== null}>
                {busy === 'email' ? null : <Mail aria-hidden className="size-5" />}
                Надіслати посилання для входу
              </Button>
            </form>
          </div>
        )}
        <p className="mt-6 text-center text-xs text-muted">
          Без пароля: вхід через Google або одноразове посилання на пошту.
        </p>
      </div>
    </main>
  );
}

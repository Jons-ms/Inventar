import { Eye, EyeOff, KeyRound, Mail, MailCheck, UserRound } from 'lucide-react';
import { useEffect, useState, type InputHTMLAttributes } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { useEmulators } from '@/lib/env';
import { errorMessage } from '@/lib/errors';
import {
  completeEmailLink,
  emulatorSignInLink,
  isEmailLink,
  NAME_MAX,
  nameError,
  normalizePastedLink,
  registerWithPassword,
  rememberNext,
  resetPassword,
  sendEmailLink,
  signInWithGoogle,
  signInWithPassword,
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

type Mode = 'signin' | 'signup' | 'link' | 'reset';
type Busy = 'google' | 'form' | null;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function PasswordInput(
  props: InputHTMLAttributes<HTMLInputElement> & { id: string },
) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={shown ? 'text' : 'password'} className="pr-12" />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-label={shown ? 'Сховати пароль' : 'Показати пароль'}
        aria-pressed={shown}
        className="absolute top-1/2 right-1 flex size-10 -translate-y-1/2 items-center justify-center rounded-xl text-muted hover:text-fg"
      >
        {shown ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
      </button>
    </div>
  );
}

export function LoginPage() {
  const status = useAuth((s) => s.status);
  const [params] = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get('mode') === 'signup' ? 'signup' : 'signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string; form?: string }>({});
  const [sent, setSent] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [pasted, setPasted] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);

  useEffect(() => {
    rememberNext(params.get('next'));
  }, [params]);

  if (status === 'signedIn') return <Navigate to={takeNext()} replace />;

  const switchMode = (next: Mode) => {
    setMode(next);
    setErrors({});
    setResetSent(null);
  };

  const google = async () => {
    setBusy('google');
    setErrors({});
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setErrors({ form: errorMessage(err, 'Не вдалося увійти через Google.') });
      }
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    const next: typeof errors = {};
    const mail = email.trim();
    if (!EMAIL_RE.test(mail)) next.email = 'Введіть коректну адресу пошти';
    if (mode === 'signup') {
      const n = nameError(name);
      if (n) next.name = n;
    }
    if (mode === 'signin' && !password) next.password = 'Введіть пароль';
    if (mode === 'signup' && password.length < 6) next.password = 'Пароль — щонайменше 6 символів';
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy('form');
    try {
      if (mode === 'signin') await signInWithPassword(mail, password);
      else if (mode === 'signup') await registerWithPassword(name, mail, password);
      else if (mode === 'link') {
        await sendEmailLink(mail);
        setSent(mail);
      } else {
        await resetPassword(mail);
        setResetSent(mail);
      }
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/email-already-in-use') {
        setErrors({ email: errorMessage(err) });
      } else if (code === 'auth/weak-password') {
        setErrors({ password: errorMessage(err) });
      } else {
        setErrors({ form: errorMessage(err, 'Не вдалося виконати дію.') });
      }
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
    setBusy('form');
    setPasteError(null);
    try {
      await completeEmailLink(sent, link);
    } catch (err) {
      setPasteError(errorMessage(err, 'Не вдалося увійти за цим посиланням.'));
    } finally {
      setBusy(null);
    }
  };

  const submitLabel = {
    signin: 'Увійти',
    signup: 'Створити обліковий запис',
    link: 'Надіслати посилання для входу',
    reset: 'Надіслати лист для відновлення',
  }[mode];

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-5 py-10">
      <div className="w-full max-w-sm animate-fade-in">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo size={64} className="mb-3 drop-shadow-sm" />
          <h1 className="text-3xl font-bold tracking-tight">Інвентар</h1>
          <p className="mt-2 text-[15px] text-muted">Що є, де лежить і що докупити.</p>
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
                <Button type="submit" block loading={busy === 'form'} disabled={!pasted.trim()}>
                  Увійти за посиланням
                </Button>
              </form>
            </details>
            <Button
              variant="ghost"
              onClick={() => {
                setSent(null);
                switchMode('signin');
              }}
            >
              Назад до входу
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 rounded-[var(--radius-sheet)] border border-border bg-surface p-5 shadow-card">
            {mode === 'signin' || mode === 'signup' ? (
              <Segmented<'signin' | 'signup'>
                label="Вхід або реєстрація"
                value={mode}
                onChange={switchMode}
                options={[
                  { value: 'signin', label: 'Вхід' },
                  { value: 'signup', label: 'Реєстрація' },
                ]}
              />
            ) : (
              <div>
                <h2 className="text-lg font-semibold">
                  {mode === 'link' ? 'Вхід без пароля' : 'Відновлення пароля'}
                </h2>
                <p className="mt-1 text-sm text-muted">
                  {mode === 'link'
                    ? 'Надішлемо на пошту одноразове посилання для входу.'
                    : 'Надішлемо на пошту посилання, щоб задати новий пароль.'}
                </p>
              </div>
            )}

            {resetSent ? (
              <div className="flex items-start gap-3 rounded-2xl bg-accent-soft p-3 text-sm text-accent-text" role="status">
                <MailCheck aria-hidden className="size-5 shrink-0" />
                <span>
                  Лист надіслано на <b>{resetSent}</b>. Перевірте також «Спам».
                </span>
              </div>
            ) : null}

            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
              noValidate
            >
              {mode === 'signup' ? (
                <Field label="Ім’я або нікнейм" error={errors.name} hint="Так вас бачитимуть інші учасники простору">
                  {(p) => (
                    <div className="relative">
                      <UserRound aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" />
                      <Input
                        {...p}
                        autoComplete="nickname"
                        autoCapitalize="words"
                        maxLength={NAME_MAX}
                        placeholder="Напр., Оля"
                        className="pl-11"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          setErrors((x) => ({ ...x, name: undefined }));
                        }}
                      />
                    </div>
                  )}
                </Field>
              ) : null}
              <Field label="Електронна пошта" error={errors.email}>
                {(p) => (
                  <Input
                    {...p}
                    type="email"
                    inputMode="email"
                    autoComplete={mode === 'signup' ? 'email' : 'username'}
                    autoCapitalize="none"
                    placeholder="ви@приклад.ua"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErrors((x) => ({ ...x, email: undefined, form: undefined }));
                    }}
                  />
                )}
              </Field>
              {mode === 'signin' || mode === 'signup' ? (
                <Field
                  label="Пароль"
                  error={errors.password}
                  hint={mode === 'signup' ? 'Щонайменше 6 символів' : undefined}
                >
                  {(p) => (
                    <PasswordInput
                      {...p}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setErrors((x) => ({ ...x, password: undefined, form: undefined }));
                      }}
                    />
                  )}
                </Field>
              ) : null}
              {mode === 'signin' ? (
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="-mt-1 self-end text-sm font-medium text-accent-text"
                >
                  Забули пароль?
                </button>
              ) : null}
              {errors.form ? (
                <p role="alert" className="rounded-2xl bg-danger-soft p-3 text-sm text-danger-text">
                  {errors.form}
                </p>
              ) : null}
              <Button type="submit" size="lg" block loading={busy === 'form'} disabled={busy !== null}>
                {busy === 'form' ? null : mode === 'link' || mode === 'reset' ? (
                  <Mail aria-hidden className="size-5" />
                ) : (
                  <KeyRound aria-hidden className="size-5" />
                )}
                {submitLabel}
              </Button>
            </form>

            {mode === 'link' || mode === 'reset' ? (
              <Button variant="ghost" onClick={() => switchMode('signin')}>
                Назад до входу
              </Button>
            ) : (
              <>
                <div className="flex items-center gap-3 text-xs font-medium text-muted uppercase">
                  <span className="h-px flex-1 bg-border" />
                  або
                  <span className="h-px flex-1 bg-border" />
                </div>
                <Button variant="outline" size="lg" block onClick={google} loading={busy === 'google'} disabled={busy !== null}>
                  {busy === 'google' ? null : <GoogleIcon />}
                  Продовжити з Google
                </Button>
                <button
                  type="button"
                  onClick={() => switchMode('link')}
                  className="text-sm font-medium text-muted hover:text-fg"
                >
                  Увійти без пароля — посиланням на пошту
                </button>
              </>
            )}
          </div>
        )}
        {mode === 'signin' && !sent ? (
          <p className="mt-6 text-center text-sm text-muted">
            Вперше тут?{' '}
            <button type="button" className="font-semibold text-accent-text" onClick={() => switchMode('signup')}>
              Зареєструватися
            </button>
          </p>
        ) : mode === 'signup' && !sent ? (
          <p className="mt-6 text-center text-sm text-muted">
            Вже маєте обліковий запис?{' '}
            <button type="button" className="font-semibold text-accent-text" onClick={() => switchMode('signin')}>
              Увійти
            </button>
          </p>
        ) : null}
        {/* Звичайне посилання, не Link: сайт — окрема статична сторінка поза роутером */}
        <p className="mt-2 text-center text-sm">
          <a
            href="/about/"
            className="inline-flex min-h-11 items-center px-3 font-medium text-muted underline underline-offset-4 hover:text-fg"
          >
            Що таке Інвентар?
          </a>
        </p>
      </div>
    </main>
  );
}

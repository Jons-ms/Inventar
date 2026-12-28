import { CircleCheck, Download } from 'lucide-react';
import { Link, Navigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/features/auth/Logo';
import { detectPlatform, isStandalone, promptInstall, useInstall, type InstallPlatform } from '@/lib/installPrompt';

const STEPS: Record<InstallPlatform, string[]> = {
  ios: [
    'Відкрийте цю сторінку в Safari.',
    'Натисніть «Поділитися». Якщо кнопки не видно, вона в меню «•••».',
    'Виберіть «На початковий екран» і натисніть «Додати».',
  ],
  android: [
    'Відкрийте цю сторінку в Chrome.',
    'Відкрийте меню браузера «⋮».',
    'Виберіть «Встановити застосунок» або «Додати на головний екран».',
  ],
  desktop: [
    'Відкрийте цю сторінку в Chrome або Edge.',
    'Натисніть значок встановлення праворуч в адресному рядку.',
    'Підтвердьте встановлення.',
  ],
};

/** Сюди веде кнопка «Встановити» з окремого сайту: встановити PWA можна лише з адреси самого застосунку. */
export function InstallPage() {
  const canPrompt = useInstall((s) => s.event !== null);
  const installed = useInstall((s) => s.installed);
  if (isStandalone()) return <Navigate to="/" replace />;
  const steps = STEPS[detectPlatform(navigator.userAgent, navigator.maxTouchPoints)];

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-5 py-10">
      <div className="w-full max-w-sm animate-fade-in">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo size={80} className="mb-4 drop-shadow-sm" />
          <h1 className="text-3xl font-bold tracking-tight">Встановити Інвентар</h1>
          <p className="mt-2 text-[15px] text-muted">Відкриватиметься з головного екрана й працюватиме без мережі.</p>
        </div>
        <div className="rounded-[var(--radius-sheet)] border border-border bg-surface p-5 shadow-card">
          {installed ? (
            <div role="status" className="flex flex-col items-center gap-2 text-center">
              <CircleCheck aria-hidden className="size-10 text-accent-text" />
              <h2 className="text-lg font-semibold">Інвентар встановлено</h2>
              <p className="text-sm text-muted">Відкрийте його зі списку застосунків або з головного екрана.</p>
            </div>
          ) : canPrompt ? (
            <Button size="lg" block onClick={() => void promptInstall()}>
              <Download aria-hidden className="size-5" /> Встановити
            </Button>
          ) : (
            <>
              <h2 className="text-lg font-semibold">Як встановити</h2>
              <ol className="mt-3 flex list-decimal flex-col gap-3 pl-5 text-[15px] marker:font-semibold marker:text-accent-text">
                {steps.map((step) => (
                  <li key={step} className="pl-1">
                    {step}
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-sm text-muted">Уже встановлювали? Шукайте Інвентар серед своїх застосунків.</p>
            </>
          )}
        </div>
        <p className="mt-4 text-center text-sm">
          <Link to="/" className="inline-flex min-h-11 items-center px-3 font-semibold text-accent-text">
            Продовжити в браузері
          </Link>
        </p>
      </div>
    </main>
  );
}

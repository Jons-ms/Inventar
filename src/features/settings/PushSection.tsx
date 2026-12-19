import { BellRing } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card, SectionTitle } from '@/components/ui/Section';
import { errorMessage } from '@/lib/errors';
import { disablePush, enablePush, pushAvailability, pushEnabled, type PushAvailability } from './push';

const HINTS: Record<Exclude<PushAvailability, 'ok'>, string> = {
  emulator: 'У режимі локальних емуляторів push-сповіщення недоступні.',
  'not-configured': 'Сповіщення ще не налаштовані: потрібен VAPID-ключ у .env (див. README).',
  unsupported: 'Цей браузер не підтримує push-сповіщення. На iPhone встановіть застосунок на головний екран.',
  denied: 'Сповіщення заборонені в налаштуваннях браузера для цього сайту.',
};

/** Push: «товар закінчився» — приходить іншим учасникам простору. */
export function PushSection() {
  const [availability, setAvailability] = useState<PushAvailability | null>(null);
  const [enabled, setEnabled] = useState(pushEnabled);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void pushAvailability().then(setAvailability);
  }, []);

  const toggle = async () => {
    setBusy(true);
    try {
      if (enabled) {
        await disablePush();
        setEnabled(false);
        toast.success('Сповіщення вимкнено');
      } else {
        await enablePush();
        setEnabled(true);
        toast.success('Сповіщення ввімкнено');
      }
    } catch (err) {
      toast.error('Не вдалося змінити сповіщення', { description: errorMessage(err) });
      setAvailability(await pushAvailability());
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <SectionTitle>Сповіщення</SectionTitle>
      <Card className="flex items-center gap-3 p-4">
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-2">
          <BellRing className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-medium">Товар закінчився</div>
          <div className="text-sm text-muted">
            {availability && availability !== 'ok' ? HINTS[availability] : 'Push на цей пристрій, коли хтось вичерпав товар.'}
          </div>
        </div>
        {availability === 'ok' ? (
          <Button variant={enabled ? 'secondary' : 'primary'} size="sm" loading={busy} onClick={() => void toggle()} aria-pressed={enabled}>
            {enabled ? 'Вимкнути' : 'Увімкнути'}
          </Button>
        ) : null}
      </Card>
    </section>
  );
}

import { BellRing } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card, SectionTitle } from '@/components/ui/Section';
import { errorMessage } from '@/lib/errors';
import { disableNotify, enableNotify, notifyAvailability, notifyEnabled } from './notify';

const HINTS = {
  unsupported: 'Цей браузер не підтримує сповіщення. На iPhone встановіть застосунок на головний екран.',
  denied: 'Сповіщення заборонені в налаштуваннях браузера для цього сайту.',
} as const;

/** Сповіщення «товар закінчився», поки застосунок відкритий (без сервера). */
export function PushSection() {
  const [availability, setAvailability] = useState(notifyAvailability);
  const [enabled, setEnabled] = useState(notifyEnabled);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (enabled) {
      disableNotify();
      setEnabled(false);
      toast.success('Сповіщення вимкнено');
      return;
    }
    setBusy(true);
    try {
      await enableNotify();
      setEnabled(true);
      toast.success('Сповіщення ввімкнено');
    } catch (err) {
      toast.error('Не вдалося ввімкнути сповіщення', { description: errorMessage(err) });
      setAvailability(notifyAvailability());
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
            {availability !== 'ok'
              ? HINTS[availability]
              : 'Системне сповіщення, коли хтось інший вичерпав товар (поки застосунок відкритий).'}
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

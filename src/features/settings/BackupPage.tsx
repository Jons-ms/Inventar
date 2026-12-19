import { Download, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Section';
import { Sheet } from '@/components/ui/Sheet';
import { useCanEdit, useSpaces } from '@/features/spaces/spacesStore';
import { errorMessage } from '@/lib/errors';
import { importBackup, parseBackup, downloadBackup, type Backup, type ImportPlan } from './backup';
import { SubPage } from './SettingsLayout';

export function BackupPage() {
  const spaceName = useSpaces((s) => (s.currentSpaceId ? s.spaceNames[s.currentSpaceId] : '')) ?? 'Простір';
  const canEdit = useCanEdit();
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ backup: Backup; plan: ImportPlan } | null>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (f: File) => {
    try {
      const backup = parseBackup(await f.text());
      const plan = await importBackup(backup, true);
      setPending({ backup, plan });
    } catch (err) {
      toast.error('Не вдалося прочитати файл', { description: errorMessage(err) });
    }
  };

  return (
    <SubPage title="Резервні копії" subtitle="Збережіть копію даних у файл або відновіть з нього">
      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-3 p-4">
          <h2 className="font-semibold">Завантажити копію</h2>
          <p className="text-sm text-muted">
            JSON-файл з усіма товарами (включно з кошиком), локаціями, категоріями й списком покупок.
          </p>
          <Button
            onClick={() => {
              downloadBackup(spaceName);
              toast.success('Копію збережено');
            }}
          >
            <Download aria-hidden className="size-5" /> Завантажити JSON
          </Button>
        </Card>
        {canEdit ? (
          <Card className="flex flex-col gap-3 p-4">
            <h2 className="font-semibold">Відновити з файлу</h2>
            <p className="text-sm text-muted">
              Дані з копії додаються до поточного простору без затирання: наявні товари не змінюються, відсутні — додаються.
            </p>
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label="Файл резервної копії"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onFile(f);
                e.target.value = '';
              }}
            />
            <Button variant="secondary" onClick={() => file.current?.click()}>
              <Upload aria-hidden className="size-5" /> Обрати файл
            </Button>
          </Card>
        ) : null}
        <p className="px-1 text-sm text-muted">
          Видалені товари також можна відновити з кошика протягом 30 днів.
        </p>
      </div>

      <Sheet open={pending !== null} onOpenChange={(o) => !o && setPending(null)} title="Відновити дані?">
        {pending ? (
          <div className="flex flex-col gap-4">
            <ul className="flex flex-col gap-1 text-[15px]">
              <li>Нових товарів: <b>{pending.plan.newItems}</b></li>
              <li>Нових локацій: <b>{pending.plan.newLocations}</b></li>
              <li>Нових категорій: <b>{pending.plan.newCategories}</b></li>
              <li className="text-muted">Пропущено (уже є): {pending.plan.skippedItems}</li>
            </ul>
            <Button
              size="lg"
              block
              loading={busy}
              disabled={pending.plan.newItems + pending.plan.newLocations + pending.plan.newCategories === 0}
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await importBackup(pending.backup, false);
                  toast.success(`Відновлено товарів: ${res.newItems}`);
                  setPending(null);
                } catch (err) {
                  toast.error('Не вдалося відновити', { description: errorMessage(err) });
                } finally {
                  setBusy(false);
                }
              }}
            >
              Відновити
            </Button>
          </div>
        ) : null}
      </Sheet>
    </SubPage>
  );
}

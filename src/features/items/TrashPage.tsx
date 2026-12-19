import { RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button, IconButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Card } from '@/components/ui/Section';
import { Sheet } from '@/components/ui/Sheet';
import { SubPage } from '@/features/settings/SettingsLayout';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { useCanEdit } from '@/features/spaces/spacesStore';
import { formatQty, plural } from '@/lib/format';
import { locationPath } from '@/lib/inventory';
import type { Item } from '@/lib/types';
import { purgeItem, restoreItem } from './itemsApi';

const RETENTION_DAYS = 30;

function daysLeft(item: Item): number {
  if (!item.deletedAt) return RETENTION_DAYS;
  const passed = Math.floor((Date.now() - item.deletedAt.getTime()) / 86_400_000);
  return Math.max(0, RETENTION_DAYS - passed);
}

/** Кошик: товари зберігаються 30 днів, потім Cloud Function видаляє їх остаточно. */
export function TrashPage() {
  const items = useSpaceData((s) => s.items);
  const locations = useSpaceData((s) => s.locations);
  const canEdit = useCanEdit();
  const [confirm, setConfirm] = useState<Item[] | null>(null);
  const trash = items
    .filter((i) => i.deletedAt)
    .sort((a, b) => (b.deletedAt?.getTime() ?? 0) - (a.deletedAt?.getTime() ?? 0));

  return (
    <SubPage
      title="Кошик"
      subtitle={`Видалене зберігається ${RETENTION_DAYS} днів`}
      actions={
        canEdit && trash.length > 0 ? (
          <Button variant="secondary" onClick={() => setConfirm(trash)}>
            Очистити
          </Button>
        ) : null
      }
    >
      {trash.length === 0 ? (
        <EmptyState icon={<Trash2 />} title="Кошик порожній" text="Видалені товари з’являтимуться тут — їх можна відновити протягом 30 днів." />
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {trash.map((item) => {
            const left = daysLeft(item);
            return (
              <div key={item.id} className="flex items-center gap-2 py-2 pr-2 pl-4">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{item.name}</div>
                  <div className="truncate text-sm text-muted">
                    {formatQty(item.quantity)} {item.unit} · {locationPath(locations, item.locationId) || '—'} · ще {left}{' '}
                    {plural(left, ['день', 'дні', 'днів'])}
                  </div>
                </div>
                {canEdit ? (
                  <>
                    <Button
                      variant="soft"
                      size="sm"
                      className="min-h-11"
                      onClick={() => {
                        restoreItem(item);
                        toast.success(`«${item.name}» відновлено`);
                      }}
                    >
                      <RotateCcw aria-hidden className="size-4" /> Відновити
                    </Button>
                    <IconButton label={`Видалити назавжди: ${item.name}`} onClick={() => setConfirm([item])}>
                      <Trash2 className="size-[18px] text-danger-text" />
                    </IconButton>
                  </>
                ) : null}
              </div>
            );
          })}
        </Card>
      )}
      <Sheet
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Видалити назавжди?"
        description={
          confirm && confirm.length === 1
            ? `«${confirm[0]?.name}» буде видалено без можливості відновлення.`
            : `Усі товари з кошика (${confirm?.length ?? 0}) буде видалено без можливості відновлення.`
        }
      >
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            size="lg"
            block
            onClick={() => {
              confirm?.forEach(purgeItem);
              toast.success('Видалено назавжди');
              setConfirm(null);
            }}
          >
            Видалити назавжди
          </Button>
          <Button variant="ghost" block onClick={() => setConfirm(null)}>
            Скасувати
          </Button>
        </div>
      </Sheet>
    </SubPage>
  );
}

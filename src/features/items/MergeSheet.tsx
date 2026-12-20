import { ArrowDown } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { parseBarcodes } from '@/lib/barcodes';
import { formatQty } from '@/lib/format';
import { roundQty } from '@/lib/quantity';
import type { Item } from '@/lib/types';
import { canMerge, mergeItems, unmergeItems } from './itemsApi';
import { ItemPicker } from './ItemPicker';
import { flush } from './pendingQty';
import { sheets, useSheets } from './sheetsStore';

export function MergeSheet() {
  const id = useSheets((s) => s.mergeId);
  const item = useSpaceData((s) => s.items.find((i) => i.id === id && !i.deletedAt));
  return (
    <Sheet
      open={Boolean(id && item)}
      onOpenChange={(open) => !open && sheets.closeMerge()}
      title={item ? `Об’єднати «${item.name}»` : 'Об’єднати'}
    >
      {item ? <MergeForm key={item.id} item={item} /> : null}
    </Sheet>
  );
}

/** Два різні товари (наприклад, різні бренди) стають одним: кількість і штрихкоди сумуються. */
function MergeForm({ item }: { item: Item }) {
  const [target, setTarget] = useState<Item | null>(null);

  if (!target) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[15px] text-muted">
          Оберіть товар, з яким об’єднати «{item.name}». Кількість і штрихкоди перейдуть до нього, а «{item.name}»
          піде в кошик.
        </p>
        <ItemPicker
          exclude={item.id}
          label="Знайти товар для об’єднання"
          disabledReason={(other) =>
            canMerge(item, other) ? null : `Інша одиниця (${other.unit}) — об’єднати можна лише з «${item.unit}»`
          }
          onPick={setTarget}
        />
      </div>
    );
  }

  const codes = parseBarcodes(item.barcode).length + parseBarcodes(target.barcode).length;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-stretch gap-2 rounded-3xl bg-surface-2 p-4">
        <div className="flex justify-between gap-3">
          <span className="truncate font-medium">{item.name}</span>
          <span className="shrink-0 tabular">
            {formatQty(item.quantity)} {item.unit}
          </span>
        </div>
        <ArrowDown aria-hidden className="mx-auto size-5 text-muted" />
        <div className="flex justify-between gap-3 font-semibold">
          <span className="truncate">{target.name}</span>
          <span className="shrink-0 tabular">
            {formatQty(roundQty(target.quantity + item.quantity))} {target.unit}
          </span>
        </div>
      </div>
      <p className="text-sm text-muted">
        Залишиться товар «{target.name}» з усіма штрихкодами ({codes}). Скануйте будь-який із них — відкриється він.
      </p>
      <Button
        size="lg"
        block
        onClick={() => {
          flush(item.id);
          flush(target.id);
          const fresh = useSpaceData.getState().items;
          const src = fresh.find((i) => i.id === item.id) ?? item;
          const dst = fresh.find((i) => i.id === target.id) ?? target;
          if (!mergeItems(src, dst)) {
            toast.error('Ці товари не можна об’єднати');
            return;
          }
          sheets.closeMerge();
          sheets.openDetails(dst.id);
          toast.success(`Об’єднано в «${dst.name}»`, {
            action: { label: 'Скасувати', onClick: () => unmergeItems(src, dst) },
            duration: 8000,
          });
        }}
      >
        Об’єднати
      </Button>
      <Button variant="ghost" block onClick={() => setTarget(null)}>
        Обрати інший товар
      </Button>
    </div>
  );
}

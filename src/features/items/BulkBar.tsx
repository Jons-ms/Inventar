import { ArrowRightLeft, CheckCheck, Tags, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button, IconButton } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { LocationIcon } from '@/features/locations/icons';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { countLabel } from '@/lib/format';
import { locationPath } from '@/lib/inventory';
import type { Item } from '@/lib/types';
import { bulkMove, bulkRestore, bulkSetCategory, bulkSoftDelete } from './itemsApi';
import { selection, useSelection } from './selectionStore';

const FORMS = ['товар', 'товари', 'товарів'] as const;

/** Панель масових дій: перемістити, змінити категорію, видалити кілька товарів. */
export function BulkBar({ visible }: { visible: readonly Item[] }) {
  const ids = useSelection((s) => s.ids);
  const items = useSpaceData((s) => s.items);
  const locations = useSpaceData((s) => s.locations);
  const categories = useSpaceData((s) => s.categories);
  const [sheet, setSheet] = useState<'move' | 'category' | null>(null);
  const chosen = items.filter((i) => ids.includes(i.id) && !i.deletedAt);
  const allSelected = visible.length > 0 && visible.every((i) => ids.includes(i.id));

  const done = (text: string) => {
    toast.success(text);
    setSheet(null);
    selection.stop();
  };

  return (
    <>
      <div
        role="toolbar"
        aria-label="Масові дії"
        className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-40 mx-auto flex max-w-xl items-center gap-1 rounded-3xl border border-border bg-elevated p-2 shadow-float lg:bottom-6 lg:left-[calc(16rem+1.5rem)]"
      >
        <IconButton label="Скасувати вибір" onClick={selection.stop}>
          <X className="size-5" />
        </IconButton>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold" aria-live="polite">
          Вибрано: {chosen.length}
        </span>
        <IconButton
          label={allSelected ? 'Зняти вибір з усіх' : 'Вибрати всі видимі'}
          onClick={() => selection.setAll(allSelected ? [] : visible.map((i) => i.id))}
        >
          <CheckCheck className="size-5" />
        </IconButton>
        <IconButton label="Перемістити вибрані" disabled={!chosen.length} onClick={() => setSheet('move')}>
          <ArrowRightLeft className="size-5" />
        </IconButton>
        <IconButton label="Змінити категорію вибраних" disabled={!chosen.length} onClick={() => setSheet('category')}>
          <Tags className="size-5" />
        </IconButton>
        <IconButton
          label="Видалити вибрані"
          disabled={!chosen.length}
          onClick={() => {
            const list = [...chosen];
            bulkSoftDelete(list);
            selection.stop();
            toast(`${countLabel(list.length, FORMS)} — у кошику`, {
              duration: 5000,
              action: { label: 'Скасувати', onClick: () => bulkRestore(list) },
            });
          }}
        >
          <Trash2 className="size-5 text-danger-text" />
        </IconButton>
      </div>

      <Sheet open={sheet === 'move'} onOpenChange={(o) => !o && setSheet(null)} title={`Перемістити ${countLabel(chosen.length, FORMS)}`} description="Товари переносяться повністю; однакові в цільовій локації сумуються.">
        <div className="grid grid-cols-2 gap-2">
          {locations.map((loc) => (
            <Button
              key={loc.id}
              variant="outline"
              size="lg"
              className="justify-start"
              onClick={() => done(`Переміщено: ${bulkMove(chosen, loc.id)} → ${loc.name}`)}
            >
              <span aria-hidden className="flex size-7 items-center justify-center rounded-lg text-white" style={{ backgroundColor: loc.color }}>
                <LocationIcon icon={loc.icon} className="size-4" />
              </span>
              <span className="truncate">{locationPath(locations, loc.id)}</span>
            </Button>
          ))}
        </div>
      </Sheet>

      <Sheet open={sheet === 'category'} onOpenChange={(o) => !o && setSheet(null)} title="Нова категорія" description={`Для ${countLabel(chosen.length, FORMS)}`}>
        <div className="grid grid-cols-2 gap-2">
          {categories.map((cat) => (
            <Button
              key={cat.id}
              variant="outline"
              size="lg"
              className="justify-start"
              onClick={() => {
                bulkSetCategory(chosen, cat.id);
                done(`Категорію змінено на «${cat.name}»`);
              }}
            >
              <span aria-hidden>{cat.emoji}</span>
              <span className="truncate">{cat.name}</span>
            </Button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

import { ArrowDown, ArrowUp, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, IconButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Card } from '@/components/ui/Section';
import { SubPage } from '@/features/settings/SettingsLayout';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { useCanEdit } from '@/features/spaces/spacesStore';
import { countLabel } from '@/lib/format';
import { locationPath } from '@/lib/inventory';
import type { Location } from '@/lib/types';
import { LocationIcon } from './icons';
import { openLocationSheet } from './locationSheetStore';
import { deleteLocation, reorderLocations } from './locationsApi';

export function LocationsPage() {
  const locations = useSpaceData((s) => s.locations);
  const items = useSpaceData((s) => s.items);
  const canEdit = useCanEdit();
  const count = (id: string) => items.filter((i) => i.locationId === id && !i.deletedAt).length;

  const move = (index: number, dir: -1 | 1) => {
    const next = [...locations];
    const [loc] = next.splice(index, 1);
    if (!loc) return;
    next.splice(index + dir, 0, loc);
    reorderLocations(next);
  };

  const remove = (loc: Location) => {
    const n = count(loc.id);
    if (n > 0) {
      toast.error(`У «${loc.name}» ще ${countLabel(n, ['товар', 'товари', 'товарів'])}`, {
        description: 'Спершу перемістіть або видаліть їх.',
      });
      return;
    }
    if (locations.some((l) => l.parentId === loc.id)) {
      toast.error('Усередині є вкладені локації', { description: 'Спершу перенесіть або видаліть їх.' });
      return;
    }
    if (locations.length <= 1) {
      toast.error('Має лишитися хоча б одна локація');
      return;
    }
    deleteLocation(loc);
    toast.success(`Локацію «${loc.name}» видалено`);
  };

  return (
    <SubPage
      title="Локації"
      subtitle="Де лежать речі: склад, комора, холодильник…"
      actions={
        canEdit ? (
          <Button onClick={() => openLocationSheet('new')}>
            <Plus aria-hidden className="size-5" /> Додати
          </Button>
        ) : null
      }
    >
      {locations.length === 0 ? (
        <EmptyState icon={<MapPin />} title="Локацій ще немає" />
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {locations.map((loc, index) => (
            <div key={loc.id} className="flex items-center gap-3 py-2 pr-2 pl-4">
              <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ backgroundColor: loc.color }}>
                <LocationIcon icon={loc.icon} className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{locationPath(locations, loc.id)}</div>
                <div className="text-sm text-muted">{countLabel(count(loc.id), ['товар', 'товари', 'товарів'])}</div>
              </div>
              {canEdit ? (
                <div className="flex shrink-0 items-center">
                  <IconButton label={`Вище: ${loc.name}`} disabled={index === 0} onClick={() => move(index, -1)}>
                    <ArrowUp className="size-[18px]" />
                  </IconButton>
                  <IconButton label={`Нижче: ${loc.name}`} disabled={index === locations.length - 1} onClick={() => move(index, 1)}>
                    <ArrowDown className="size-[18px]" />
                  </IconButton>
                  <IconButton label={`Редагувати: ${loc.name}`} onClick={() => openLocationSheet(loc.id)}>
                    <Pencil className="size-[18px]" />
                  </IconButton>
                  <IconButton label={`Видалити: ${loc.name}`} onClick={() => remove(loc)}>
                    <Trash2 className="size-[18px] text-danger-text" />
                  </IconButton>
                </div>
              ) : null}
            </div>
          ))}
        </Card>
      )}
    </SubPage>
  );
}

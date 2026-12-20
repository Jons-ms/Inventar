import { PackagePlus, ScanBarcode } from 'lucide-react';
import { CategorySheet } from '@/features/categories/CategorySheet';
import { LocationSheet } from '@/features/locations/LocationSheet';
import { ScannerSheet } from '@/features/scanner/ScannerSheet';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { useCanEdit } from '@/features/spaces/spacesStore';
import { Sheet } from '@/components/ui/Sheet';
import { useInventoryUi } from './inventoryUi';
import { ItemDetails } from './ItemDetails';
import { ItemFormSheet } from './ItemFormSheet';
import { MergeSheet } from './MergeSheet';
import { MoveSheet } from './MoveSheet';
import { QuantitySheet } from './QuantitySheet';
import { sheets, useSheets } from './sheetsStore';

function DetailsSheet() {
  const id = useSheets((s) => s.detailsId);
  const item = useSpaceData((s) => s.items.find((i) => i.id === id && !i.deletedAt));
  const canEdit = useCanEdit();
  return (
    <Sheet open={Boolean(id && item)} onOpenChange={(o) => !o && sheets.closeDetails()} title={item?.name ?? 'Товар'} hideTitle>
      {item ? <ItemDetails item={item} canEdit={canEdit} onClose={sheets.closeDetails} /> : null}
    </Sheet>
  );
}

function FabMenu() {
  const open = useSheets((s) => s.fabMenu);
  const locationId = useInventoryUi((s) => s.locationId);
  return (
    <Sheet open={open} onOpenChange={sheets.setFabMenu} title="Додати">
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => sheets.openAdd({ locationId })}
          className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-3xl bg-accent-soft p-4 font-semibold text-accent-text"
        >
          <PackagePlus aria-hidden className="size-8" />
          Додати товар
        </button>
        <button
          type="button"
          onClick={sheets.openScanner}
          className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-3xl bg-surface-2 p-4 font-semibold text-fg"
        >
          <ScanBarcode aria-hidden className="size-8" />
          Сканувати штрихкод
        </button>
      </div>
    </Sheet>
  );
}

/** Усі шторки застосунку в одному місці: відкриваються через sheets.* з будь-якого екрана. */
export function GlobalSheets() {
  return (
    <>
      <ItemFormSheet />
      <QuantitySheet />
      <MoveSheet />
      <MergeSheet />
      <DetailsSheet />
      <FabMenu />
      <ScannerSheet />
      <LocationSheet />
      <CategorySheet />
    </>
  );
}

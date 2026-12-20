import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Field, Select } from '@/components/ui/Field';
import { Sheet } from '@/components/ui/Sheet';
import { restock } from '@/features/items/itemsApi';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { formatQty } from '@/lib/format';
import { locationPath } from '@/lib/inventory';
import { applyDelta, parseQuantityInput, quickDeltas } from '@/lib/quantity';
import { formatDelta } from '@/lib/format';
import { useBought, type BoughtTarget } from './boughtStore';
import { removeShoppingEntry, setChecked } from './shoppingApi';

/** «Купив» → «скільки купили?» → кількість додається у вибрану локацію. */
export function BoughtSheet() {
  const target = useBought((s) => s.target);
  return (
    <Sheet
      open={Boolean(target)}
      onOpenChange={(o) => !o && useBought.setState({ target: null })}
      title="Скільки купили?"
      description={target ? target.name : undefined}
    >
      {target ? <BoughtForm key={`${target.itemId}-${target.entryId}`} target={target} /> : null}
    </Sheet>
  );
}

function BoughtForm({ target }: { target: BoughtTarget }) {
  const items = useSpaceData((s) => s.items);
  const locations = useSpaceData((s) => s.locations);
  const categories = useSpaceData((s) => s.categories);
  const shopping = useSpaceData((s) => s.shopping);
  const item = target.itemId ? items.find((i) => i.id === target.itemId) : undefined;
  const [raw, setRaw] = useState(formatQty(target.qty || 1).replace(/\u202f/g, ''));
  const [locationId, setLocationId] = useState(item?.locationId ?? locations[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState(
    item?.categoryId ?? categories.find((c) => c.name === 'Продукти')?.id ?? categories[0]?.id ?? '',
  );
  const qty = parseQuantityInput(raw);

  const close = () => useBought.setState({ target: null });

  const submit = () => {
    if (qty == null || qty <= 0 || !locationId) return;
    restock({ item: item ?? null, name: target.name, unit: target.unit, categoryId }, qty, locationId);
    const entry = target.entryId ? shopping.find((e) => e.id === target.entryId) : undefined;
    if (entry) setChecked(entry, true);
    const loc = locations.find((l) => l.id === locationId);
    toast.success(`+${formatQty(qty)} ${target.unit} «${target.name}» → ${loc?.name ?? ''}`);
    close();
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor="bought-qty" className="sr-only">
        Кількість, {target.unit}
      </label>
      <div className="flex items-baseline justify-center gap-2 rounded-3xl bg-surface-2 px-4 py-5">
        <input
          id="bought-qty"
          autoFocus
          inputMode="decimal"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          aria-invalid={qty == null}
          className="w-36 bg-transparent text-center text-5xl font-bold tabular outline-none"
        />
        <span className="text-xl text-muted">{target.unit}</span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {quickDeltas(target.unit).map((d) => (
          <Button
            key={d}
            variant={d < 0 ? 'secondary' : 'soft'}
            aria-label={`${d < 0 ? 'Відняти' : 'Додати'} ${formatQty(Math.abs(d))}`}
            onClick={() => setRaw(formatQty(applyDelta(qty ?? 0, d)).replace(/\u202f/g, ''))}
            className="tabular"
          >
            {formatDelta(d)}
          </Button>
        ))}
      </div>
      <Field label="Куди покласти">
        {(p) => (
          <Select {...p} value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {locationPath(locations, l.id)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {!item ? (
        <Field label="Категорія">
          {(p) => (
            <Select {...p} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}
      <Button type="submit" size="lg" block disabled={qty == null || qty <= 0}>
        Додати в запаси
      </Button>
      {target.entryId ? (
        <Button
          variant="ghost"
          block
          onClick={() => {
            const entry = shopping.find((e) => e.id === target.entryId);
            if (entry) removeShoppingEntry(entry);
            close();
          }}
        >
          Просто прибрати зі списку
        </Button>
      ) : null}
    </form>
  );
}

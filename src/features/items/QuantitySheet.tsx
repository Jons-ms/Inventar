import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { cn } from '@/lib/cn';
import { formatDelta, formatQty } from '@/lib/format';
import { applyDelta, parseQuantityInput, quickDeltas } from '@/lib/quantity';
import type { Item } from '@/lib/types';
import { setQty } from './itemsApi';
import { displayQty, flush, usePendingFor } from './pendingQty';
import { sheets, useSheets } from './sheetsStore';

/** Введення точної кількості числом (дробові значення — через кому або крапку). */
export function QuantitySheet() {
  const id = useSheets((s) => s.qtyId);
  const item = useSpaceData((s) => s.items.find((i) => i.id === id));
  return (
    <Sheet
      open={Boolean(id && item)}
      onOpenChange={(open) => !open && sheets.closeQty()}
      title={item ? item.name : 'Кількість'}
      description="Введіть точну кількість або скористайтеся кнопками."
    >
      {item ? <QuantityForm key={item.id} item={item} /> : null}
    </Sheet>
  );
}

function QuantityForm({ item }: { item: Item }) {
  const pending = usePendingFor(item.id);
  const startQty = displayQty(item, pending);
  const [raw, setRaw] = useState(formatQty(startQty).replace(/\u202f/g, ''));
  const parsed = parseQuantityInput(raw);
  const current = parsed ?? startQty;

  const submit = () => {
    if (parsed == null) return;
    flush(item.id);
    setQty(item, parsed);
    sheets.closeQty();
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor="exact-qty" className="sr-only">
        Кількість, {item.unit}
      </label>
      <div className="flex items-baseline justify-center gap-2 rounded-3xl bg-surface-2 px-4 py-5">
        <input
          id="exact-qty"
          autoFocus
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          aria-invalid={parsed == null}
          className="w-40 bg-transparent text-center text-5xl font-bold text-fg tabular outline-none"
        />
        <span className="text-xl font-medium text-muted">{item.unit}</span>
      </div>
      {parsed == null ? (
        <p role="alert" className="-mt-2 text-center text-sm text-danger-text">
          Введіть число від 0, наприклад 2 або 1,5
        </p>
      ) : null}
      <div className="grid grid-cols-4 gap-2">
        {quickDeltas(item.unit).map((d) => (
          <Button
            key={d}
            variant={d < 0 ? 'secondary' : 'soft'}
            size="lg"
            aria-label={`${d < 0 ? 'Відняти' : 'Додати'} ${formatQty(Math.abs(d))}`}
            onClick={() => setRaw(formatQty(applyDelta(current, d)).replace(/\u202f/g, ''))}
            className={cn('text-lg tabular')}
          >
            {formatDelta(d)}
          </Button>
        ))}
      </div>
      <Button type="submit" size="lg" block disabled={parsed == null}>
        Зберегти
      </Button>
    </form>
  );
}

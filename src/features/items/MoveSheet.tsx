import { Check, Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button, IconButton } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Sheet } from '@/components/ui/Sheet';
import { LocationIcon } from '@/features/locations/icons';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { cn } from '@/lib/cn';
import { formatQty } from '@/lib/format';
import { findDuplicate, locationPath } from '@/lib/inventory';
import { applyDelta, parseQuantityInput, stepFor } from '@/lib/quantity';
import type { Item } from '@/lib/types';
import { moveItem } from './itemsApi';
import { flush } from './pendingQty';
import { sheets, useSheets } from './sheetsStore';

export function MoveSheet() {
  const id = useSheets((s) => s.moveId);
  const item = useSpaceData((s) => s.items.find((i) => i.id === id && !i.deletedAt));
  return (
    <Sheet
      open={Boolean(id && item)}
      onOpenChange={(open) => !open && sheets.closeMove()}
      title={item ? `Перемістити «${item.name}»` : 'Перемістити'}
    >
      {item ? <MoveForm key={item.id} item={item} /> : null}
    </Sheet>
  );
}

function MoveForm({ item }: { item: Item }) {
  const locations = useSpaceData((s) => s.locations);
  const items = useSpaceData((s) => s.items);
  const targets = locations.filter((l) => l.id !== item.locationId);
  const [to, setTo] = useState<string | null>(targets[0]?.id ?? null);
  const [raw, setRaw] = useState(formatQty(item.quantity).replace(/\u202f/g, ''));
  const parsed = parseQuantityInput(raw);
  const amount = parsed == null ? null : Math.min(parsed, item.quantity);
  const step = stepFor(item.unit);
  const dup = to ? findDuplicate(items, { nameLower: item.nameLower, unit: item.unit, locationId: to }, item.id) : undefined;
  const from = locationPath(locations, item.locationId);
  const valid = Boolean(to) && amount != null && amount > 0;

  const submit = () => {
    if (!to || amount == null || amount <= 0) return;
    flush(item.id);
    const res = moveItem(item, to, amount);
    sheets.closeMove();
    const target = locations.find((l) => l.id === to);
    if (res) {
      toast.success(
        `Переміщено ${formatQty(amount)} ${item.unit} → ${target?.name ?? ''}`,
        res.merged ? { description: 'Кількості сумовано з наявним товаром.' } : undefined,
      );
    }
  };

  if (targets.length === 0) {
    return (
      <p className="py-6 text-center text-muted">
        Є лише одна локація. Додайте ще одну в розділі «Ще → Локації».
      </p>
    );
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <p className="-mt-1 text-sm text-muted">
        Зараз: <span className="font-medium text-fg">{from}</span> · {formatQty(item.quantity)} {item.unit}
      </p>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Куди</legend>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Цільова локація">
          {targets.map((loc) => {
            const active = loc.id === to;
            return (
              <button
                key={loc.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTo(loc.id)}
                className={cn(
                  'flex min-h-14 items-center gap-2.5 rounded-2xl border px-3 text-left text-[15px] font-medium transition-colors',
                  active ? 'border-accent bg-accent-soft text-accent-text' : 'border-border bg-surface hover:bg-surface-2',
                )}
              >
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-xl text-white"
                  style={{ backgroundColor: loc.color }}
                >
                  <LocationIcon icon={loc.icon} className="size-4" />
                </span>
                <span className="min-w-0 flex-1 truncate">{locationPath(locations, loc.id)}</span>
                {active ? <Check aria-hidden className="size-4" /> : null}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor="move-amount" className="text-sm font-medium">
          Скільки перенести
        </label>
        <div className="flex items-center gap-2">
          <IconButton
            label="Менше"
            variant="secondary"
            onClick={() => setRaw(formatQty(Math.max(step, applyDelta(amount ?? 0, -step))).replace(/\u202f/g, ''))}
          >
            <Minus className="size-5" />
          </IconButton>
          <div className="flex flex-1 items-baseline justify-center gap-1.5 rounded-2xl bg-surface-2 py-2">
            <input
              id="move-amount"
              inputMode="decimal"
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              aria-invalid={!valid}
              className="w-24 bg-transparent text-center text-3xl font-bold tabular outline-none"
            />
            <span className="text-muted">з {formatQty(item.quantity)} {item.unit}</span>
          </div>
          <IconButton
            label="Більше"
            variant="secondary"
            onClick={() => setRaw(formatQty(Math.min(item.quantity, applyDelta(amount ?? 0, step))).replace(/\u202f/g, ''))}
          >
            <Plus className="size-5" />
          </IconButton>
        </div>
        <div className="flex gap-2">
          <Chip
            selected={amount === item.quantity}
            onClick={() => setRaw(formatQty(item.quantity).replace(/\u202f/g, ''))}
          >
            Усе
          </Chip>
          {item.quantity >= 2 ? (
            <Chip onClick={() => setRaw(formatQty(Math.max(step, Math.round(item.quantity / 2 / step) * step)).replace(/\u202f/g, ''))}>
              Половину
            </Chip>
          ) : null}
        </div>
        {parsed != null && parsed > item.quantity ? (
          <p className="text-sm text-warn-text">Можна перенести не більше {formatQty(item.quantity)} {item.unit}.</p>
        ) : null}
        {dup ? (
          <p className="rounded-2xl bg-info-soft px-3 py-2 text-sm text-info-text">
            У цій локації вже є «{dup.name}» ({formatQty(dup.quantity)} {dup.unit}) — кількості буде сумовано.
          </p>
        ) : null}
      </div>

      <Button type="submit" size="lg" block disabled={!valid}>
        {amount != null && amount < item.quantity
          ? `Перенести ${formatQty(amount)} з ${formatQty(item.quantity)}`
          : 'Перемістити все'}
      </Button>
    </form>
  );
}

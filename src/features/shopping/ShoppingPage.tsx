import { Check, Copy, Plus, Share2, ShoppingBasket, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button, IconButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Card, PageHeader, SectionTitle } from '@/components/ui/Section';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { sheets } from '@/features/items/sheetsStore';
import { useCoreLoaded, useSpaceData } from '@/features/spaces/spaceDataStore';
import { useCanEdit } from '@/features/spaces/spacesStore';
import { cn } from '@/lib/cn';
import { formatQty } from '@/lib/format';
import { locationPath } from '@/lib/inventory';
import { parseQuantityInput } from '@/lib/quantity';
import { buildAutoShoppingList, shoppingListText } from '@/lib/shopping';
import { cleanUnit, customUnits, DEFAULT_UNIT, UNIT_MAX, UNITS, type UnitId } from '@/lib/units';
import { openBought } from './boughtStore';
import { addShoppingEntry, clearChecked, removeShoppingEntry, setChecked } from './shoppingApi';

function CheckButton({ label, checked, onClick, disabled }: { label: string; checked?: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={Boolean(checked)}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="group flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
    >
      <span
        className={cn(
          'flex size-7 items-center justify-center rounded-full border-2 transition-colors',
          checked ? 'border-accent bg-accent text-accent-fg' : 'border-border-strong group-hover:border-accent',
        )}
      >
        {checked ? <Check aria-hidden className="size-4" strokeWidth={3} /> : null}
      </span>
    </button>
  );
}

export function ShoppingPage() {
  const loaded = useCoreLoaded();
  const items = useSpaceData((s) => s.items);
  const locations = useSpaceData((s) => s.locations);
  const shopping = useSpaceData((s) => s.shopping);
  const shoppingLoaded = useSpaceData((s) => s.loaded.shopping);
  const canEdit = useCanEdit();
  const auto = useMemo(() => buildAutoShoppingList(items), [items]);
  const manual = shopping.filter((e) => !e.checked);
  const bought = shopping.filter((e) => e.checked);
  // Ручні пункти, прив'язані до товару, який уже є в автосписку, не дублюємо
  const manualIds = new Set(manual.map((e) => e.itemId).filter(Boolean));
  const autoVisible = auto.filter((a) => !manualIds.has(a.itemId));

  const [name, setName] = useState('');
  const [qtyRaw, setQtyRaw] = useState('1');
  const [unit, setUnit] = useState<UnitId>(DEFAULT_UNIT);

  const lines = [
    ...autoVisible.map((a) => ({ name: a.name, qty: a.qty, unit: a.unit })),
    ...manual.map((m) => ({ name: m.name, qty: m.qty, unit: m.unit })),
  ];
  const text = shoppingListText(lines, formatQty);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Список скопійовано');
    } catch {
      toast.error('Не вдалося скопіювати', { description: 'Браузер не дав доступу до буфера обміну.' });
    }
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Що докупити', text });
      } catch (err) {
        if ((err as Error).name !== 'AbortError') void copy();
      }
    } else {
      await copy();
    }
  };

  const addManual = () => {
    const trimmed = name.trim();
    const qty = parseQuantityInput(qtyRaw);
    if (!trimmed || qty == null) return;
    const u = cleanUnit(unit) || DEFAULT_UNIT;
    const matched = items.find((i) => !i.deletedAt && i.nameLower === trimmed.toLocaleLowerCase('uk') && i.unit === u);
    addShoppingEntry({ name: trimmed, qty, unit: u, itemId: matched?.id ?? null });
    setName('');
    setQtyRaw('1');
  };

  const total = lines.length;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Покупки"
        subtitle={loaded ? (total ? `Потрібно купити: ${total}` : 'Усе є') : ' '}
        actions={
          total > 0 ? (
            <>
              <IconButton label="Копіювати список" onClick={copy}>
                <Copy className="size-5" />
              </IconButton>
              <IconButton label="Поділитися списком" onClick={share}>
                <Share2 className="size-5" />
              </IconButton>
            </>
          ) : null
        }
      />

      {canEdit ? (
        <form
          className="mb-4 grid grid-cols-[1fr_64px_84px_48px] gap-2 max-sm:grid-cols-[1fr_84px_48px]"
          onSubmit={(e) => {
            e.preventDefault();
            addManual();
          }}
        >
          <label htmlFor="shop-name" className="sr-only">
            Що купити
          </label>
          <input
            id="shop-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Додати пункт вручну…"
            className="min-h-12 min-w-0 rounded-2xl max-sm:col-span-3 border border-border bg-surface px-4 text-[16px] placeholder:text-muted focus:border-accent focus:outline-none"
          />
          <label htmlFor="shop-qty" className="sr-only">
            Кількість
          </label>
          <input
            id="shop-qty"
            value={qtyRaw}
            onChange={(e) => setQtyRaw(e.target.value)}
            inputMode="decimal"
            className="min-h-12 w-16 rounded-2xl border border-border bg-surface text-center text-[16px] tabular focus:border-accent focus:outline-none"
          />
          <div className="w-[84px]">
            <input
              aria-label="Одиниця"
              list="shop-units"
              value={unit}
              maxLength={UNIT_MAX}
              autoComplete="off"
              onChange={(e) => setUnit(e.target.value)}
              onBlur={() => setUnit((u) => cleanUnit(u) || DEFAULT_UNIT)}
              className="min-h-12 w-full rounded-2xl border border-border bg-surface px-3 text-center text-[16px] focus:border-accent focus:outline-none"
            />
            <datalist id="shop-units">
              {[...UNITS.map((u) => u.id), ...customUnits(items.map((i) => i.unit))].map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </div>
          <IconButton label="Додати пункт" variant="primary" type="submit" disabled={!name.trim()} className="size-12 rounded-2xl">
            <Plus className="size-5" />
          </IconButton>
        </form>
      ) : null}

      {!loaded || !shoppingLoaded ? (
        <ListSkeleton rows={4} />
      ) : total === 0 && bought.length === 0 ? (
        <EmptyState
          icon={<ShoppingBasket />}
          title="Нічого не треба докуповувати"
          text="Сюди автоматично потрапляють товари, яких мало або які закінчились. Задайте товарам мінімум — і список складеться сам."
          action={
            canEdit ? (
              <Button variant="secondary" onClick={() => sheets.openAdd()}>
                <Plus aria-hidden className="size-5" /> Додати товар
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="flex flex-col gap-5">
          {autoVisible.length > 0 ? (
            <section aria-labelledby="auto-title">
              <SectionTitle>
                <span id="auto-title">Потрібно докупити</span>
              </SectionTitle>
              <Card className="divide-y divide-border">
                <AnimatePresence initial={false}>
                  {autoVisible.map((a) => (
                    <motion.div
                      key={a.key}
                      layout="position"
                      exit={{ opacity: 0, height: 0 }}
                      className="flex items-center gap-2 py-1.5 pr-4 pl-1.5"
                    >
                      <CheckButton
                        label={`Купив: ${a.name}`}
                        disabled={!canEdit}
                        onClick={() => openBought({ name: a.name, qty: a.qty, unit: a.unit, itemId: a.itemId, entryId: null })}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-fg">{a.name}</div>
                        <div className="flex items-center gap-1.5 text-[13px] text-muted">
                          <span
                            aria-hidden
                            className={cn('size-2 rounded-full', a.status === 'out' ? 'bg-danger' : 'bg-warn')}
                          />
                          {a.status === 'out' ? 'Закінчився' : 'Мало'} · {locationPath(locations, a.locationId)}
                        </div>
                      </div>
                      <div className="text-right text-lg font-semibold tabular">
                        {formatQty(a.qty)} <span className="text-sm font-medium text-muted">{a.unit}</span>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </Card>
            </section>
          ) : null}

          {manual.length > 0 ? (
            <section aria-labelledby="manual-title">
              <SectionTitle>
                <span id="manual-title">Додано вручну</span>
              </SectionTitle>
              <Card className="divide-y divide-border">
                {manual.map((e) => (
                  <div key={e.id} className="flex items-center gap-2 py-1.5 pr-2 pl-1.5">
                    <CheckButton
                      label={`Купив: ${e.name}`}
                      disabled={!canEdit}
                      onClick={() => openBought({ name: e.name, qty: e.qty, unit: e.unit, itemId: e.itemId ?? null, entryId: e.id })}
                    />
                    <div className="min-w-0 flex-1 truncate font-medium">{e.name}</div>
                    <div className="text-lg font-semibold tabular">
                      {formatQty(e.qty)} <span className="text-sm font-medium text-muted">{e.unit}</span>
                    </div>
                    {canEdit ? (
                      <IconButton label={`Прибрати «${e.name}»`} size="md" onClick={() => removeShoppingEntry(e)}>
                        <Trash2 className="size-[18px] text-muted" />
                      </IconButton>
                    ) : null}
                  </div>
                ))}
              </Card>
            </section>
          ) : null}

          {bought.length > 0 ? (
            <section aria-labelledby="bought-title">
              <SectionTitle
                action={
                  canEdit ? (
                    <Button variant="ghost" size="sm" onClick={() => clearChecked(bought)}>
                      Очистити
                    </Button>
                  ) : null
                }
              >
                <span id="bought-title">Куплено</span>
              </SectionTitle>
              <Card className="divide-y divide-border">
                {bought.map((e) => (
                  <div key={e.id} className="flex items-center gap-2 py-1.5 pr-4 pl-1.5 text-muted">
                    <CheckButton label={`Повернути в список: ${e.name}`} checked disabled={!canEdit} onClick={() => setChecked(e, false)} />
                    <div className="min-w-0 flex-1 truncate line-through">{e.name}</div>
                    <div className="tabular">
                      {formatQty(e.qty)} {e.unit}
                    </div>
                  </div>
                ))}
              </Card>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

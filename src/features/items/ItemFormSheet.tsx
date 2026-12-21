import { zodResolver } from '@hookform/resolvers/zod';
import { Camera, ChevronDown, Minus, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button, IconButton } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { FormScreen } from '@/components/ui/FormScreen';
import { CategoryForm } from '@/features/categories/CategorySheet';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { errorMessage } from '@/lib/errors';
import { formatQty, fromDateInputValue, toDateInputValue } from '@/lib/format';
import { findDuplicate, locationPath, toNameLower } from '@/lib/inventory';
import { photoToDataUrl } from '@/lib/photo';
import { applyDelta, parseQuantityInput, stepFor } from '@/lib/quantity';
import type { Item } from '@/lib/types';
import { customUnits, DEFAULT_UNIT, UNIT_MAX } from '@/lib/units';
import { UnitPicker } from '@/components/ui/UnitPicker';
import { cn } from '@/lib/cn';
import { BarcodesField } from '@/components/ui/BarcodesField';
import { joinBarcodes, parseBarcodes } from '@/lib/barcodes';
import { changeQty, createItem, newItemId, updateItem, type ItemInput } from './itemsApi';
import { sheets, useSheets, type AddPreset } from './sheetsStore';

const qtyString = (msg: string) =>
  z.string().refine((v) => parseQuantityInput(v) != null, { message: msg });
const optionalQty = z.string().refine((v) => v.trim() === '' || parseQuantityInput(v) != null, {
  message: 'Введіть число від 0',
});

const schema = z.object({
  name: z.string().trim().min(1, 'Вкажіть назву').max(120, 'Назва задовга (до 120 символів)'),
  categoryId: z.string().min(1, 'Оберіть категорію'),
  locationId: z.string().min(1, 'Оберіть локацію'),
  quantity: qtyString('Введіть кількість — число від 0'),
  unit: z
    .string()
    .trim()
    .min(1, 'Вкажіть одиницю')
    .max(UNIT_MAX, `Одиниця задовга (до ${UNIT_MAX} символів)`),
  minimum: qtyString('Введіть мінімум — число від 0'),
  target: optionalQty,
  expiresAt: z.string().refine((v) => v === '' || fromDateInputValue(v) != null, 'Некоректна дата'),
  price: optionalQty,
  barcode: z.string().max(1300, 'Забагато штрихкодів'),
  note: z.string().max(2000, 'Нотатка задовга'),
});

type FormValues = z.infer<typeof schema>;

function toInput(values: FormValues): ItemInput {
  return {
    name: values.name,
    categoryId: values.categoryId,
    locationId: values.locationId,
    quantity: parseQuantityInput(values.quantity) ?? 0,
    unit: values.unit.trim(),
    minimum: parseQuantityInput(values.minimum) ?? 0,
    target: values.target.trim() ? parseQuantityInput(values.target) : null,
    expiresAt: fromDateInputValue(values.expiresAt),
    price: values.price.trim() ? parseQuantityInput(values.price) : null,
    barcode: joinBarcodes(parseBarcodes(values.barcode)),
    note: values.note.trim() || null,
  };
}

const num = (v: number | null | undefined) =>
  v == null ? '' : formatQty(v).replace(/\u202f/g, '');

export function ItemFormSheet() {
  const preset = useSheets((s) => s.add);
  const editId = useSheets((s) => s.editId);
  const editing = useSpaceData((s) => s.items.find((i) => i.id === editId));
  const open = Boolean(preset) || Boolean(editId && editing);
  /** Поки показано питання про дубль, кнопка збереження в шапці не потрібна */
  const [asking, setAsking] = useState(false);
  const close = () => {
    sheets.closeAdd();
    sheets.closeEdit();
    setAsking(false);
  };
  return (
    <FormScreen
      open={open}
      onOpenChange={(o) => !o && close()}
      title={editing ? 'Редагувати товар' : 'Новий товар'}
      action={
        asking ? null : (
          <Button type="submit" form={FORM_ID}>
            {editing ? 'Зберегти' : 'Додати'}
          </Button>
        )
      }
    >
      {open ? (
        <ItemForm
          key={editing?.id ?? 'new'}
          item={editing ?? null}
          preset={preset ?? {}}
          onDone={close}
          onAskingChange={setAsking}
        />
      ) : null}
    </FormScreen>
  );
}

const FORM_ID = 'item-form';

function ItemForm({
  item,
  preset,
  onDone,
  onAskingChange,
}: {
  item: Item | null;
  preset: AddPreset;
  onDone: () => void;
  onAskingChange: (asking: boolean) => void;
}) {
  const items = useSpaceData((s) => s.items);
  const locations = useSpaceData((s) => s.locations);
  const categories = useSpaceData((s) => s.categories);
  /** Нове фото (data URL мініатюри) */
  const [photo, setPhotoData] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [newCategory, setNewCategory] = useState(false);
  /** Щойно створена категорія: обираємо її, щойно вона з’явиться у списку */
  const pendingCategory = useRef<string | null>(null);
  const [dupPrompt, setDupPromptState] = useState<{ dup: Item; values: FormValues } | null>(null);
  const setDupPrompt = (v: { dup: Item; values: FormValues } | null) => {
    setDupPromptState(v);
    onAskingChange(v != null);
  };
  const quantityRef = useRef<HTMLInputElement | null>(null);
  const previewUrl = photo;

  const defaultCategory = categories.find((c) => c.name === 'Інше')?.id ?? categories[0]?.id ?? '';
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: item
      ? {
          name: item.name,
          categoryId: item.categoryId,
          locationId: item.locationId,
          quantity: num(item.quantity),
          unit: item.unit,
          minimum: num(item.minimum),
          target: num(item.target),
          expiresAt: toDateInputValue(item.expiresAt),
          price: num(item.price),
          barcode: item.barcode ?? '',
          note: item.note ?? '',
        }
      : {
          name: preset.name ?? '',
          categoryId: defaultCategory,
          locationId: preset.locationId ?? locations[0]?.id ?? '',
          quantity: '1',
          unit: DEFAULT_UNIT,
          minimum: '0',
          target: '',
          expiresAt: '',
          price: '',
          barcode: preset.barcode ?? '',
          note: '',
        },
  });

  const quantityField = register('quantity');
  const [name, unit, qtyRaw, locationId, barcodeRaw] = useWatch({
    control,
    name: ['name', 'unit', 'quantity', 'locationId', 'barcode'],
  });
  const nameLower = toNameLower(name ?? '');
  const sameName = nameLower
    ? items.filter((i) => !i.deletedAt && i.id !== item?.id && i.nameLower === nameLower)
    : [];
  const step = stepFor(unit);
  /** «Більше деталей»: ціна, штрихкоди, нотатка, фото — відкрито, якщо там уже щось є */
  const [more, setMore] = useState(() =>
    Boolean(preset.barcode || item?.price != null || item?.barcode || item?.note || item?.photoUrl),
  );
  // Помилка в прихованому полі — розгортаємо, щоб її було видно
  const showMore = more || Boolean(errors.price || errors.barcode || errors.note);
  useEffect(() => {
    const id = pendingCategory.current;
    if (id && categories.some((c) => c.id === id)) {
      setValue('categoryId', id, { shouldValidate: true });
      pendingCategory.current = null;
    }
  }, [categories, setValue]);
  const unitSuggestions = useMemo(
    () => customUnits(items.filter((i) => !i.deletedAt).map((i) => i.unit)),
    [items],
  );
  const names = useMemo(
    () => [...new Set(items.filter((i) => !i.deletedAt).map((i) => i.name))].slice(0, 300),
    [items],
  );

  const photoField = (): { photoUrl?: string | null } =>
    photo ? { photoUrl: photo } : removePhoto ? { photoUrl: null } : {};

  const save = (values: FormValues, force = false) => {
    const input = { ...toInput(values), ...photoField() };
    if (item) {
      updateItem(item, input);
      toast.success('Зміни збережено');
      onDone();
      return;
    }
    if (!force) {
      const dup = findDuplicate(items, {
        nameLower: toNameLower(input.name),
        unit: input.unit,
        locationId: input.locationId,
      });
      if (dup) {
        setDupPrompt({ dup, values });
        return;
      }
    }
    const id = newItemId();
    createItem(input, id);
    toast.success(`«${input.name.trim()}» додано`);
    onDone();
  };

  if (dupPrompt) {
    const qty = parseQuantityInput(dupPrompt.values.quantity) ?? 0;
    const loc = locationPath(locations, dupPrompt.dup.locationId);
    return (
      <div className="flex flex-col gap-4 py-2" role="alertdialog" aria-labelledby="dup-title">
        <h3 id="dup-title" className="text-lg font-semibold">
          Такий товар уже є в «{loc}»
        </h3>
        <p className="text-muted">
          «{dupPrompt.dup.name}» — зараз {formatQty(dupPrompt.dup.quantity)} {dupPrompt.dup.unit}.
          Збільшити кількість на {formatQty(qty)} {dupPrompt.dup.unit}?
        </p>
        <Button
          size="lg"
          block
          onClick={() => {
            changeQty(dupPrompt.dup, qty);
            toast.success(`«${dupPrompt.dup.name}»: +${formatQty(qty)} ${dupPrompt.dup.unit}`);
            onDone();
          }}
        >
          Збільшити на {formatQty(qty)}
        </Button>
        <Button size="lg" variant="secondary" block onClick={() => save(dupPrompt.values, true)}>
          Створити окремий товар
        </Button>
        <Button variant="ghost" block onClick={() => setDupPrompt(null)}>
          Назад до форми
        </Button>
      </div>
    );
  }

  return (
    <form
      id={FORM_ID}
      className="flex flex-col gap-5"
      onSubmit={handleSubmit((v) => save(v))}
      noValidate
    >
      <Field
        label="Назва"
        error={errors.name?.message}
        hint={
          sameName.length > 0
            ? `Уже є: ${sameName.map((i) => `${locationPath(locations, i.locationId)} — ${formatQty(i.quantity)} ${i.unit}`).join('; ')}`
            : undefined
        }
      >
        {(p) => (
          <Input
            {...p}
            {...register('name')}
            autoFocus={!item && !preset.name}
            onKeyDown={(e) => {
              // «Далі» на клавіатурі веде до кількості, а не відправляє форму
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                quantityRef.current?.focus();
              }
            }}
            className="min-h-13 text-lg font-medium"
            list="item-names"
            autoComplete="off"
            enterKeyHint="next"
            placeholder="Напр., Гречка"
          />
        )}
      </Field>
      <datalist id="item-names">
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      <div className="flex flex-col gap-3">
        <Field label="Кількість" error={errors.quantity?.message}>
          {(p) => (
            <div className="flex items-center gap-1.5">
              <IconButton
                label="Менше"
                variant="secondary"
                onClick={() =>
                  setValue(
                    'quantity',
                    num(applyDelta(parseQuantityInput(qtyRaw ?? '') ?? 0, -step)),
                    { shouldValidate: true },
                  )
                }
              >
                <Minus className="size-5" />
              </IconButton>
              <Input
                {...p}
                {...quantityField}
                ref={(el) => {
                  quantityField.ref(el);
                  quantityRef.current = el;
                }}
                inputMode="decimal"
                className="tabular text-center text-lg font-semibold"
              />
              <IconButton
                label="Більше"
                variant="secondary"
                onClick={() =>
                  setValue(
                    'quantity',
                    num(applyDelta(parseQuantityInput(qtyRaw ?? '') ?? 0, step)),
                    { shouldValidate: true },
                  )
                }
              >
                <Plus className="size-5" />
              </IconButton>
            </div>
          )}
        </Field>
        <UnitPicker
          value={unit ?? ''}
          onChange={(u) => setValue('unit', u, { shouldValidate: true })}
          suggestions={unitSuggestions}
          error={errors.unit?.message}
        />
      </div>

      <Section title="Де і що">
        <div className="grid grid-cols-2 gap-3">
          <Field
            label="Категорія"
            error={errors.categoryId?.message}
            hint={
              newCategory ? undefined : (
                <button
                  type="button"
                  className="text-accent-text font-medium"
                  onClick={() => setNewCategory(true)}
                >
                  + Нова категорія
                </button>
              )
            }
          >
            {(p) => (
              <Select {...p} {...register('categoryId')}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.emoji} {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Локація" error={errors.locationId?.message}>
            {(p) => (
              <Select {...p} {...register('locationId')} disabled={Boolean(item)}>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {locationPath(locations, l.id)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {newCategory ? (
          <div className="border-border bg-surface-2/60 rounded-3xl border p-4">
            <h3 className="mb-3 font-semibold">Нова категорія</h3>
            <CategoryForm
              category={null}
              compact
              onCancel={() => setNewCategory(false)}
              onDone={(id) => {
                setNewCategory(false);
                pendingCategory.current = id;
              }}
            />
          </div>
        ) : null}
        {item && locationId === item.locationId ? (
          <p className="text-muted -mt-2 text-sm">
            Щоб змінити локацію, скористайтеся кнопкою{' '}
            <button
              type="button"
              className="text-accent-text font-medium underline underline-offset-2"
              onClick={() => {
                onDone();
                sheets.openMove(item.id);
              }}
            >
              «Перемістити»
            </button>
            .
          </p>
        ) : null}
      </Section>

      <Section title="Запас і термін">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Мінімум" hint="Нижче — «мало»" error={errors.minimum?.message}>
            {(p) => (
              <Input {...p} {...register('minimum')} inputMode="decimal" className="tabular" />
            )}
          </Field>
          <Field label="Бажаний запас" optional error={errors.target?.message}>
            {(p) => (
              <Input
                {...p}
                {...register('target')}
                inputMode="decimal"
                placeholder="—"
                className="tabular"
              />
            )}
          </Field>
        </div>
        <Field
          label="Придатний до"
          optional
          hint="Товар з’явиться в «Термінах»"
          error={errors.expiresAt?.message}
        >
          {(p) => <Input {...p} {...register('expiresAt')} type="date" />}
        </Field>
      </Section>

      <div className="border-border rounded-3xl border">
        <button
          type="button"
          aria-expanded={showMore}
          aria-controls="item-more"
          onClick={() => setMore(!showMore)}
          className="flex min-h-13 w-full items-center gap-3 px-4 text-left"
        >
          <span className="flex-1">
            <span className="block font-semibold">Більше деталей</span>
            <span className="text-muted block text-sm">Ціна, штрихкоди, нотатка, фото</span>
          </span>
          <ChevronDown
            aria-hidden
            className={cn('text-muted size-5 transition-transform', showMore && 'rotate-180')}
          />
        </button>
        {showMore ? (
          <div id="item-more" className="border-border flex flex-col gap-4 border-t px-4 pt-4 pb-4">
            <Field className="max-w-48" label="Ціна, ₴" optional error={errors.price?.message}>
              {(p) => (
                <Input
                  {...p}
                  {...register('price')}
                  inputMode="decimal"
                  placeholder="—"
                  className="tabular"
                />
              )}
            </Field>
            <BarcodesField
              value={barcodeRaw ?? ''}
              onChange={(v) => setValue('barcode', v, { shouldValidate: true, shouldDirty: true })}
              error={errors.barcode?.message}
            />
            <Field label="Нотатка" optional error={errors.note?.message}>
              {(p) => (
                <Textarea
                  {...p}
                  {...register('note')}
                  rows={2}
                  placeholder="Де саме лежить, бренд, нюанси…"
                />
              )}
            </Field>
            <div className="flex items-center gap-3">
              {previewUrl || (item?.photoUrl && !removePhoto) ? (
                <div className="relative">
                  <img
                    src={previewUrl ?? item?.photoUrl ?? ''}
                    alt="Фото товару"
                    className="size-20 rounded-2xl object-cover"
                  />
                  <IconButton
                    label="Прибрати фото"
                    size="sm"
                    variant="secondary"
                    className="absolute -top-2 -right-2 size-8 shadow"
                    onClick={() => {
                      setPhotoData(null);
                      setRemovePhoto(true);
                    }}
                  >
                    <X className="size-4" />
                  </IconButton>
                </div>
              ) : null}
              <label className="border-border-strong text-fg hover:bg-surface-2 focus-within:outline-accent inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border border-dashed px-4 text-[15px] font-medium focus-within:outline-2">
                <Camera aria-hidden className="text-muted size-5" />
                {previewUrl || item?.photoUrl ? 'Змінити фото' : 'Додати фото'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      photoToDataUrl(file)
                        .then((url) => {
                          setPhotoData(url);
                          setRemovePhoto(false);
                        })
                        .catch((err: unknown) =>
                          toast.error('Не вдалося обробити фото', {
                            description: errorMessage(err),
                          }),
                        );
                    }
                  }}
                />
              </label>
            </div>
          </div>
        ) : null}
      </div>

      <Button type="submit" size="lg" block className="mt-1">
        {item ? 'Зберегти' : 'Додати товар'}
      </Button>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-muted text-sm font-semibold tracking-wide uppercase">{title}</h3>
      {children}
    </section>
  );
}

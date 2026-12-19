import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Field, Input, Select } from '@/components/ui/Field';
import { Sheet } from '@/components/ui/Sheet';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { cn } from '@/lib/cn';
import { locationPath, locationWithDescendants } from '@/lib/inventory';
import { PALETTE } from '@/lib/palette';
import type { Location } from '@/lib/types';
import { LOCATION_ICONS } from './iconMap';
import { LocationIcon } from './icons';
import { useLocationSheet } from './locationSheetStore';
import { createLocation, updateLocation } from './locationsApi';

export function LocationSheet() {
  const target = useLocationSheet((s) => s.target);
  const location = useSpaceData((s) => s.locations.find((l) => l.id === target));
  const open = target === 'new' || Boolean(location);
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && useLocationSheet.setState({ target: null })}
      title={location ? 'Редагувати локацію' : 'Нова локація'}
    >
      {open ? <LocationForm key={target ?? ''} location={location ?? null} /> : null}
    </Sheet>
  );
}

function LocationForm({ location }: { location: Location | null }) {
  const locations = useSpaceData((s) => s.locations);
  const [name, setName] = useState(location?.name ?? '');
  const [icon, setIcon] = useState(location?.icon ?? 'box');
  const [color, setColor] = useState(location?.color ?? PALETTE[locations.length % PALETTE.length]!);
  const [parentId, setParentId] = useState<string>(location?.parentId ?? '');
  const [error, setError] = useState<string | null>(null);
  // Не можна вкладати локацію саму в себе чи у власних нащадків
  const forbidden = location ? locationWithDescendants(locations, location.id) : new Set<string>();

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('Вкажіть назву');
    if (trimmed.length > 40) return setError('Назва до 40 символів');
    const duplicate = locations.some(
      (l) => l.id !== location?.id && l.name.toLocaleLowerCase('uk') === trimmed.toLocaleLowerCase('uk') && (l.parentId ?? '') === parentId,
    );
    if (duplicate) return setError('Локація з такою назвою вже є');
    const input = { name: trimmed, icon, color, parentId: parentId || null };
    if (location) {
      updateLocation(location, input);
      toast.success('Локацію збережено');
    } else {
      const id = createLocation(input, locations.length);
      useLocationSheet.getState().onCreated?.(id);
      toast.success(`Локацію «${trimmed}» створено`);
    }
    useLocationSheet.setState({ target: null });
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      noValidate
    >
      <Field label="Назва" error={error ?? undefined}>
        {(p) => (
          <Input
            {...p}
            value={name}
            autoFocus
            maxLength={40}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="Напр., Комора, Гараж, Холодильник"
          />
        )}
      </Field>
      <Field label="Усередині" optional hint="Для вкладених місць: «Дім → Кухня → Шафа 2»">
        {(p) => (
          <Select {...p} value={parentId} onChange={(e) => setParentId(e.target.value)}>
            <option value="">— верхній рівень —</option>
            {locations
              .filter((l) => !forbidden.has(l.id))
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {locationPath(locations, l.id)}
                </option>
              ))}
          </Select>
        )}
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Іконка</legend>
        <div role="radiogroup" aria-label="Іконка" className="grid grid-cols-6 gap-2 sm:grid-cols-8">
          {Object.entries(LOCATION_ICONS).map(([key, def]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={icon === key}
              aria-label={def.label}
              title={def.label}
              onClick={() => setIcon(key)}
              className={cn(
                'flex aspect-square min-h-11 items-center justify-center rounded-2xl border transition-colors',
                icon === key ? 'border-transparent text-white' : 'border-border bg-surface text-fg hover:bg-surface-2',
              )}
              style={icon === key ? { backgroundColor: color } : undefined}
            >
              <LocationIcon icon={key} className="size-5" />
            </button>
          ))}
        </div>
      </fieldset>
      <ColorPicker value={color} onChange={setColor} />
      <Button type="submit" size="lg" block>
        {location ? 'Зберегти' : 'Створити локацію'}
      </Button>
    </form>
  );
}

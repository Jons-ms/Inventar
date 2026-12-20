import { useId, useState } from 'react';
import { cn } from '@/lib/cn';
import { BASE_UNIT_IDS, cleanUnit, UNIT_MAX, UNITS } from '@/lib/units';

/**
 * Одиниця: базові варіанти чипами + поле для власного позначення («уп», «пляшка», «рулон»).
 * Власні одиниці, які вже є в товарах, підказуються.
 */
export function UnitPicker({
  value,
  onChange,
  suggestions = [],
  label = 'Одиниця',
  error,
}: {
  value: string;
  onChange: (unit: string) => void;
  suggestions?: readonly string[];
  label?: string;
  error?: string;
}) {
  const id = useId();
  const isBase = BASE_UNIT_IDS.includes(value);
  const [custom, setCustom] = useState(isBase ? '' : value);

  const chip = (active: boolean) =>
    cn(
      'inline-flex min-h-10 min-w-11 items-center justify-center rounded-full border px-3 text-[15px] font-medium transition-colors',
      active ? 'border-accent bg-accent text-accent-fg' : 'border-border bg-surface text-fg hover:bg-surface-2',
    );

  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap items-center gap-1.5">
        {UNITS.map((u) => (
          <button
            key={u.id}
            type="button"
            title={u.title}
            aria-pressed={value === u.id}
            onClick={() => onChange(u.id)}
            className={chip(value === u.id)}
          >
            {u.label}
          </button>
        ))}
        {suggestions
          .filter((s) => !BASE_UNIT_IDS.includes(s))
          .slice(0, 6)
          .map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={value === s}
              onClick={() => {
                setCustom(s);
                onChange(s);
              }}
              className={chip(value === s)}
            >
              {s}
            </button>
          ))}
        <label htmlFor={id} className="sr-only">
          Своя одиниця
        </label>
        <input
          id={id}
          value={custom}
          maxLength={UNIT_MAX}
          autoComplete="off"
          placeholder="своя…"
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setCustom(e.target.value);
            const next = cleanUnit(e.target.value);
            if (next) onChange(next);
          }}
          onBlur={() => setCustom((c) => cleanUnit(c))}
          className={cn(
            'min-h-10 w-24 rounded-full border px-3.5 text-[15px] placeholder:text-faint focus:border-accent focus:outline-none',
            !isBase && value ? 'border-accent bg-accent-soft font-medium text-accent-text' : 'border-dashed border-border-strong bg-surface',
          )}
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

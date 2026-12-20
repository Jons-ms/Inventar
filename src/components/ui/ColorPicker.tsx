import { Check, Pipette } from 'lucide-react';
import { PALETTE } from '@/lib/palette';
import { cn } from '@/lib/cn';

export function ColorPicker({
  value,
  onChange,
  label = 'Колір',
}: {
  value: string;
  onChange: (color: string) => void;
  label?: string;
}) {
  const custom = !PALETTE.some((c) => c.toLowerCase() === value.toLowerCase());
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {PALETTE.map((color, i) => {
          const active = color.toLowerCase() === value.toLowerCase();
          return (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`Колір ${i + 1}`}
              onClick={() => onChange(color)}
              className={cn(
                'flex size-11 items-center justify-center rounded-full text-white transition-transform active:scale-90',
                active && 'ring-2 ring-fg ring-offset-2 ring-offset-elevated',
              )}
              style={{ backgroundColor: color }}
            >
              {active ? <Check className="size-5" aria-hidden /> : null}
            </button>
          );
        })}
        <label
          title="Свій колір"
          className={cn(
            'relative flex size-11 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-border-strong text-muted focus-within:outline-2 focus-within:outline-accent',
            custom && 'border-solid border-transparent text-white ring-2 ring-fg ring-offset-2 ring-offset-elevated',
          )}
          style={custom ? { backgroundColor: value } : { background: 'conic-gradient(#d9534f, #c9932c, #5d8f3a, #2f8f83, #3b82c4, #7a6fb0, #b0569a, #d9534f)' }}
        >
          <span className="sr-only">Свій колір</span>
          {custom ? <Check className="size-5" aria-hidden /> : <Pipette className="size-5 text-white drop-shadow" aria-hidden />}
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#1f7d59'}
            onChange={(e) => onChange(e.target.value.toLowerCase())}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>
    </fieldset>
  );
}

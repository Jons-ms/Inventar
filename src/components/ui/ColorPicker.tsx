import { Check } from 'lucide-react';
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
      </div>
    </fieldset>
  );
}

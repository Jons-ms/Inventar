import { Minus, Plus } from 'lucide-react';
import { useEffect } from 'react';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { useHoldRepeat } from '@/hooks/useHoldRepeat';
import { cn } from '@/lib/cn';
import { formatQty } from '@/lib/format';
import { stepFor } from '@/lib/quantity';
import type { Item } from '@/lib/types';
import { displayQty, flush, stepQty, syncItem, usePendingFor } from './pendingQty';
import { sheets } from './sheetsStore';

interface Props {
  item: Item;
  canEdit: boolean;
  size?: 'md' | 'lg';
}

/**
 * −/+ з автоповтором: тап ±1 крок, утримання 0,5 с — повтор кожні 0,2 с.
 * Тап по числу відкриває введення точної кількості.
 */
export function QuantityStepper({ item, canEdit, size = 'md' }: Props) {
  const pending = usePendingFor(item.id);
  const qty = displayQty(item, pending);
  const step = stepFor(item.unit);

  useEffect(() => {
    syncItem(item);
  }, [item]);

  const minus = useHoldRepeat(() => stepQty(item, -step), {
    onEnd: () => undefined,
    disabled: !canEdit || qty <= 0,
  });
  const plus = useHoldRepeat(() => stepQty(item, step), {
    onEnd: () => undefined,
    disabled: !canEdit,
  });

  const lg = size === 'lg';
  const btn = cn(
    'flex shrink-0 items-center justify-center rounded-full text-fg transition-[background-color,transform] duration-100 touch-none-select active:scale-90 disabled:opacity-35 disabled:active:scale-100',
    lg ? 'size-14 bg-surface hover:bg-surface-3' : 'size-11 hover:bg-surface-3',
  );

  return (
    <div
      className={cn(
        'flex items-center rounded-full bg-surface-2',
        lg ? 'gap-2 p-1.5' : 'p-0.5',
      )}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {canEdit ? (
        <button
          type="button"
          aria-label={`Зменшити: ${item.name}`}
          className={btn}
          disabled={qty <= 0}
          {...minus}
          onBlur={() => flush(item.id)}
        >
          <Minus className={lg ? 'size-6' : 'size-5'} strokeWidth={2.25} />
        </button>
      ) : null}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (canEdit) sheets.openQty(item.id);
        }}
        disabled={!canEdit}
        className={cn(
          'flex items-center justify-center gap-1 rounded-full px-1 leading-none font-semibold text-fg disabled:cursor-default',
          lg ? 'min-w-28 text-4xl' : 'min-h-11 min-w-14 text-lg',
          canEdit && 'hover:bg-surface-3',
        )}
      >
        <AnimatedNumber value={qty} format={formatQty} />{' '}
        <span className={cn('font-medium text-muted', lg ? 'mt-2 text-base' : 'mt-1 text-xs')}>{item.unit}</span>
        <span className="sr-only">{canEdit ? ' — кількість, ввести точне значення' : ' — кількість'}</span>
      </button>
      {canEdit ? (
        <button
          type="button"
          aria-label={`Збільшити: ${item.name}`}
          className={btn}
          {...plus}
          onBlur={() => flush(item.id)}
        >
          <Plus className={lg ? 'size-6' : 'size-5'} strokeWidth={2.25} />
        </button>
      ) : null}
    </div>
  );
}

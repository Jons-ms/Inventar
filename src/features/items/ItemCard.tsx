import { ArrowRightLeft, Check, MapPin, Plus, Trash2 } from 'lucide-react';
import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import { memo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { stepFor } from '@/lib/quantity';
import { stockStatus } from '@/lib/status';
import type { Category, Item } from '@/lib/types';
import { stepQty } from './pendingQty';
import { QuantityStepper } from './QuantityStepper';
import { StatusBadges } from './StatusBadges';
import { sheets } from './sheetsStore';
import { deleteWithUndo } from './deleteWithUndo';

interface Props {
  item: Item;
  category?: Category;
  locationLabel?: string | null;
  canEdit: boolean;
  selected?: boolean;
  onOpen: (item: Item) => void;
  /** Режим масового вибору */
  selectMode?: boolean;
  checked?: boolean;
  onToggle?: (item: Item) => void;
}

const ACTIONS_WIDTH = 168;
const PLUS_THRESHOLD = 72;

/**
 * Картка товару. Свайп вліво відкриває «Перемістити / Видалити», свайп вправо — «+1».
 * Ці дії дублюються в деталях товару, тож картка повністю доступна з клавіатури.
 */
export const ItemCard = memo(function ItemCard({
  item,
  category,
  locationLabel,
  canEdit,
  selected,
  onOpen,
  selectMode,
  checked,
  onToggle,
}: Props) {
  const x = useMotionValue(0);
  const [open, setOpen] = useState(false);
  const dragged = useRef(false);
  const plusOpacity = useTransform(x, [0, PLUS_THRESHOLD], [0, 1]);
  const actionsOpacity = useTransform(x, [-ACTIONS_WIDTH, -24, 0], [1, 0.4, 0]);
  const status = stockStatus(item);

  const close = () => {
    setOpen(false);
    void animate(x, 0, { type: 'spring', stiffness: 500, damping: 40 });
  };

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const offset = info.offset.x;
    if (offset > PLUS_THRESHOLD && canEdit) {
      stepQty(item, stepFor(item.unit));
      close();
    } else if (offset < -60 && canEdit) {
      setOpen(true);
      void animate(x, -ACTIONS_WIDTH, { type: 'spring', stiffness: 500, damping: 40 });
    } else {
      close();
    }
    window.setTimeout(() => (dragged.current = false), 0);
  };

  return (
    <div className="relative">
      {canEdit ? (
        <>
          <motion.div
            aria-hidden
            style={{ opacity: plusOpacity }}
            className="absolute inset-0 flex items-center rounded-[var(--radius-card)] bg-accent pl-6 text-accent-fg"
          >
            <Plus className="size-6" strokeWidth={2.5} />
            <span className="ml-1 text-lg font-semibold">1</span>
          </motion.div>
          <motion.div
            style={{ opacity: actionsOpacity }}
            className="absolute inset-y-0 right-0 flex items-stretch gap-1.5 py-1 pr-1"
            aria-hidden={!open}
          >
            <button
              type="button"
              tabIndex={open ? 0 : -1}
              onClick={() => {
                close();
                sheets.openMove(item.id);
              }}
              className="flex w-[78px] flex-col items-center justify-center gap-1 rounded-2xl bg-info-soft text-xs font-semibold text-info-text"
            >
              <ArrowRightLeft className="size-5" aria-hidden />
              Перемістити
            </button>
            <button
              type="button"
              tabIndex={open ? 0 : -1}
              onClick={() => {
                close();
                deleteWithUndo(item);
              }}
              className="flex w-[78px] flex-col items-center justify-center gap-1 rounded-2xl bg-danger text-xs font-semibold text-danger-fg"
            >
              <Trash2 className="size-5" aria-hidden />
              Видалити
            </button>
          </motion.div>
        </>
      ) : null}

      <motion.article
        aria-label={item.name}
        drag={canEdit && !selectMode ? 'x' : false}
        dragDirectionLock
        dragConstraints={{ left: -ACTIONS_WIDTH, right: 96 }}
        dragElastic={0.12}
        dragMomentum={false}
        onDragStart={() => (dragged.current = true)}
        onDragEnd={onDragEnd}
        style={{ x, touchAction: 'pan-y' }}
        className={cn(
          'relative flex items-center gap-3 rounded-[var(--radius-card)] border bg-surface py-2.5 pr-2 pl-3 shadow-card transition-[border-color,box-shadow] duration-150',
          selected || checked ? 'border-accent ring-2 ring-accent/25' : 'border-border',
        )}
      >
        <span
          aria-hidden
          className="w-1.5 self-stretch rounded-full"
          style={{ backgroundColor: category?.color ?? 'var(--border-strong)' }}
        />
        <button
          type="button"
          aria-pressed={selectMode ? Boolean(checked) : undefined}
          onClick={() => {
            if (selectMode) {
              onToggle?.(item);
              return;
            }
            if (dragged.current) return;
            if (open) {
              close();
              return;
            }
            onOpen(item);
          }}
          className="flex min-h-12 min-w-0 flex-1 flex-col items-start justify-center gap-1 rounded-xl text-left"
        >
          <span
            className={cn(
              'w-full truncate text-[16px] leading-snug font-semibold',
              status === 'out' ? 'text-muted' : 'text-fg',
            )}
          >
            {item.name}
          </span>
          <span className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
            {category ? (
              <span className="inline-flex items-center gap-1 truncate">
                <span aria-hidden>{category.emoji}</span>
                {category.name}
              </span>
            ) : null}
            {locationLabel ? (
              <span className="inline-flex items-center gap-0.5 truncate">
                <MapPin aria-hidden className="size-3.5" />
                {locationLabel}
              </span>
            ) : null}
            <StatusBadges item={item} />
          </span>
          <span className="sr-only">{selectMode ? ' — вибрати' : ' — відкрити деталі'}</span>
        </button>
        {selectMode ? (
          <span
            aria-hidden
            className={cn(
              'mr-2 flex size-7 shrink-0 items-center justify-center rounded-full border-2',
              checked ? 'border-accent bg-accent text-accent-fg' : 'border-border-strong',
            )}
          >
            {checked ? <Check className="size-4" strokeWidth={3} /> : null}
          </span>
        ) : (
          <QuantityStepper item={item} canEdit={canEdit} />
        )}
      </motion.article>
    </div>
  );
});

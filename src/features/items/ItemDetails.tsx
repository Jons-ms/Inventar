import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  ArrowRightLeft,
  Combine,
  CalendarClock,
  MapPin,
  Pencil,
  ShoppingCart,
  StickyNote,
  Tag,
  Trash2,
  Barcode,
  Target,
  TriangleAlert,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { describeEntry } from '@/features/history/describe';
import { toHistoryEntry } from '@/features/history/historyApi';
import { addShoppingEntry } from '@/features/shopping/shoppingApi';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { useSpaces } from '@/features/spaces/spacesStore';
import { db } from '@/lib/firebase';
import { formatDate, formatExpiry, formatPrice, formatQty, formatRelative } from '@/lib/format';
import { locationPath } from '@/lib/inventory';
import { toBuyQty } from '@/lib/shopping';
import { daysUntil } from '@/lib/status';
import type { HistoryEntry, Item } from '@/lib/types';
import { parseBarcodes } from '@/lib/barcodes';
import { deleteWithUndo } from './deleteWithUndo';
import { QuantityStepper } from './QuantityStepper';
import { StatusBadges } from './StatusBadges';
import { sheets } from './sheetsStore';

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <span aria-hidden className="mt-0.5 text-muted [&>svg]:size-[18px]">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] text-muted">{label}</div>
        <div className="text-[15px] break-words text-fg">{children}</div>
      </div>
    </div>
  );
}

function useItemHistory(itemId: string): HistoryEntry[] {
  const spaceId = useSpaces((s) => s.currentSpaceId);
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  useEffect(() => {
    if (!spaceId) return;
    const q = query(
      collection(db, 'spaces', spaceId, 'history'),
      where('itemId', '==', itemId),
      orderBy('at', 'desc'),
      limit(5),
    );
    return onSnapshot(
      q,
      (snap) => setEntries(snap.docs.map(toHistoryEntry)),
      () => setEntries([]),
    );
  }, [spaceId, itemId]);
  return entries;
}

export function ItemDetails({ item, canEdit, onClose }: { item: Item; canEdit: boolean; onClose?: () => void }) {
  const locations = useSpaceData((s) => s.locations);
  const category = useSpaceData((s) => s.categories.find((c) => c.id === item.categoryId));
  const members = useSpaceData((s) => s.members);
  const history = useItemHistory(item.id);
  const updatedBy = members.find((m) => m.uid === item.updatedBy)?.name;
  const toBuy = toBuyQty(item);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-4">
        {item.photoUrl ? (
          <img src={item.photoUrl} alt="" className="size-20 shrink-0 rounded-2xl object-cover" />
        ) : (
          <span
            aria-hidden
            className="flex size-16 shrink-0 items-center justify-center rounded-2xl text-3xl"
            style={{ backgroundColor: `${category?.color ?? '#888'}22` }}
          >
            {category?.emoji ?? '📦'}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-xl leading-tight font-bold break-words text-fg">{item.name}</h2>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted">
            <MapPin aria-hidden className="size-3.5" />
            {locationPath(locations, item.locationId)}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatusBadges item={item} />
          </div>
        </div>
      </div>

      <div className="flex justify-center">
        <QuantityStepper item={item} canEdit={canEdit} size="lg" />
      </div>

      {canEdit ? (
        <div className="grid grid-cols-4 gap-2">
          {[
            {
              label: 'Змінити',
              icon: <Pencil />,
              onClick: () => {
                onClose?.();
                sheets.openEdit(item.id);
              },
            },
            {
              label: 'Перемістити',
              icon: <ArrowRightLeft />,
              onClick: () => {
                onClose?.();
                sheets.openMove(item.id);
              },
            },
            {
              label: 'У покупки',
              icon: <ShoppingCart />,
              onClick: () => {
                addShoppingEntry({ name: item.name, qty: toBuy > 0 ? toBuy : 1, unit: item.unit, itemId: item.id });
                toast.success(`«${item.name}» додано до покупок`);
              },
            },
            {
              label: 'Видалити',
              icon: <Trash2 />,
              onClick: () => {
                onClose?.();
                deleteWithUndo(item);
              },
              danger: true,
            },
          ].map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={a.onClick}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold transition-colors [&>svg]:size-5 ${
                a.danger ? 'bg-danger-soft text-danger-text hover:brightness-95' : 'bg-surface-2 text-fg hover:bg-surface-3'
              }`}
            >
              {a.icon}
              {a.label}
            </button>
          ))}
        </div>
      ) : null}
      {canEdit ? (
        <button
          type="button"
          onClick={() => {
            onClose?.();
            sheets.openMerge(item.id);
          }}
          className="-mt-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl text-sm font-medium text-muted hover:bg-surface-2 hover:text-fg"
        >
          <Combine aria-hidden className="size-4" />
          Об’єднати з іншим товаром
        </button>
      ) : null}

      <div className="divide-y divide-border rounded-2xl border border-border bg-surface px-4">
        <Row icon={<Tag />} label="Категорія">
          {category ? `${category.emoji} ${category.name}` : '—'}
        </Row>
        <Row icon={<TriangleAlert />} label="Мінімум">
          {item.minimum > 0 ? `${formatQty(item.minimum)} ${item.unit}` : 'не задано — товар не «закінчується»'}
        </Row>
        {item.target ? (
          <Row icon={<Target />} label="Бажаний запас">
            {formatQty(item.target)} {item.unit}
          </Row>
        ) : null}
        {toBuy > 0 ? (
          <Row icon={<ShoppingCart />} label="Докупити">
            {formatQty(toBuy)} {item.unit}
          </Row>
        ) : null}
        {item.expiresAt ? (
          <Row icon={<CalendarClock />} label="Придатний до">
            {formatDate(item.expiresAt)} · {formatExpiry(daysUntil(item.expiresAt))}
          </Row>
        ) : null}
        {item.price != null ? (
          <Row icon={<Tag />} label="Ціна">
            {formatPrice(item.price)}
          </Row>
        ) : null}
        {item.barcode ? (
          <Row icon={<Barcode />} label={parseBarcodes(item.barcode).length > 1 ? 'Штрихкоди' : 'Штрихкод'}>
            <span className="flex flex-wrap gap-x-3 tabular">
              {parseBarcodes(item.barcode).map((c) => (
                <span key={c}>{c}</span>
              ))}
            </span>
          </Row>
        ) : null}
        {item.note ? (
          <Row icon={<StickyNote />} label="Нотатка">
            {item.note}
          </Row>
        ) : null}
      </div>

      <section aria-labelledby="item-history">
        <h3 id="item-history" className="mb-2 text-[13px] font-semibold tracking-wide text-muted uppercase">
          Останні зміни
        </h3>
        {history.length === 0 ? (
          <p className="text-sm text-muted">Поки що змін немає.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {history.map((e) => {
              const d = describeEntry(e);
              return (
                <li key={e.id} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0">
                    <span className="font-medium text-fg">{e.userName}</span>{' '}
                    <span className="text-fg">{d.action}</span>
                    {d.detail ? <span className="text-muted"> · {d.detail}</span> : null}
                  </span>
                  <span className="shrink-0 text-xs text-muted">{e.at ? formatRelative(e.at) : ''}</span>
                </li>
              );
            })}
          </ul>
        )}
        {item.updatedAt ? (
          <p className="mt-3 text-xs text-muted">
            Оновлено {formatRelative(item.updatedAt)}
            {updatedBy ? ` · ${updatedBy}` : ''}
          </p>
        ) : null}
      </section>
      {onClose ? (
        <Button variant="ghost" className="lg:hidden" onClick={onClose}>
          Закрити
        </Button>
      ) : null}
    </div>
  );
}

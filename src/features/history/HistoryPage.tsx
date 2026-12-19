import { getDocs, onSnapshot, type DocumentData, type QueryDocumentSnapshot } from 'firebase/firestore';
import {
  ArrowRightLeft,
  History as HistoryIcon,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select } from '@/components/ui/Field';
import { Card, PageHeader } from '@/components/ui/Section';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/features/auth/authStore';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { useCanEdit, useSpaces } from '@/features/spaces/spacesStore';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/errors';
import { formatDate, formatTime } from '@/lib/format';
import type { HistoryEntry } from '@/lib/types';
import { describeEntry } from './describe';
import {
  canUndo,
  HISTORY_PAGE_SIZE,
  historyQuery,
  toHistoryEntry,
  undoEntry,
  type HistoryFilter,
  type Period,
} from './historyApi';

function entryIcon(e: HistoryEntry): { icon: ReactNode; tone: string } {
  switch (e.type) {
    case 'create':
      return { icon: <PackagePlus />, tone: 'bg-accent-soft text-accent-text' };
    case 'qty':
      return (e.delta ?? 0) >= 0
        ? { icon: <Plus />, tone: 'bg-accent-soft text-accent-text' }
        : { icon: <Minus />, tone: 'bg-warn-soft text-warn-text' };
    case 'move':
      return { icon: <ArrowRightLeft />, tone: 'bg-info-soft text-info-text' };
    case 'update':
      return { icon: <Pencil />, tone: 'bg-surface-2 text-fg' };
    case 'delete':
      return { icon: <Trash2 />, tone: 'bg-danger-soft text-danger-text' };
    case 'restore':
      return { icon: <RotateCcw />, tone: 'bg-accent-soft text-accent-text' };
  }
}

function dayLabel(date: Date): string {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (date.getTime() >= start) return 'Сьогодні';
  if (date.getTime() >= start - 86_400_000) return 'Вчора';
  return formatDate(date, now);
}

const PERIODS: { value: Period; label: string }[] = [
  { value: 'all', label: 'За весь час' },
  { value: 'today', label: 'Сьогодні' },
  { value: '7d', label: '7 днів' },
  { value: '30d', label: '30 днів' },
];

/** Історія з пагінацією по 30 і фільтрами за товаром, людиною та періодом. */
export function HistoryPage() {
  const spaceId = useSpaces((s) => s.currentSpaceId);
  const items = useSpaceData((s) => s.items);
  const members = useSpaceData((s) => s.members);
  const uid = useAuth((s) => s.user?.uid ?? '');
  const canEdit = useCanEdit();
  const [filter, setFilter] = useState<HistoryFilter>({ itemId: null, uid: null, period: 'all' });
  const [first, setFirst] = useState<{ key: string; entries: HistoryEntry[]; cursor: QueryDocumentSnapshot<DocumentData> | null; full: boolean } | null>(null);
  const [more, setMore] = useState<HistoryEntry[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const filterKey = `${spaceId}|${filter.itemId}|${filter.uid}|${filter.period}`;

  // Перша сторінка — live-підписка (нові записи з'являються одразу)
  useEffect(() => {
    if (!spaceId) return;
    return onSnapshot(
      historyQuery(spaceId, filter),
      (snap) => {
        setFirst({
          key: filterKey,
          entries: snap.docs.map(toHistoryEntry),
          cursor: snap.docs.at(-1) ?? null,
          full: snap.size >= HISTORY_PAGE_SIZE,
        });
        setError(null);
      },
      (err) => setError(errorMessage(err)),
    );
  }, [spaceId, filter, filterKey]);

  const firstReady = first?.key === filterKey ? first : null;
  // Скидання додаткових сторінок при зміні фільтра
  const [moreKey, setMoreKey] = useState(filterKey);
  if (moreKey !== filterKey) {
    setMoreKey(filterKey);
    setMore([]);
    setCursor(null);
    setHasMore(false);
  }
  const effectiveCursor = cursor ?? firstReady?.cursor ?? null;
  const canLoadMore = more.length > 0 ? hasMore : Boolean(firstReady?.full);

  const loadMore = async () => {
    if (!spaceId || !effectiveCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const snap = await getDocs(historyQuery(spaceId, filter, effectiveCursor));
      setMore((m) => [...m, ...snap.docs.map(toHistoryEntry)]);
      setCursor(snap.docs.at(-1) ?? effectiveCursor);
      setHasMore(snap.size >= HISTORY_PAGE_SIZE);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  // Нескінченна прокрутка
  const loadMoreRef = useRef(loadMore);
  useEffect(() => {
    loadMoreRef.current = loadMore;
  });
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !canLoadMore) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) void loadMoreRef.current();
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [canLoadMore, filterKey]);

  const entries = useMemo(() => {
    const seen = new Set<string>();
    return [...(firstReady?.entries ?? []), ...more].filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
  }, [firstReady, more]);

  const groups = useMemo(() => {
    const out: { label: string; entries: HistoryEntry[] }[] = [];
    for (const e of entries) {
      const label = e.at ? dayLabel(e.at) : 'Щойно';
      const last = out.at(-1);
      if (last?.label === label) last.entries.push(e);
      else out.push({ label, entries: [e] });
    }
    return out;
  }, [entries]);

  const itemOptions = useMemo(
    () => [...items].sort((a, b) => a.name.localeCompare(b.name, 'uk')),
    [items],
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Історія" subtitle="Хто, що і коли змінив" />
      <div className="mb-4 grid grid-cols-3 gap-2 [&_select]:min-h-11 [&_select]:pr-8 [&_select]:pl-3 [&_select]:text-sm">
        <Select
          aria-label="Фільтр за товаром"
          value={filter.itemId ?? ''}
          onChange={(e) => setFilter((f) => ({ ...f, itemId: e.target.value || null }))}
        >
          <option value="">Усі товари</option>
          {itemOptions.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
              {i.deletedAt ? ' (у кошику)' : ''}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Фільтр за людиною"
          value={filter.uid ?? ''}
          onChange={(e) => setFilter((f) => ({ ...f, uid: e.target.value || null }))}
        >
          <option value="">Усі люди</option>
          {members.map((m) => (
            <option key={m.uid} value={m.uid}>
              {m.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Період"
          value={filter.period}
          onChange={(e) => setFilter((f) => ({ ...f, period: e.target.value as Period }))}
        >
          {PERIODS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </Select>
      </div>

      {error ? (
        <p role="alert" className="mb-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger-text">
          {error}
        </p>
      ) : null}

      {!firstReady ? (
        <ListSkeleton rows={6} />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon />}
          title="Змін поки немає"
          text="Тут з’являтимуться всі дії: додавання, зміна кількості, переміщення, видалення."
        />
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((g) => (
            <section key={g.label} aria-label={g.label}>
              <h2 className="px-1 pb-2 text-[13px] font-semibold tracking-wide text-muted uppercase">{g.label}</h2>
              <Card>
                <ul className="divide-y divide-border">
                  {g.entries.map((e) => {
                    const { icon, tone } = entryIcon(e);
                    const d = describeEntry(e);
                    const undoable = canEdit && canUndo(e, entries, uid);
                    return (
                      <li key={e.id} className="flex items-start gap-3 px-4 py-3">
                        <span aria-hidden className={cn('mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl [&>svg]:size-[18px]', tone)}>
                          {icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] leading-snug text-fg">
                            <span className="font-semibold">{e.itemName}</span> <span>{d.action}</span>
                            {d.detail ? <span className="text-muted tabular"> · {d.detail}</span> : null}
                          </p>
                          <p className="mt-0.5 text-[13px] text-muted">
                            {e.userName}
                            {e.type !== 'move' && e.locationName ? ` · ${e.locationName}` : ''}
                            {e.at ? ` · ${formatTime(e.at)}` : ''}
                            {e.count && e.count > 1 ? ` · ${e.count} змін` : ''}
                          </p>
                        </div>
                        {undoable ? (
                          <Button
                            variant="soft"
                            size="sm"
                            className="min-h-11 shrink-0"
                            aria-label={`Скасувати: ${e.itemName} ${d.action}`}
                            onClick={() => undoEntry(e)}
                          >
                            <Undo2 aria-hidden className="size-4" />
                            <span className="max-sm:sr-only">Скасувати</span>
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ))}
          {canLoadMore ? (
            <div ref={sentinel} className="flex justify-center py-2">
              <Button variant="secondary" loading={loadingMore} onClick={() => void loadMore()}>
                Показати ще
              </Button>
            </div>
          ) : (
            <p className="py-2 text-center text-sm text-muted">Це все</p>
          )}
        </div>
      )}
    </div>
  );
}

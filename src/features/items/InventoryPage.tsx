import { ArrowUpDown, ListChecks, PackagePlus, Plus, Search, SearchX, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useDeferredValue, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Button, IconButton } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/Section';
import { ListSkeleton, Skeleton } from '@/components/ui/Skeleton';
import { openCategorySheet } from '@/features/categories/categorySheetStore';
import { useCoreLoaded, useSpaceData } from '@/features/spaces/spaceDataStore';
import { useCanEdit, useSpaces } from '@/features/spaces/spacesStore';
import { useIsDesktop } from '@/hooks/useMediaQuery';
import { countLabel } from '@/lib/format';
import { computeStats, filterItems, locationPath, SORT_LABELS, sortItems, type SortKey } from '@/lib/inventory';
import type { Item } from '@/lib/types';
import { inventoryUi, useInventoryUi } from './inventoryUi';
import { BulkBar } from './BulkBar';
import { ItemCard } from './ItemCard';
import { selection, useSelection } from './selectionStore';
import { ItemDetails } from './ItemDetails';
import { LocationTabs } from './LocationTabs';
import { StatsTiles } from './StatsTiles';
import { sheets } from './sheetsStore';

export function InventoryPage() {
  const loaded = useCoreLoaded();
  const items = useSpaceData((s) => s.items);
  const locations = useSpaceData((s) => s.locations);
  const categories = useSpaceData((s) => s.categories);
  const spaceName = useSpaces((s) => (s.currentSpaceId ? s.spaceNames[s.currentSpaceId] : undefined));
  const canEdit = useCanEdit();
  const isDesktop = useIsDesktop();
  const ui = useInventoryUi();
  const query = useDeferredValue(ui.query);
  const selectMode = useSelection((s) => s.active);
  const selectedIds = useSelection((s) => s.ids);
  useEffect(() => () => selection.stop(), []);
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('item');

  // Обрана локація могла бути видалена
  useEffect(() => {
    if (loaded && ui.locationId && !locations.some((l) => l.id === ui.locationId)) inventoryUi.setLocation(null);
  }, [loaded, locations, ui.locationId]);

  // Ярлик PWA «Додати товар» (/?add=1)
  useEffect(() => {
    if (params.get('add') === '1' && loaded) {
      sheets.openAdd({ locationId: ui.locationId });
      params.delete('add');
      setParams(params, { replace: true });
    }
  }, [params, setParams, loaded, ui.locationId]);

  const stats = useMemo(() => computeStats(items), [items]);
  const list = useMemo(() => {
    const filtered = filterItems(
      items,
      { locationId: ui.locationId, categoryIds: ui.categoryIds, status: ui.status, query },
      { locations, categories },
    );
    return query.trim() ? filtered : sortItems(filtered, ui.sort);
  }, [items, ui.locationId, ui.categoryIds, ui.status, ui.sort, query, locations, categories]);

  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const showLocation = Boolean(query.trim()) || ui.locationId === null;
  const selected = selectedId ? items.find((i) => i.id === selectedId && !i.deletedAt) : undefined;
  const activeItems = stats.total;
  const filtersActive = ui.categoryIds.length > 0 || ui.status !== null || ui.query.trim() !== '';

  const open = useCallback(
    (item: Item) => {
      if (window.matchMedia('(min-width: 1024px)').matches) {
        setParams((p) => {
          p.set('item', item.id);
          return p;
        });
      } else {
        sheets.openDetails(item.id);
      }
    },
    [setParams],
  );

  const currentLocation = locations.find((l) => l.id === ui.locationId);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-8">
      <div className="min-w-0">
        {/* Локації — головне меню: на самому верху екрана */}
        <div className="pt-3 lg:pt-6">
          {loaded ? (
            <LocationTabs locations={locations} items={items} value={ui.locationId} canEdit={canEdit} />
          ) : (
            <div className="flex gap-2">
              <Skeleton className="h-12 w-32 rounded-full" />
              <Skeleton className="h-12 w-24 rounded-full" />
            </div>
          )}
        </div>

        <PageHeader
          title="Запаси"
          subtitle={loaded ? `${spaceName ?? ''}${spaceName ? ' · ' : ''}${countLabel(activeItems, ['товар', 'товари', 'товарів'])}` : ' '}
          actions={
            canEdit ? (
              <div className="hidden lg:block">
                <Button onClick={() => sheets.openAdd({ locationId: ui.locationId })}>
                  <Plus aria-hidden className="size-5" />
                  Додати товар
                </Button>
              </div>
            ) : null
          }
        />

        <div className="sticky top-0 z-20 -mx-4 bg-bg/90 px-4 pt-1 pb-2 backdrop-blur-md lg:top-0 lg:mx-0 lg:px-0">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={ui.query}
              onChange={(e) => inventoryUi.setQuery(e.target.value)}
              placeholder="Пошук у всіх локаціях"
              aria-label="Пошук товарів у всіх локаціях"
              enterKeyHint="search"
              className="min-h-12 w-full rounded-2xl border border-border bg-surface pr-11 pl-11 text-[16px] text-fg shadow-card placeholder:text-muted focus:border-accent focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {ui.query ? (
              <IconButton
                label="Очистити пошук"
                size="sm"
                className="absolute top-1/2 right-1.5 -translate-y-1/2"
                onClick={() => inventoryUi.setQuery('')}
              >
                <X className="size-4" />
              </IconButton>
            ) : null}
          </div>
        </div>

        {loaded ? (
          <div className="flex flex-col gap-3">
            <StatsTiles stats={stats} />
            {query.trim() ? (
              <p className="text-sm text-muted" aria-live="polite">
                Знайдено {countLabel(list.length, ['товар', 'товари', 'товарів'])} у всіх локаціях
              </p>
            ) : null}
            <div className="-mx-4 lg:mx-0">
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 py-0.5 lg:flex-wrap lg:px-0">
                <label className="relative inline-flex shrink-0 items-center">
                  <span className="sr-only">Сортування</span>
                  <ArrowUpDown aria-hidden className="pointer-events-none absolute left-3 size-4 text-muted" />
                  <select
                    value={ui.sort}
                    onChange={(e) => inventoryUi.setSort(e.target.value as SortKey)}
                    className="min-h-10 appearance-none rounded-full border border-border bg-surface pr-4 pl-9 text-sm font-medium text-fg"
                  >
                    {Object.entries(SORT_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                {canEdit ? (
                  <Chip
                    selected={selectMode}
                    tone="accent"
                    onClick={() => (selectMode ? selection.stop() : selection.start())}
                    icon={<ListChecks aria-hidden className="size-4" />}
                  >
                    Вибрати
                  </Chip>
                ) : null}
                <span aria-hidden className="h-6 w-px shrink-0 bg-border" />
                <Chip tone="warn" selected={ui.status === 'low'} onClick={() => inventoryUi.setStatus('low')}>
                  Мало
                </Chip>
                <Chip tone="danger" selected={ui.status === 'out'} onClick={() => inventoryUi.setStatus('out')}>
                  Закінчився
                </Chip>
                <Chip tone="info" selected={ui.status === 'expiring'} onClick={() => inventoryUi.setStatus('expiring')}>
                  Скоро зіпсується
                </Chip>
                <span aria-hidden className="h-6 w-px shrink-0 bg-border" />
                {categories.map((c) => (
                  <Chip
                    key={c.id}
                    selected={ui.categoryIds.includes(c.id)}
                    onClick={() => inventoryUi.toggleCategory(c.id)}
                    icon={<span aria-hidden>{c.emoji}</span>}
                  >
                    {c.name}
                  </Chip>
                ))}
                {canEdit ? (
                  <Chip onClick={() => openCategorySheet('new')} className="border-dashed text-muted" icon={<Plus aria-hidden className="size-4" />}>
                    Категорія
                  </Chip>
                ) : null}
              </div>
            </div>

            {list.length === 0 ? (
              activeItems === 0 ? (
                <EmptyState
                  icon={<PackagePlus />}
                  title="Запасів поки немає"
                  text="Додайте перший товар — і завжди знатимете, що є вдома, що закінчується і що докупити."
                  action={
                    canEdit ? (
                      <Button size="lg" onClick={() => sheets.openAdd({ locationId: ui.locationId })}>
                        <Plus aria-hidden className="size-5" /> Додати товар
                      </Button>
                    ) : null
                  }
                />
              ) : ui.query.trim() ? (
                <EmptyState
                  icon={<SearchX />}
                  title={`Нічого не знайдено за «${ui.query.trim()}»`}
                  text="Перевірте написання або додайте новий товар."
                  action={
                    canEdit ? (
                      <Button onClick={() => sheets.openAdd({ name: ui.query.trim(), locationId: ui.locationId })}>
                        <Plus aria-hidden className="size-5" /> Додати «{ui.query.trim()}»
                      </Button>
                    ) : null
                  }
                />
              ) : filtersActive ? (
                <EmptyState
                  icon={<SearchX />}
                  title="Немає товарів з такими фільтрами"
                  action={<Button variant="secondary" onClick={inventoryUi.reset}>Скинути фільтри</Button>}
                />
              ) : (
                <EmptyState
                  icon={<PackagePlus />}
                  title={currentLocation ? `У «${currentLocation.name}» поки порожньо` : 'Тут поки порожньо'}
                  text="Додайте товар сюди або перемістіть з іншої локації."
                  action={
                    canEdit ? (
                      <Button onClick={() => sheets.openAdd({ locationId: ui.locationId })}>
                        <Plus aria-hidden className="size-5" /> Додати товар
                      </Button>
                    ) : null
                  }
                />
              )
            ) : (
              <ul className="flex flex-col gap-2 pb-4" aria-label="Список товарів">
                <AnimatePresence initial={false}>
                  {list.map((item) => (
                    <motion.li
                      key={item.id}
                      layout="position"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, height: 0, marginTop: -8 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <ItemCard
                        item={item}
                        category={catById.get(item.categoryId)}
                        locationLabel={showLocation ? locationPath(locations, item.locationId) : null}
                        canEdit={canEdit}
                        selected={isDesktop && item.id === selectedId}
                        onOpen={open}
                        selectMode={selectMode}
                        checked={selectedIds.includes(item.id)}
                        onToggle={(i) => selection.toggle(i.id)}
                      />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[76px] rounded-2xl" />
              ))}
            </div>
            <ListSkeleton />
          </div>
        )}
      </div>

      {selectMode ? <BulkBar visible={list} /> : null}
      <aside aria-label="Деталі товару" className="hidden lg:block">
        <div className="sticky top-4 mt-4 max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[var(--radius-sheet)] border border-border bg-elevated p-5 shadow-card">
          {selected ? (
            <ItemDetails key={selected.id} item={selected} canEdit={canEdit} />
          ) : (
            <EmptyState
              icon={<Search />}
              title="Оберіть товар"
              text="Тут з’являться деталі: кількість, термін, історія змін."
              className="py-20"
            />
          )}
        </div>
      </aside>
    </div>
  );
}

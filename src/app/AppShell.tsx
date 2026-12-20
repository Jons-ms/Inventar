import { Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Avatar } from '@/components/ui/Avatar';
import { useAuth } from '@/features/auth/authStore';
import { Logo } from '@/features/auth/Logo';
import { resetHistoryGroups } from '@/features/history/historyWriter';
import { GlobalSheets } from '@/features/items/GlobalSheets';
import { purgeExpiredTrash } from '@/features/items/itemsApi';
import { useInventoryUi } from '@/features/items/inventoryUi';
import { useSelection } from '@/features/items/selectionStore';
import { sheets } from '@/features/items/sheetsStore';
import { BoughtSheet } from '@/features/shopping/BoughtSheet';
import { useSpaceData, watchSpaceData } from '@/features/spaces/spaceDataStore';
import { useCanEdit, useCurrentMembership, useSpaces } from '@/features/spaces/spacesStore';
import { cn } from '@/lib/cn';
import { buildAutoShoppingList } from '@/lib/shopping';
import { NAV } from './nav';
import { OfflineBanner } from './OfflineBanner';

function useSpaceSubscription() {
  const membership = useCurrentMembership();
  const spaceId = membership?.spaceId;
  const role = membership?.role;
  useEffect(() => {
    if (!spaceId || !role) return;
    resetHistoryGroups();
    return watchSpaceData(spaceId, role);
  }, [spaceId, role]);

  // Кошик на 30 днів: без сервера прострочене прибирає редактор при відкритті застосунку
  const itemsLoaded = useSpaceData((s) => s.loaded.items && s.spaceId === spaceId);
  const purged = useRef<string | null>(null);
  useEffect(() => {
    if (!itemsLoaded || !spaceId || purged.current === spaceId) return;
    if (role !== 'owner' && role !== 'editor') return;
    purged.current = spaceId;
    purgeExpiredTrash(useSpaceData.getState().items);
  }, [itemsLoaded, spaceId, role]);
}

function useShoppingCount(): number {
  const items = useSpaceData((s) => s.items);
  const manual = useSpaceData((s) => s.shopping.filter((e) => !e.checked).length);
  return buildAutoShoppingList(items).length + manual;
}

function Sidebar() {
  const user = useAuth((s) => s.user);
  const spaceName = useSpaces((s) => (s.currentSpaceId ? s.spaceNames[s.currentSpaceId] : ''));
  const shoppingCount = useShoppingCount();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-surface px-3 py-5 lg:flex">
      <Link to="/" className="mb-6 flex items-center gap-2.5 rounded-2xl px-2 py-1">
        <Logo size={36} />
        <span className="min-w-0">
          <span className="block text-lg leading-tight font-bold">Інвентар</span>
          <span className="block truncate text-xs text-muted">{spaceName}</span>
        </span>
      </Link>
      <nav aria-label="Основна навігація" className="flex flex-col gap-1">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors',
                isActive ? 'bg-accent-soft text-accent-text' : 'text-fg hover:bg-surface-2',
              )
            }
          >
            <Icon aria-hidden className="size-5" />
            <span className="flex-1">{label}</span>
            {to === '/shopping' && shoppingCount > 0 ? (
              <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-fg tabular">
                {shoppingCount}
              </span>
            ) : null}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex items-center gap-2.5 rounded-2xl px-2 py-2">
        <Avatar name={user?.name ?? '?'} photoUrl={user?.photoUrl} size={32} />
        <span className="min-w-0 truncate text-sm font-medium">{user?.name}</span>
      </div>
    </aside>
  );
}

function BottomNav() {
  const shoppingCount = useShoppingCount();
  return (
    <nav
      aria-label="Основна навігація"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors',
                isActive ? 'text-accent-text' : 'text-muted hover:text-fg',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition-colors', isActive && 'bg-accent-soft')}>
                  <Icon aria-hidden className="size-[22px]" strokeWidth={isActive ? 2.3 : 2} />
                </span>
                {label}
                {to === '/shopping' && shoppingCount > 0 ? (
                  <span className="absolute top-1 left-1/2 ml-2 min-w-5 rounded-full bg-danger px-1.5 text-center text-[11px] leading-5 font-semibold text-danger-fg tabular">
                    {shoppingCount > 99 ? '99+' : shoppingCount}
                    <span className="sr-only"> до покупки</span>
                  </span>
                ) : null}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function Fab() {
  const canEdit = useCanEdit();
  const { pathname } = useLocation();
  const locationId = useInventoryUi((s) => s.locationId);
  const selecting = useSelection((s) => s.active);
  if (!canEdit || selecting || !(pathname === '/' || pathname === '/shopping' || pathname === '/expiry')) return null;
  return (
    <button
      type="button"
      aria-label="Додати товар або сканувати"
      onClick={() => (pathname === '/' ? sheets.setFabMenu(true) : sheets.openAdd({ locationId }))}
      className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-30 flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-fg shadow-float transition-transform active:scale-95 lg:hidden"
    >
      <Plus aria-hidden className="size-7" strokeWidth={2.4} />
    </button>
  );
}

/** Каркас: бічна панель на десктопі, нижній таб-бар і FAB на телефоні. */
export function AppShell() {
  useSpaceSubscription();
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-xl focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-fg">
        До вмісту
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-40 pt-[env(safe-area-inset-top)]">
          <OfflineBanner />
        </div>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 lg:px-8 lg:pb-10">
          <Outlet />
        </main>
      </div>
      <Fab />
      <BottomNav />
      <GlobalSheets />
      <BoughtSheet />
    </div>
  );
}

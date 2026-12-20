import {
  ChevronRight,
  DatabaseBackup,
  LogOut,
  Pencil,
  MapPin,
  Monitor,
  Moon,
  Sun,
  Tags,
  Trash2,
  Users,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { Avatar } from '@/components/ui/Avatar';
import { Button, IconButton } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { NameForm } from '@/features/auth/NameForm';
import { Card, PageHeader, SectionTitle } from '@/components/ui/Section';
import { Segmented } from '@/components/ui/Segmented';
import { signOut, useAuth } from '@/features/auth/authStore';
import { ROLE_LABELS } from '@/features/spaces/spacesApi';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { useCurrentMembership, useSpaces } from '@/features/spaces/spacesStore';
import { PushSection } from './PushSection';
import { SpacesSection } from './SpacesSection';
import { setTheme, useTheme, type ThemeChoice } from './themeStore';

function NavRow({ to, icon, label, hint }: { to: string; icon: ReactNode; label: string; hint?: string }) {
  return (
    <Link to={to} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-surface-2">
      <span aria-hidden className="flex size-9 items-center justify-center rounded-xl bg-surface-2 text-fg [&>svg]:size-[18px]">
        {icon}
      </span>
      <span className="flex-1 font-medium">{label}</span>
      {hint ? <span className="text-sm text-muted">{hint}</span> : null}
      <ChevronRight aria-hidden className="size-5 text-muted" />
    </Link>
  );
}

export function MorePage() {
  const user = useAuth((s) => s.user);
  const membership = useCurrentMembership();
  const spaceName = useSpaces((s) => (s.currentSpaceId ? s.spaceNames[s.currentSpaceId] : ''));
  const counts = useSpaceData(
    useShallow((s) => ({
      locations: s.locations.length,
      categories: s.categories.length,
      members: s.members.length,
      trash: s.items.filter((i) => i.deletedAt).length,
    })),
  );
  const theme = useTheme((s) => s.choice);
  const [editName, setEditName] = useState(false);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Ще" />
      <div className="flex flex-col gap-5 pb-6">
        <Card className="flex items-center gap-3 p-4">
          <Avatar name={user?.name ?? '?'} photoUrl={user?.photoUrl} size={48} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="truncate font-semibold">{user?.name}</span>
              <IconButton label="Змінити ім’я" size="sm" onClick={() => setEditName(true)}>
                <Pencil className="size-4" />
              </IconButton>
            </div>
            <div className="truncate text-sm text-muted">{user?.email}</div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void signOut()}>
            <LogOut aria-hidden className="size-4" />
            Вийти
          </Button>
        </Card>

        <Sheet open={editName} onOpenChange={setEditName} title="Ваше ім’я">
          {editName ? <NameForm onSaved={() => setEditName(false)} /> : null}
        </Sheet>

        <section>
          <SectionTitle>Простір «{spaceName}»</SectionTitle>
          <Card className="divide-y divide-border overflow-hidden">
            <NavRow to="/more/members" icon={<Users />} label="Учасники й запрошення" hint={String(counts.members)} />
            <NavRow to="/more/locations" icon={<MapPin />} label="Локації" hint={String(counts.locations)} />
            <NavRow to="/more/categories" icon={<Tags />} label="Категорії" hint={String(counts.categories)} />
            <NavRow to="/more/trash" icon={<Trash2 />} label="Кошик" hint={counts.trash ? String(counts.trash) : undefined} />
            <NavRow to="/more/backup" icon={<DatabaseBackup />} label="Резервні копії" />
          </Card>
          {membership ? (
            <p className="mt-2 px-1 text-sm text-muted">Ваша роль: {ROLE_LABELS[membership.role]}</p>
          ) : null}
        </section>

        <SpacesSection />

        <PushSection />

        <section>
          <SectionTitle>Тема</SectionTitle>
          <Segmented<ThemeChoice>
            label="Тема оформлення"
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'system', label: 'Системна', icon: <Monitor aria-hidden className="size-4" /> },
              { value: 'light', label: 'Світла', icon: <Sun aria-hidden className="size-4" /> },
              { value: 'dark', label: 'Темна', icon: <Moon aria-hidden className="size-4" /> },
            ]}
          />
        </section>

        <p className="px-1 text-center text-xs text-muted">Інвентар · версія {__APP_VERSION__}</p>
      </div>
    </div>
  );
}

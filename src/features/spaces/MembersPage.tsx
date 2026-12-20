import { Copy, Crown, Link2, Share2, Trash2, UserPlus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button, IconButton } from '@/components/ui/Button';
import { Card, SectionTitle } from '@/components/ui/Section';
import { Segmented } from '@/components/ui/Segmented';
import { Sheet } from '@/components/ui/Sheet';
import { useAuth } from '@/features/auth/authStore';
import { SubPage } from '@/features/settings/SettingsLayout';
import { errorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import type { Member, Role } from '@/lib/types';
import { useSpaceData } from './spaceDataStore';
import {
  createInvite,
  formatInviteCode,
  inviteLink,
  leaveSpace,
  purgeExpiredInvites,
  removeMember,
  revokeInvite,
  ROLE_LABELS,
  setMemberRole,
} from './spacesApi';
import { useRole, useSpaces } from './spacesStore';

async function shareInvite(code: string, spaceName: string) {
  const url = inviteLink(code);
  const text = `Приєднуйся до простору «${spaceName}» в «Інвентар». Код: ${formatInviteCode(code)}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Запрошення в «Інвентар»', text, url });
      return;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    toast.success('Запрошення скопійовано');
  } catch {
    toast.error('Не вдалося скопіювати');
  }
}

export function MembersPage() {
  const members = useSpaceData((s) => s.members);
  const invites = useSpaceData((s) => s.invites);
  const role = useRole();
  const uid = useAuth((s) => s.user?.uid);
  const spaceId = useSpaces((s) => s.currentSpaceId);
  const spaceName = useSpaces((s) => (s.currentSpaceId ? s.spaceNames[s.currentSpaceId] : '')) ?? '';
  const isOwner = role === 'owner';
  const [newRole, setNewRole] = useState<Exclude<Role, 'owner'>>('editor');
  const [created, setCreated] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [leaving, setLeaving] = useState(false);
  const navigate = useNavigate();
  const [now] = useState(Date.now);
  const invitesLoaded = useSpaceData((s) => s.loaded.invites);
  useEffect(() => {
    if (isOwner && invitesLoaded) purgeExpiredInvites(useSpaceData.getState().invites);
  }, [isOwner, invitesLoaded]);
  const activeInvites = invites.filter((i) => !i.expiresAt || i.expiresAt.getTime() > now);

  return (
    <SubPage title="Учасники" subtitle="Хто має доступ до цього простору">
      <div className="flex flex-col gap-5 pb-6">
        <Card className="divide-y divide-border overflow-hidden">
          {members.map((m) => (
            <div key={m.uid} className="flex items-center gap-3 py-2.5 pr-2 pl-4">
              <Avatar name={m.name} photoUrl={m.photoUrl} size={40} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 truncate font-medium">
                  {m.name}
                  {m.uid === uid ? <span className="text-sm font-normal text-muted">(ви)</span> : null}
                </div>
                <div className="truncate text-sm text-muted">{m.email ?? ''}</div>
              </div>
              {isOwner && m.role !== 'owner' ? (
                <>
                  <label className="sr-only" htmlFor={`role-${m.uid}`}>
                    Роль: {m.name}
                  </label>
                  <select
                    id={`role-${m.uid}`}
                    value={m.role}
                    onChange={(e) => setMemberRole(m, e.target.value as Exclude<Role, 'owner'>)}
                    className="min-h-11 rounded-xl border border-border bg-surface px-2 text-sm"
                  >
                    <option value="editor">{ROLE_LABELS.editor}</option>
                    <option value="viewer">{ROLE_LABELS.viewer}</option>
                  </select>
                  <IconButton label={`Видалити учасника: ${m.name}`} onClick={() => setRemoving(m)}>
                    <X className="size-5 text-danger-text" />
                  </IconButton>
                </>
              ) : (
                <Badge tone={m.role === 'owner' ? 'accent' : 'neutral'} icon={m.role === 'owner' ? <Crown aria-hidden className="size-3" /> : undefined}>
                  {ROLE_LABELS[m.role]}
                </Badge>
              )}
            </div>
          ))}
        </Card>

        {isOwner ? (
          <section>
            <SectionTitle>Запросити</SectionTitle>
            <Card className="flex flex-col gap-3 p-4">
              <p className="text-sm text-muted">
                Створіть код або посилання і надішліть його. Діє 7 днів, можна використати кільком людям.
              </p>
              <Segmented<Exclude<Role, 'owner'>>
                label="Роль нового учасника"
                value={newRole}
                onChange={setNewRole}
                options={[
                  { value: 'editor', label: 'Може змінювати' },
                  { value: 'viewer', label: 'Лише перегляд' },
                ]}
              />
              <Button
                onClick={() => {
                  const code = createInvite(newRole);
                  setCreated(code);
                }}
              >
                <UserPlus aria-hidden className="size-5" /> Створити запрошення
              </Button>
            </Card>
            {activeInvites.length > 0 ? (
              <Card className="mt-3 divide-y divide-border overflow-hidden">
                {activeInvites.map((inv) => (
                  <div key={inv.code} className="flex items-center gap-2 py-2 pr-2 pl-4">
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-lg font-semibold tracking-wider">{formatInviteCode(inv.code)}</div>
                      <div className="text-sm text-muted">
                        {ROLE_LABELS[inv.role]}
                        {inv.expiresAt ? ` · до ${formatDate(inv.expiresAt)}` : ''}
                      </div>
                    </div>
                    <IconButton label={`Поділитися запрошенням ${inv.code}`} onClick={() => void shareInvite(inv.code, spaceName)}>
                      <Share2 className="size-[18px]" />
                    </IconButton>
                    <IconButton label={`Скасувати запрошення ${inv.code}`} onClick={() => revokeInvite(inv)}>
                      <Trash2 className="size-[18px] text-danger-text" />
                    </IconButton>
                  </div>
                ))}
              </Card>
            ) : null}
          </section>
        ) : (
          <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-muted">
            Запрошувати людей і змінювати ролі може лише власник простору.
          </p>
        )}

        {role && role !== 'owner' ? (
          <Button variant="outline" className="text-danger-text" onClick={() => setLeaving(true)}>
            Вийти з простору
          </Button>
        ) : null}
      </div>

      <Sheet open={created !== null} onOpenChange={(o) => !o && setCreated(null)} title="Запрошення створено" description="Надішліть код або посилання людині, яку хочете запросити.">
        {created ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-3xl bg-surface-2 py-6 text-center font-mono text-4xl font-bold tracking-[0.15em]">
              {formatInviteCode(created)}
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-border px-3 py-2 text-sm text-muted">
              <Link2 aria-hidden className="size-4 shrink-0" />
              <span className="truncate">{inviteLink(created)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                onClick={() =>
                  navigator.clipboard
                    .writeText(inviteLink(created))
                    .then(() => toast.success('Посилання скопійовано'))
                    .catch(() => toast.error('Не вдалося скопіювати'))
                }
              >
                <Copy aria-hidden className="size-4" /> Копіювати
              </Button>
              <Button onClick={() => void shareInvite(created, spaceName)}>
                <Share2 aria-hidden className="size-4" /> Поділитися
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>

      <Sheet open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)} title={`Видалити ${removing?.name ?? ''}?`} description="Людина втратить доступ до простору. Історія її змін збережеться.">
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            size="lg"
            block
            onClick={() => {
              if (removing) removeMember(removing);
              setRemoving(null);
            }}
          >
            Видалити з простору
          </Button>
          <Button variant="ghost" block onClick={() => setRemoving(null)}>
            Скасувати
          </Button>
        </div>
      </Sheet>

      <Sheet open={leaving} onOpenChange={setLeaving} title="Вийти з простору?" description="Ви втратите доступ, доки вас не запросять знову.">
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            size="lg"
            block
            onClick={() => {
              if (!spaceId) return;
              leaveSpace(spaceId)
                .then(() => {
                  toast.success('Ви вийшли з простору');
                  navigate('/', { replace: true });
                })
                .catch((err: unknown) => toast.error('Не вдалося вийти', { description: errorMessage(err) }));
              setLeaving(false);
            }}
          >
            Вийти
          </Button>
          <Button variant="ghost" block onClick={() => setLeaving(false)}>
            Скасувати
          </Button>
        </div>
      </Sheet>
    </SubPage>
  );
}

import { Check, LogIn, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Card, SectionTitle } from '@/components/ui/Section';
import { Sheet } from '@/components/ui/Sheet';
import { useAuth } from '@/features/auth/authStore';
import { createSpace, joinSpace, renameSpace } from '@/features/spaces/spacesApi';
import { selectSpace, useSpaces } from '@/features/spaces/spacesStore';
import { useOnline } from '@/hooks/useOnline';
import { errorMessage } from '@/lib/errors';

export function SpacesSection() {
  const { memberships, spaceNames, currentSpaceId } = useSpaces();
  const uid = useAuth((s) => s.user?.uid);
  const [sheet, setSheet] = useState<'create' | 'join' | 'rename' | null>(null);
  const current = memberships.find((m) => m.spaceId === currentSpaceId);

  return (
    <section>
      <SectionTitle
        action={
          current?.role === 'owner' ? (
            <Button variant="ghost" size="sm" onClick={() => setSheet('rename')}>
              Перейменувати
            </Button>
          ) : null
        }
      >
        Мої простори
      </SectionTitle>
      <Card className="divide-y divide-border overflow-hidden">
        {memberships.map((m) => (
          <button
            key={m.spaceId}
            type="button"
            aria-pressed={m.spaceId === currentSpaceId}
            onClick={() => uid && selectSpace(uid, m.spaceId)}
            className="flex min-h-14 w-full items-center gap-3 px-4 text-left hover:bg-surface-2"
          >
            <span className="flex-1 truncate font-medium">{spaceNames[m.spaceId] ?? '…'}</span>
            {m.spaceId === currentSpaceId ? <Check aria-label="Поточний" className="size-5 text-accent-text" /> : null}
          </button>
        ))}
      </Card>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setSheet('create')}>
          <Plus aria-hidden className="size-4" /> Новий простір
        </Button>
        <Button variant="secondary" onClick={() => setSheet('join')}>
          <LogIn aria-hidden className="size-4" /> За кодом
        </Button>
      </div>
      <SpaceSheet mode={sheet} onClose={() => setSheet(null)} currentName={currentSpaceId ? spaceNames[currentSpaceId] ?? '' : ''} />
    </section>
  );
}

function SpaceSheet({ mode, onClose, currentName }: { mode: 'create' | 'join' | 'rename' | null; onClose: () => void; currentName: string }) {
  const titles = { create: 'Новий простір', join: 'Приєднатися за кодом', rename: 'Перейменувати простір' };
  return (
    <Sheet open={mode !== null} onOpenChange={(o) => !o && onClose()} title={mode ? titles[mode] : ''}>
      {mode ? <SpaceForm key={mode} mode={mode} onClose={onClose} currentName={currentName} /> : null}
    </Sheet>
  );
}

export function SpaceForm({ mode, onClose, currentName = '' }: { mode: 'create' | 'join' | 'rename'; onClose?: () => void; currentName?: string }) {
  const [value, setValue] = useState(mode === 'rename' ? currentName : mode === 'create' ? 'Мій дім' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const online = useOnline();
  const navigate = useNavigate();

  const submit = async () => {
    const v = value.trim();
    if (!v) return setError(mode === 'join' ? 'Введіть код' : 'Вкажіть назву');
    if (mode === 'rename') {
      renameSpace(v);
      toast.success('Простір перейменовано');
      onClose?.();
      return;
    }
    if (!online) return setError('Потрібне з’єднання з мережею.');
    setBusy(true);
    setError(null);
    try {
      if (mode === 'create') {
        await createSpace(v);
        toast.success(`Простір «${v}» створено`);
      } else {
        const res = await joinSpace(v);
        toast.success(res.alreadyMember ? `Ви вже учасник «${res.spaceName}»` : `Ви приєдналися до «${res.spaceName}»`);
      }
      onClose?.();
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      noValidate
    >
      <Field
        label={mode === 'join' ? 'Код запрошення' : 'Назва простору'}
        error={error ?? undefined}
        hint={mode === 'join' ? '8 символів, напр. K7MX-Q2PA. Його дає власник простору.' : 'Напр., «Сім’я», «Дача», «Склад майстерні»'}
      >
        {(p) => (
          <Input
            {...p}
            value={value}
            autoFocus
            maxLength={mode === 'join' ? 12 : 60}
            autoCapitalize={mode === 'join' ? 'characters' : 'sentences'}
            autoComplete="off"
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            className={mode === 'join' ? 'text-center text-xl tracking-[0.2em] uppercase' : undefined}
          />
        )}
      </Field>
      <Button type="submit" size="lg" block loading={busy}>
        {mode === 'create' ? 'Створити' : mode === 'join' ? 'Приєднатися' : 'Зберегти'}
      </Button>
    </form>
  );
}

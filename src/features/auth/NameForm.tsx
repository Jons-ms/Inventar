import { Check, UserRound } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { updateMyName } from '@/features/spaces/spacesApi';
import { errorMessage } from '@/lib/errors';
import { cleanName, NAME_MAX, nameError } from './authApi';
import { useAuth } from './authStore';

/** Поле «Ім’я або нікнейм» з кнопкою збереження. */
export function NameForm({ onSaved, compact }: { onSaved?: () => void; compact?: boolean }) {
  const current = useAuth((s) => s.user?.name ?? '');
  const [value, setValue] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = cleanName(value) !== current;

  const save = async () => {
    const err = nameError(value);
    if (err) return setError(err);
    setBusy(true);
    try {
      await updateMyName(value);
      toast.success('Ім’я збережено');
      onSaved?.();
    } catch (e) {
      setError(errorMessage(e, 'Не вдалося зберегти ім’я.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      noValidate
    >
      <Field
        label="Ім’я або нікнейм"
        error={error ?? undefined}
        hint={compact ? undefined : 'Так вас бачитимуть інші учасники простору'}
      >
        {(p) => (
          <div className="relative">
            <UserRound aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" />
            <Input
              {...p}
              autoComplete="nickname"
              autoCapitalize="words"
              maxLength={NAME_MAX}
              className="pl-11"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
            />
          </div>
        )}
      </Field>
      <Button type="submit" variant={compact ? 'secondary' : 'primary'} block loading={busy} disabled={!changed || busy}>
        {busy ? null : <Check aria-hidden className="size-5" />}
        Зберегти ім’я
      </Button>
    </form>
  );
}

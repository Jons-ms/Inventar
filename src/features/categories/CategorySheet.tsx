import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Field, Input } from '@/components/ui/Field';
import { Sheet } from '@/components/ui/Sheet';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { cn } from '@/lib/cn';
import { EMOJI_SUGGESTIONS, PALETTE } from '@/lib/palette';
import type { Category } from '@/lib/types';
import { createCategory, updateCategory } from './categoriesApi';
import { useCategorySheet } from './categorySheetStore';

export function CategorySheet() {
  const target = useCategorySheet((s) => s.target);
  const category = useSpaceData((s) => s.categories.find((c) => c.id === target));
  const open = target === 'new' || Boolean(category);
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && useCategorySheet.setState({ target: null })}
      title={category ? 'Редагувати категорію' : 'Нова категорія'}
    >
      {open ? (
        <CategoryForm
          key={target ?? ''}
          category={category ?? null}
          onDone={() => useCategorySheet.setState({ target: null })}
        />
      ) : null}
    </Sheet>
  );
}

/**
 * Форма категорії: назва, емодзі, колір (з палітри або свій).
 * Без <form>, щоб її можна було вбудувати у форму товару.
 */
export function CategoryForm({
  category,
  onDone,
  onCancel,
  compact,
}: {
  category: Category | null;
  onDone: (id: string) => void;
  onCancel?: () => void;
  compact?: boolean;
}) {
  const categories = useSpaceData((s) => s.categories);
  const [name, setName] = useState(category?.name ?? '');
  const [emoji, setEmoji] = useState(category?.emoji ?? '📦');
  const [color, setColor] = useState(category?.color ?? PALETTE[categories.length % PALETTE.length]!);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('Вкажіть назву');
    if (
      categories.some(
        (c) => c.id !== category?.id && c.name.toLocaleLowerCase('uk') === trimmed.toLocaleLowerCase('uk'),
      )
    ) {
      return setError('Категорія з такою назвою вже є');
    }
    const input = { name: trimmed, emoji: emoji.trim() || '📦', color };
    let id = category?.id ?? '';
    if (category) updateCategory(category, input);
    else id = createCategory(input, categories.length);
    toast.success(category ? 'Категорію збережено' : `Категорію «${trimmed}» створено`);
    onDone(id);
  };

  return (
    <div className={cn('flex flex-col', compact ? 'gap-4' : 'gap-5')}>
      <div className="grid grid-cols-[88px_1fr] gap-3">
        <Field label="Емодзі">
          {(p) => (
            <Input
              {...p}
              value={emoji}
              maxLength={8}
              onChange={(e) => setEmoji(e.target.value)}
              className="text-center text-2xl"
            />
          )}
        </Field>
        <Field label="Назва" error={error ?? undefined}>
          {(p) => (
            <Input
              {...p}
              value={name}
              autoFocus
              maxLength={40}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submit();
                }
              }}
              enterKeyHint="done"
              placeholder="Напр., Напої"
            />
          )}
        </Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Швидкий вибір емодзі</legend>
        <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-12">
          {(compact ? EMOJI_SUGGESTIONS.slice(0, 16) : EMOJI_SUGGESTIONS).map((e) => (
            <button
              key={e}
              type="button"
              aria-label={`Емодзі ${e}`}
              aria-pressed={emoji === e}
              onClick={() => setEmoji(e)}
              className={cn(
                'flex aspect-square min-h-10 items-center justify-center rounded-xl text-xl transition-colors',
                emoji === e ? 'bg-accent-soft ring-2 ring-accent' : 'hover:bg-surface-2',
              )}
            >
              {e}
            </button>
          ))}
        </div>
      </fieldset>
      <ColorPicker value={color} onChange={setColor} />
      <div className={cn('grid gap-2', onCancel && 'grid-cols-2')}>
        {onCancel ? (
          <Button type="button" variant="secondary" size="lg" onClick={onCancel}>
            Скасувати
          </Button>
        ) : null}
        <Button type="button" size="lg" block onClick={submit}>
          {category ? 'Зберегти' : 'Створити категорію'}
        </Button>
      </div>
    </div>
  );
}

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
      {open ? <CategoryForm key={target ?? ''} category={category ?? null} /> : null}
    </Sheet>
  );
}

function CategoryForm({ category }: { category: Category | null }) {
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
    if (category) updateCategory(category, input);
    else createCategory(input, categories.length);
    toast.success(category ? 'Категорію збережено' : `Категорію «${trimmed}» створено`);
    useCategorySheet.setState({ target: null });
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      noValidate
    >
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
              placeholder="Напр., Напої"
            />
          )}
        </Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Швидкий вибір емодзі</legend>
        <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-12">
          {EMOJI_SUGGESTIONS.map((e) => (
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
      <Button type="submit" size="lg" block>
        {category ? 'Зберегти' : 'Створити категорію'}
      </Button>
    </form>
  );
}

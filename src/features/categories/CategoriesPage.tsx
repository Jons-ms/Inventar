import { ArrowDown, ArrowUp, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, IconButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Card } from '@/components/ui/Section';
import { SubPage } from '@/features/settings/SettingsLayout';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { useCanEdit } from '@/features/spaces/spacesStore';
import { countLabel } from '@/lib/format';
import type { Category } from '@/lib/types';
import { openCategorySheet } from './categorySheetStore';
import { deleteCategory, reorderCategories } from './categoriesApi';

export function CategoriesPage() {
  const categories = useSpaceData((s) => s.categories);
  const items = useSpaceData((s) => s.items);
  const canEdit = useCanEdit();
  const count = (id: string) => items.filter((i) => i.categoryId === id && !i.deletedAt).length;

  const move = (index: number, dir: -1 | 1) => {
    const next = [...categories];
    const [cat] = next.splice(index, 1);
    if (!cat) return;
    next.splice(index + dir, 0, cat);
    reorderCategories(next);
  };

  const remove = (cat: Category) => {
    const n = count(cat.id);
    if (n > 0) {
      toast.error(`Категорію використовують ${countLabel(n, ['товар', 'товари', 'товарів'])}`, {
        description: 'Змініть їм категорію, потім видаляйте.',
      });
      return;
    }
    if (categories.length <= 1) {
      toast.error('Має лишитися хоча б одна категорія');
      return;
    }
    deleteCategory(cat);
    toast.success(`Категорію «${cat.name}» видалено`);
  };

  return (
    <SubPage
      title="Категорії"
      subtitle="Емодзі й колір допомагають швидко знаходити товари"
      actions={
        canEdit ? (
          <Button onClick={() => openCategorySheet('new')}>
            <Plus aria-hidden className="size-5" /> Додати
          </Button>
        ) : null
      }
    >
      {categories.length === 0 ? (
        <EmptyState icon={<Tags />} title="Категорій ще немає" />
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {categories.map((cat, index) => (
            <div key={cat.id} className="flex items-center gap-3 py-2 pr-2 pl-4">
              <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl text-xl" style={{ backgroundColor: `${cat.color}26` }}>
                {cat.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 truncate font-medium">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: cat.color }} />
                  {cat.name}
                </div>
                <div className="text-sm text-muted">{countLabel(count(cat.id), ['товар', 'товари', 'товарів'])}</div>
              </div>
              {canEdit ? (
                <div className="flex shrink-0 items-center">
                  <IconButton label={`Вище: ${cat.name}`} disabled={index === 0} onClick={() => move(index, -1)}>
                    <ArrowUp className="size-[18px]" />
                  </IconButton>
                  <IconButton label={`Нижче: ${cat.name}`} disabled={index === categories.length - 1} onClick={() => move(index, 1)}>
                    <ArrowDown className="size-[18px]" />
                  </IconButton>
                  <IconButton label={`Редагувати: ${cat.name}`} onClick={() => openCategorySheet(cat.id)}>
                    <Pencil className="size-[18px]" />
                  </IconButton>
                  <IconButton label={`Видалити: ${cat.name}`} onClick={() => remove(cat)}>
                    <Trash2 className="size-[18px] text-danger-text" />
                  </IconButton>
                </div>
              ) : null}
            </div>
          ))}
        </Card>
      )}
    </SubPage>
  );
}

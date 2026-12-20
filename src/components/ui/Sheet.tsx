import type { ReactNode } from 'react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { IconButton } from './Button';

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Ширина на десктопі */
  size?: 'md' | 'lg';
  hideTitle?: boolean;
}

/**
 * Нижня шторка замість модальних вікон (vaul на базі Radix Dialog):
 * фокус-пастка, Esc, свайп униз за «ручку» для закриття (вміст лише скролиться), aria-зв'язки заголовка.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = 'md',
  hideTitle,
}: SheetProps) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} handleOnly>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Drawer.Content
          aria-describedby={description ? undefined : undefined}
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] flex-col rounded-t-[var(--radius-sheet)] border border-b-0 border-border bg-elevated shadow-float outline-none',
            size === 'md' ? 'lg:max-w-lg' : 'lg:max-w-2xl',
          )}
        >
          <Drawer.Handle
            preventCycle
            className="!mt-2.5 !mb-1 !h-1.5 !w-10 shrink-0 !bg-border-strong"
            style={{ touchAction: 'none' }}
          />
          <div
            className={cn(
              'flex items-start gap-3 px-5 pt-2 pb-3',
              hideTitle && 'sr-only',
            )}
          >
            <div className="min-w-0 flex-1">
              <Drawer.Title className="text-lg leading-tight font-semibold text-fg">
                {title}
              </Drawer.Title>
              {description ? (
                <Drawer.Description className="mt-1 text-sm text-muted">
                  {description}
                </Drawer.Description>
              ) : (
                <Drawer.Description className="sr-only">{title}</Drawer.Description>
              )}
            </div>
            <IconButton label="Закрити" size="sm" className="-mt-1 -mr-2" onClick={() => onOpenChange(false)}>
              <X className="size-5" />
            </IconButton>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
            {children}
          </div>
          {footer ? (
            <div className="border-t border-border bg-elevated px-5 pt-3 pb-[max(env(safe-area-inset-bottom),1rem)]">
              {footer}
            </div>
          ) : (
            <div className="pb-[env(safe-area-inset-bottom)]" />
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

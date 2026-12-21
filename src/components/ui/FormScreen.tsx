import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { IconButton } from './Button';

/**
 * Висота й зсув видимої області (visualViewport). На iPhone клавіатура не зменшує
 * layout viewport, тож без цього шапка екрана з’їжджає за край, а поле під
 * клавіатуру. Підганяємо екран під видиму частину і докручуємо до поля у фокусі.
 */
function useVisualViewport(
  active: boolean,
  scroller: React.RefObject<HTMLElement | null>,
): CSSProperties {
  const [style, setStyle] = useState<CSSProperties>({});
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return;
    let lastHeight = vv.height;
    const update = () => {
      setStyle({ '--vvh': `${vv.height}px`, '--vvt': `${vv.offsetTop}px` } as CSSProperties);
      if (vv.height < lastHeight) {
        // Клавіатура щойно відкрилась: показуємо поле, в якому курсор
        const el = document.activeElement;
        if (el instanceof HTMLElement && scroller.current?.contains(el)) {
          requestAnimationFrame(() => el.scrollIntoView({ block: 'center' }));
        }
      }
      lastHeight = vv.height;
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [active, scroller]);
  return style;
}

interface FormScreenProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Кнопка дії в шапці (напр. «Зберегти») — завжди на виду */
  action?: ReactNode;
  children: ReactNode;
}

/**
 * Повноекранна форма на телефоні (діалог по центру на десктопі): фіксована шапка
 * з «×», заголовком і дією; вміст лише скролиться, свайп нічого не закриває.
 */
export function FormScreen({ open, onOpenChange, title, action, children }: FormScreenProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const vvStyle = useVisualViewport(open, scroller);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 hidden bg-black/40 backdrop-blur-[2px] lg:block" />
        <Dialog.Content
          aria-describedby={undefined}
          style={vvStyle}
          className="animate-fade-in bg-bg lg:border-border lg:bg-elevated lg:shadow-float fixed inset-x-0 top-[var(--vvt,0px)] z-50 flex h-[var(--vvh,100dvh)] flex-col outline-none lg:inset-x-auto lg:top-1/2 lg:left-1/2 lg:h-auto lg:max-h-[88dvh] lg:w-full lg:max-w-2xl lg:-translate-x-1/2 lg:-translate-y-1/2 lg:overflow-hidden lg:rounded-[var(--radius-sheet)] lg:border"
        >
          <header className="border-border bg-elevated flex shrink-0 items-center gap-2 border-b px-2 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2 lg:pt-2">
            <IconButton label="Закрити" onClick={() => onOpenChange(false)}>
              <X className="size-6" />
            </IconButton>
            <Dialog.Title className="text-fg min-w-0 flex-1 truncate text-lg font-semibold">
              {title}
            </Dialog.Title>
            {action ? <div className="shrink-0 pr-1">{action}</div> : null}
          </header>
          <div
            ref={scroller}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-[max(env(safe-area-inset-bottom),1.25rem)]"
          >
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  icon?: ReactNode;
  tone?: 'neutral' | 'danger' | 'warn' | 'info' | 'accent';
}

const selectedTone = {
  neutral: 'bg-fg text-bg border-fg',
  accent: 'bg-accent text-accent-fg border-accent',
  danger: 'bg-danger-soft text-danger-text border-danger',
  warn: 'bg-warn-soft text-warn-text border-warn',
  info: 'bg-info-soft text-info-text border-info',
};

/** Перемикач-чип (aria-pressed). Висота 40px + відступи рядка дають зону ≥44px. */
export function Chip({ selected, icon, tone = 'neutral', className, children, ...props }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 active:scale-[0.97]',
        selected
          ? selectedTone[tone]
          : 'border-border bg-surface text-fg hover:border-border-strong hover:bg-surface-2',
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}

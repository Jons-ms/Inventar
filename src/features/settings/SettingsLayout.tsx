import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

/** Підсторінка «Ще»: кнопка «Назад» + заголовок. */
export function SubPage({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center gap-1 pt-3 lg:hidden">
        <Link
          to="/more"
          className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-[15px] font-medium text-accent-text hover:bg-surface-2"
        >
          <ChevronLeft aria-hidden className="size-5" />
          Ще
        </Link>
      </div>
      <header className="flex items-end justify-between gap-3 pt-2 pb-4 lg:pt-6">
        <div>
          <h1 className="text-[26px] leading-tight font-bold tracking-tight">{title}</h1>
          {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
        </div>
        {actions}
      </header>
      {children}
    </div>
  );
}

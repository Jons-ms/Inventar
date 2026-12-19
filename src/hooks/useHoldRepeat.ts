import { useCallback, useEffect, useRef } from 'react';

export const HOLD_DELAY_MS = 500;
export const REPEAT_INTERVAL_MS = 200;

/**
 * Тап дає одну дію, утримання 0,5 с запускає автоповтор кожні 0,2 с.
 * Працює з тачем, мишею й пером (Pointer Events); клавіатура — через click (detail === 0).
 * Перший крок при тапі виконується на відпусканні, тож прокрутка списку не змінює кількість.
 */
export function useHoldRepeat(action: () => void, opts: { onEnd?: () => void; disabled?: boolean } = {}) {
  const actionRef = useRef(action);
  const endRef = useRef(opts.onEnd);
  useEffect(() => {
    actionRef.current = action;
    endRef.current = opts.onEnd;
  });
  const timer = useRef<number | null>(null);
  const interval = useRef<number | null>(null);
  const repeated = useRef(false);
  const active = useRef(false);
  const suppressClick = useRef(false);

  const clear = useCallback(() => {
    if (timer.current != null) window.clearTimeout(timer.current);
    if (interval.current != null) window.clearInterval(interval.current);
    timer.current = null;
    interval.current = null;
  }, []);

  useEffect(() => clear, [clear]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (opts.disabled || e.button !== 0) return;
      active.current = true;
      repeated.current = false;
      suppressClick.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // старі браузери
      }
      clear();
      timer.current = window.setTimeout(() => {
        repeated.current = true;
        actionRef.current();
        interval.current = window.setInterval(() => actionRef.current(), REPEAT_INTERVAL_MS);
      }, HOLD_DELAY_MS);
    },
    [clear, opts.disabled],
  );

  const finish = useCallback(
    (fire: boolean) => {
      if (!active.current) return;
      active.current = false;
      clear();
      if (fire && !repeated.current) actionRef.current();
      endRef.current?.();
    },
    [clear],
  );

  const onPointerUp = useCallback(() => finish(true), [finish]);
  const onPointerCancel = useCallback(() => finish(false), [finish]);

  const onClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      e.stopPropagation();
      // Клік з клавіатури (Enter/Space) має detail === 0
      if (suppressClick.current && e.detail !== 0) {
        suppressClick.current = false;
        return;
      }
      suppressClick.current = false;
      if (opts.disabled) return;
      actionRef.current();
      endRef.current?.();
    },
    [opts.disabled],
  );

  return {
    onPointerDown,
    onPointerUp,
    onPointerCancel,
    onClick,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

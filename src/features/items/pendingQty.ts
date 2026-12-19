import { create } from 'zustand';
import { tick } from '@/lib/haptics';
import { applyDelta, roundQty } from '@/lib/quantity';
import type { Item } from '@/lib/types';
import { changeQty } from './itemsApi';

export interface Pending {
  /** Ще не відправлена зміна */
  delta: number;
  /** Відправлена, але ще не видима в локальному кеші */
  inflight: number;
  /** Кількість у момент відправки; коли кількість товару зміниться — запис застосовано */
  inflightFrom: number | null;
}

/**
 * Буфер дрібних змін −/+: під час утримання кнопки зміни накопичуються локально
 * і відправляються одним атомарним increment після паузи. Так автоповтор
 * не створює десятки записів, а UI показує результат миттєво.
 */
export const usePendingQty = create<{ byId: Record<string, Pending> }>(() => ({ byId: {} }));

const FLUSH_DELAY_MS = 450;
const timers = new Map<string, number>();
const latestItem = new Map<string, Item>();

function isSeen(item: Item, p: Pending): boolean {
  return p.inflightFrom != null && roundQty(item.quantity) !== roundQty(p.inflightFrom);
}

export function displayQty(item: Item, p: Pending | undefined): number {
  if (!p) return item.quantity;
  const inflight = isSeen(item, p) ? 0 : p.inflight;
  return applyDelta(item.quantity, inflight + p.delta);
}

export function usePendingFor(id: string): Pending | undefined {
  return usePendingQty((s) => s.byId[id]);
}

function setPending(id: string, p: Pending | null): void {
  usePendingQty.setState((s) => {
    if (!p) {
      const { [id]: _removed, ...rest } = s.byId;
      return { byId: rest };
    }
    return { byId: { ...s.byId, [id]: p } };
  });
}

export function stepQty(item: Item, delta: number): void {
  latestItem.set(item.id, item);
  const current = usePendingQty.getState().byId[item.id];
  const shown = displayQty(item, current);
  const next = applyDelta(shown, delta);
  if (next === shown) return;
  tick();
  const base = current ?? { delta: 0, inflight: 0, inflightFrom: null };
  setPending(item.id, { ...base, delta: roundQty(base.delta + (next - shown)) });
  scheduleFlush(item.id);
}

function scheduleFlush(id: string): void {
  const t = timers.get(id);
  if (t) window.clearTimeout(t);
  timers.set(
    id,
    window.setTimeout(() => flush(id), FLUSH_DELAY_MS),
  );
}

export function flush(id: string): void {
  timers.delete(id);
  const p = usePendingQty.getState().byId[id];
  const item = latestItem.get(id);
  if (!p || !item || p.delta === 0) return;
  const seen = isSeen(item, p);
  const inflight = seen ? 0 : p.inflight;
  // Рахуємо від кількості з урахуванням ще не видимого запису
  const applied = changeQty({ ...item, quantity: applyDelta(item.quantity, inflight) }, p.delta);
  if (applied === 0 && inflight === 0) {
    setPending(id, null);
    return;
  }
  setPending(id, {
    delta: 0,
    inflight: roundQty(inflight + applied),
    inflightFrom: seen || p.inflightFrom == null ? item.quantity : p.inflightFrom,
  });
  // Страховка: прибрати буфер, навіть якщо snapshot так і не прийшов
  window.setTimeout(() => {
    const cur = usePendingQty.getState().byId[id];
    if (cur && cur.delta === 0) setPending(id, null);
  }, 5000);
}

/** Викликається з картки при кожному новому знімку товару. */
export function syncItem(item: Item): void {
  latestItem.set(item.id, item);
  const p = usePendingQty.getState().byId[item.id];
  if (p && isSeen(item, p)) {
    setPending(item.id, p.delta === 0 ? null : { delta: p.delta, inflight: 0, inflightFrom: null });
  }
}

export function flushAll(): void {
  for (const id of Object.keys(usePendingQty.getState().byId)) {
    const t = timers.get(id);
    if (t) window.clearTimeout(t);
    flush(id);
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushAll);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushAll();
  });
}

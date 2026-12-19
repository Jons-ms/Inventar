/**
 * Чиста логіка історії: що саме записати для зміни товару і як групувати
 * дрібні зміни кількості. Без залежностей від Firebase — покрито тестами Vitest.
 */

export interface ItemOp {
  id: string;
  kind: 'move' | 'undo' | 'restock' | 'merge' | 'import';
  log: boolean;
  from?: string;
  to?: string;
  amount?: number;
  full?: boolean;
  sourceItemId?: string;
  targetItemId?: string;
}

export interface ItemSnapshot {
  name: string;
  quantity: number;
  unit: string;
  minimum: number;
  target?: number | null;
  categoryId: string;
  locationId: string;
  expiresAt?: unknown;
  price?: number | null;
  barcode?: string | null;
  photoUrl?: string | null;
  note?: string | null;
  updatedBy: string;
  deletedAt?: unknown;
  op?: ItemOp | null;
}

export const TRACKED_FIELDS = [
  'name',
  'categoryId',
  'locationId',
  'quantity',
  'unit',
  'minimum',
  'target',
  'expiresAt',
  'price',
  'barcode',
  'photoUrl',
  'note',
] as const;

export type TrackedField = (typeof TRACKED_FIELDS)[number];

interface PlanBase {
  uid: string;
  itemName: string;
  unit: string;
  /** Локація, в якій сталася подія (для підпису) */
  locationId: string;
  source: ItemOp['kind'] | null;
}

export type HistoryPlan =
  | (PlanBase & { type: 'create'; after: Partial<Record<TrackedField, unknown>> })
  | (PlanBase & {
      type: 'qty';
      before: number;
      after: number;
      delta: number;
      groupable: boolean;
    })
  | (PlanBase & {
      type: 'move';
      fromLocationId: string;
      toLocationId: string;
      amount: number;
      quantityBefore: number;
      full: boolean;
      sourceItemId: string | null;
      targetItemId: string | null;
    })
  | (PlanBase & {
      type: 'update';
      before: Partial<Record<TrackedField, unknown>>;
      after: Partial<Record<TrackedField, unknown>>;
    })
  | (PlanBase & { type: 'delete' | 'restore'; quantity: number });

export function roundQty(value: number): number {
  const r = Math.round(value * 1000) / 1000;
  return Object.is(r, -0) ? 0 : r;
}

function toComparable(value: unknown): unknown {
  if (value === undefined) return null;
  if (value && typeof value === 'object' && 'toMillis' in value) {
    const fn = (value as { toMillis: () => number }).toMillis;
    if (typeof fn === 'function') return fn.call(value);
  }
  if (value instanceof Date) return value.getTime();
  return value;
}

export function sameValue(a: unknown, b: unknown): boolean {
  return toComparable(a) === toComparable(b);
}

function pick(
  data: ItemSnapshot,
  keys: readonly TrackedField[],
): Partial<Record<TrackedField, unknown>> {
  const out: Partial<Record<TrackedField, unknown>> = {};
  for (const key of keys) out[key] = data[key] ?? null;
  return out;
}

/** Визначає, який запис історії потрібен для зміни товару (або null — не потрібен). */
export function planHistory(
  before: ItemSnapshot | null,
  after: ItemSnapshot | null,
  itemId: string,
): HistoryPlan | null {
  // Остаточне видалення (очищення кошика, злиття при переміщенні) — вже залоговано раніше.
  if (!after) return null;
  const op = after.op ?? null;
  const opIsNew = !!op && op.id !== (before?.op?.id ?? null);
  if (opIsNew && op && op.log === false) return null;

  const base: PlanBase = {
    uid: after.updatedBy,
    itemName: after.name,
    unit: after.unit,
    locationId: after.locationId,
    source: opIsNew && op ? op.kind : null,
  };

  if (!before) {
    return {
      ...base,
      type: 'create',
      after: pick(after, ['quantity', 'unit', 'locationId', 'categoryId', 'minimum']),
    };
  }

  const wasDeleted = !!before.deletedAt;
  const isDeleted = !!after.deletedAt;
  if (!wasDeleted && isDeleted) return { ...base, type: 'delete', quantity: after.quantity };
  if (wasDeleted && !isDeleted) return { ...base, type: 'restore', quantity: after.quantity };
  if (isDeleted) return null;

  if (opIsNew && op && op.kind === 'move') {
    return {
      ...base,
      type: 'move',
      fromLocationId: op.from ?? before.locationId,
      toLocationId: op.to ?? after.locationId,
      amount: roundQty(op.amount ?? before.quantity),
      quantityBefore: before.quantity,
      full: op.full ?? false,
      sourceItemId: op.sourceItemId ?? itemId,
      targetItemId: op.targetItemId ?? null,
    };
  }

  const changed = TRACKED_FIELDS.filter((key) => !sameValue(before[key], after[key]));
  if (changed.length === 0) return null;

  if (changed.length === 1 && changed[0] === 'quantity') {
    return {
      ...base,
      type: 'qty',
      before: before.quantity,
      after: after.quantity,
      delta: roundQty(after.quantity - before.quantity),
      // Групуємо лише «звичайні» зміни −/+, не скасування й не покупки.
      groupable: !opIsNew,
    };
  }

  if (changed.length === 1 && changed[0] === 'locationId') {
    return {
      ...base,
      type: 'move',
      fromLocationId: before.locationId,
      toLocationId: after.locationId,
      amount: roundQty(after.quantity),
      quantityBefore: before.quantity,
      full: true,
      sourceItemId: itemId,
      targetItemId: itemId,
    };
  }

  return { ...base, type: 'update', before: pick(before, changed), after: pick(after, changed) };
}

// ---------------- Групування дрібних змін кількості ----------------

export interface QtyGroup {
  type: string;
  uid: string;
  groupable?: boolean;
  before: number;
  after: number;
  delta: number;
  startedAtMs: number;
  lastAtMs: number;
  count: number;
  eventIds: readonly string[];
}

export interface QtyChange {
  uid: string;
  before: number;
  after: number;
  delta: number;
  atMs: number;
  eventId: string;
}

/**
 * Можна злити, якщо останній запис по товару — групована зміна кількості
 * тієї ж людини, і з початку групи минуло менше вікна (60 с).
 */
export function canMergeQty(group: QtyGroup | null, change: QtyChange, windowMs: number): boolean {
  if (!group) return false;
  if (group.type !== 'qty' || group.groupable !== true) return false;
  if (group.uid !== change.uid) return false;
  return Math.abs(change.atMs - group.startedAtMs) < windowMs;
}

const MAX_EVENT_IDS = 60;

/**
 * Зливає зміну в групу. Порядок доставки подій не гарантований, тому
 * «до» береться з найранішої події, «після» — з найпізнішої, а дельта — сума.
 */
export function mergeQty(group: QtyGroup, change: QtyChange): QtyGroup {
  const earlier = change.atMs < group.startedAtMs;
  const later = change.atMs >= group.lastAtMs;
  return {
    ...group,
    before: earlier ? change.before : group.before,
    after: later ? change.after : group.after,
    delta: roundQty(group.delta + change.delta),
    startedAtMs: Math.min(group.startedAtMs, change.atMs),
    lastAtMs: Math.max(group.lastAtMs, change.atMs),
    count: group.count + 1,
    eventIds: [...group.eventIds, change.eventId].slice(-MAX_EVENT_IDS),
  };
}

/** Зміни взаємно скасувалися (+1, −1) — запис не потрібен. */
export function isEmptyGroup(group: Pick<QtyGroup, 'delta'>): boolean {
  return roundQty(group.delta) === 0;
}

/** Ім'я для історії береться з облікового запису, а не з введення користувача. */
export function displayNameFromToken(token: { name?: unknown; email?: unknown }): string {
  if (typeof token.name === 'string' && token.name.trim()) return token.name.trim().slice(0, 80);
  if (typeof token.email === 'string' && token.email.includes('@')) {
    return token.email.split('@')[0]!.slice(0, 80);
  }
  return 'Користувач';
}

export function normalizeInviteCode(raw: unknown): string {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

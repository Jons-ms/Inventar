import { doc, serverTimestamp, Timestamp, writeBatch, collection } from 'firebase/firestore';
import { z } from 'zod';
import { requireUser } from '@/features/auth/authStore';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { currentSpaceId } from '@/features/spaces/spacesStore';
import { db } from '@/lib/firebase';
import { toNameLower } from '@/lib/inventory';
import { clampQty } from '@/lib/quantity';
import { isUnitId, DEFAULT_UNIT } from '@/lib/units';

export const BACKUP_VERSION = 1;

/** Резервна копія простору у JSON (включно з кошиком). */
export function buildBackup(spaceName: string) {
  const { items, locations, categories, shopping } = useSpaceData.getState();
  const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
  return {
    app: 'inventar',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    space: { name: spaceName },
    locations: locations.map(({ id, name, icon, color, parentId, order }) => ({ id, name, icon, color, parentId: parentId ?? null, order })),
    categories: categories.map(({ id, name, emoji, color, order }) => ({ id, name, emoji, color, order })),
    items: items.map((i) => ({
      id: i.id,
      name: i.name,
      categoryId: i.categoryId,
      locationId: i.locationId,
      quantity: i.quantity,
      unit: i.unit,
      minimum: i.minimum,
      target: i.target ?? null,
      expiresAt: iso(i.expiresAt),
      price: i.price ?? null,
      barcode: i.barcode ?? null,
      note: i.note ?? null,
      deletedAt: iso(i.deletedAt),
    })),
    shopping: shopping.map(({ name, qty, unit, checked }) => ({ name, qty, unit, checked })),
  };
}

export function downloadBackup(spaceName: string): void {
  const data = buildBackup(spaceName);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `inventar-${stamp}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const backupSchema = z.object({
  app: z.literal('inventar'),
  version: z.number(),
  locations: z.array(
    z.object({ id: z.string(), name: z.string().min(1).max(40), icon: z.string().max(32), color: z.string(), parentId: z.string().nullable().optional(), order: z.number() }),
  ),
  categories: z.array(z.object({ id: z.string(), name: z.string().min(1).max(40), emoji: z.string().max(16), color: z.string(), order: z.number() })),
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string().min(1).max(120),
      categoryId: z.string(),
      locationId: z.string(),
      quantity: z.number().min(0),
      unit: z.string(),
      minimum: z.number().min(0),
      target: z.number().nullable().optional(),
      expiresAt: z.string().nullable().optional(),
      price: z.number().nullable().optional(),
      barcode: z.string().nullable().optional(),
      note: z.string().nullable().optional(),
      deletedAt: z.string().nullable().optional(),
    }),
  ),
});

export type Backup = z.infer<typeof backupSchema>;

export function parseBackup(text: string): Backup {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Файл не є коректним JSON.');
  }
  const result = backupSchema.safeParse(json);
  if (!result.success) throw new Error('Це не схоже на резервну копію «Інвентар».');
  return result.data;
}

export interface ImportPlan {
  newLocations: number;
  newCategories: number;
  newItems: number;
  skippedItems: number;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Відновлення з копії в поточний простір без затирання даних:
 * локації й категорії зіставляються за назвою, товари додаються лише ті, яких ще немає
 * (за назвою + одиницею + локацією). Товари з кошика копії не відновлюються.
 */
export async function importBackup(backup: Backup, dryRun: boolean): Promise<ImportPlan> {
  const state = useSpaceData.getState();
  const spaceId = currentSpaceId();
  const uid = requireUser().uid;
  const lower = (s: string) => s.trim().toLocaleLowerCase('uk');
  const locMap = new Map<string, string>();
  const catMap = new Map<string, string>();
  const writes: { path: string; data: Record<string, unknown> }[] = [];
  let order = state.locations.length;

  for (const loc of backup.locations) {
    const existing = state.locations.find((l) => lower(l.name) === lower(loc.name));
    if (existing) locMap.set(loc.id, existing.id);
    else {
      const ref = doc(collection(db, 'spaces', spaceId, 'locations'));
      locMap.set(loc.id, ref.id);
      writes.push({ path: ref.path, data: { name: loc.name, icon: loc.icon || 'box', color: HEX.test(loc.color) ? loc.color : '#6b6760', order: order++, parentId: null } });
    }
  }
  order = state.categories.length;
  for (const cat of backup.categories) {
    const existing = state.categories.find((c) => lower(c.name) === lower(cat.name));
    if (existing) catMap.set(cat.id, existing.id);
    else {
      const ref = doc(collection(db, 'spaces', spaceId, 'categories'));
      catMap.set(cat.id, ref.id);
      writes.push({ path: ref.path, data: { name: cat.name, emoji: cat.emoji || '📦', color: HEX.test(cat.color) ? cat.color : '#6b6760', order: order++ } });
    }
  }
  const newLocations = writes.filter((w) => w.path.includes('/locations/')).length;
  const newCategories = writes.length - newLocations;

  let newItems = 0;
  let skippedItems = 0;
  const fallbackCat = state.categories.at(-1)?.id ?? catMap.values().next().value ?? 'other';
  const fallbackLoc = state.locations[0]?.id ?? locMap.values().next().value ?? '';
  for (const item of backup.items) {
    if (item.deletedAt) continue;
    const locationId = locMap.get(item.locationId) ?? fallbackLoc;
    const unit = isUnitId(item.unit) ? item.unit : DEFAULT_UNIT;
    const nameLower = toNameLower(item.name);
    const exists = state.items.some((i) => !i.deletedAt && i.nameLower === nameLower && i.unit === unit && i.locationId === locationId);
    if (exists || !locationId) {
      skippedItems++;
      continue;
    }
    newItems++;
    const ref = doc(collection(db, 'spaces', spaceId, 'items'));
    writes.push({
      path: ref.path,
      data: {
        name: item.name.trim(),
        nameLower,
        categoryId: catMap.get(item.categoryId) ?? fallbackCat,
        locationId,
        quantity: clampQty(item.quantity),
        unit,
        minimum: clampQty(item.minimum),
        target: item.target ?? null,
        expiresAt: item.expiresAt ? Timestamp.fromDate(new Date(item.expiresAt)) : null,
        price: item.price ?? null,
        barcode: item.barcode ?? null,
        note: item.note ?? null,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
        deletedAt: null,
      },
    });
  }

  if (!dryRun) {
    for (let i = 0; i < writes.length; i += 400) {
      const batch = writeBatch(db);
      for (const w of writes.slice(i, i + 400)) batch.set(doc(db, w.path), w.data);
      await batch.commit();
    }
  }
  return { newLocations, newCategories, newItems, skippedItems };
}

import { FieldValue, getFirestore, Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HISTORY_GROUP_WINDOW_MS, REGION } from './config';
import {
  canMergeQty,
  isEmptyGroup,
  mergeQty,
  planHistory,
  type HistoryPlan,
  type ItemSnapshot,
  type QtyGroup,
} from './historyPlan';

async function resolveUserName(spaceRef: DocumentReference, uid: string): Promise<string> {
  const member = await spaceRef.collection('members').doc(uid).get();
  const name = member.get('name');
  if (typeof name === 'string' && name) return name;
  const user = await spaceRef.firestore.doc(`users/${uid}`).get();
  const userName = user.get('name');
  return typeof userName === 'string' && userName ? userName : 'Невідомо';
}

async function resolveLocationNames(
  spaceRef: DocumentReference,
  ids: readonly string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const snaps = await Promise.all(unique.map((id) => spaceRef.collection('locations').doc(id).get()));
  const names = new Map<string, string>();
  snaps.forEach((snap, i) => names.set(unique[i]!, (snap.get('name') as string | undefined) ?? '—'));
  return names;
}

function docIdForEvent(eventId: string): string {
  return eventId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120) || `e${Date.now()}`;
}

function payloadFor(plan: HistoryPlan, names: Map<string, string>): Record<string, unknown> {
  switch (plan.type) {
    case 'create':
      return { before: null, after: plan.after, delta: null };
    case 'qty':
      return {
        before: plan.before,
        after: plan.after,
        delta: plan.delta,
        groupable: plan.groupable,
      };
    case 'move':
      return {
        before: {
          locationId: plan.fromLocationId,
          locationName: names.get(plan.fromLocationId) ?? '—',
          quantity: plan.quantityBefore,
          itemId: plan.sourceItemId,
        },
        after: {
          locationId: plan.toLocationId,
          locationName: names.get(plan.toLocationId) ?? '—',
          itemId: plan.targetItemId,
        },
        delta: plan.amount,
        full: plan.full,
      };
    case 'update':
      return { before: plan.before, after: plan.after, delta: null };
    case 'delete':
      return { before: { quantity: plan.quantity }, after: null, delta: null };
    case 'restore':
      return { before: null, after: { quantity: plan.quantity }, delta: null };
  }
}

/**
 * Тригер історії: кожна зміна товару → запис у spaces/{spaceId}/history.
 * uid береться з поля updatedBy (правила гарантують, що це автор запису),
 * ім'я — з members/{uid} на сервері, час — серверний час події.
 */
export const onItemWritten = onDocumentWritten(
  { document: 'spaces/{spaceId}/items/{itemId}', region: REGION, retry: false },
  async (event) => {
    const change = event.data;
    if (!change) return;
    const before = change.before.exists ? (change.before.data() as ItemSnapshot) : null;
    const after = change.after.exists ? (change.after.data() as ItemSnapshot) : null;
    const { spaceId, itemId } = event.params;
    const plan = planHistory(before, after, itemId);
    if (!plan) return;

    const db = getFirestore();
    const spaceRef = db.doc(`spaces/${spaceId}`);
    const history = spaceRef.collection('history');
    const atMs = Number.isFinite(Date.parse(event.time)) ? Date.parse(event.time) : Date.now();
    const locationIds =
      plan.type === 'move' ? [plan.fromLocationId, plan.toLocationId] : [plan.locationId];
    const [userName, names] = await Promise.all([
      resolveUserName(spaceRef, plan.uid),
      resolveLocationNames(spaceRef, locationIds),
    ]);
    const locationName =
      plan.type === 'move'
        ? `${names.get(plan.fromLocationId) ?? '—'} → ${names.get(plan.toLocationId) ?? '—'}`
        : (names.get(plan.locationId) ?? '—');

    const entry = {
      itemId,
      itemName: plan.itemName,
      type: plan.type,
      unit: plan.unit,
      source: plan.source,
      locationName,
      uid: plan.uid,
      userName,
      at: Timestamp.fromMillis(atMs),
      startedAt: Timestamp.fromMillis(atMs),
      count: 1,
      eventIds: [event.id],
      ...payloadFor(plan, names),
    };
    const newRef = history.doc(docIdForEvent(event.id));

    if (plan.type !== 'qty' || !plan.groupable) {
      try {
        await newRef.create(entry);
      } catch (err) {
        if ((err as { code?: number }).code !== 6) throw err; // 6 = ALREADY_EXISTS → повторна доставка
      }
      return;
    }

    await db.runTransaction(async (tx) => {
      const [lastSnap, existing] = await Promise.all([
        tx.get(history.where('itemId', '==', itemId).orderBy('at', 'desc').limit(1)),
        tx.get(newRef),
      ]);
      if (existing.exists) return;
      const last = lastSnap.docs[0];
      const lastData = last?.data();
      if (lastData && Array.isArray(lastData.eventIds) && lastData.eventIds.includes(event.id)) {
        return;
      }
      const qtyChange = {
        uid: plan.uid,
        before: plan.before,
        after: plan.after,
        delta: plan.delta,
        atMs,
        eventId: event.id,
      };
      const group: QtyGroup | null =
        last && lastData
          ? {
              type: lastData.type,
              uid: lastData.uid,
              groupable: lastData.groupable,
              before: lastData.before,
              after: lastData.after,
              delta: lastData.delta ?? 0,
              startedAtMs: (lastData.startedAt as Timestamp | undefined)?.toMillis() ?? 0,
              lastAtMs: (lastData.at as Timestamp | undefined)?.toMillis() ?? 0,
              count: lastData.count ?? 1,
              eventIds: lastData.eventIds ?? [],
            }
          : null;

      if (last && group && canMergeQty(group, qtyChange, HISTORY_GROUP_WINDOW_MS)) {
        const merged = mergeQty(group, qtyChange);
        if (isEmptyGroup(merged)) {
          tx.delete(last.ref);
          return;
        }
        tx.update(last.ref, {
          before: merged.before,
          after: merged.after,
          delta: merged.delta,
          count: merged.count,
          eventIds: merged.eventIds,
          startedAt: Timestamp.fromMillis(merged.startedAtMs),
          at: Timestamp.fromMillis(merged.lastAtMs),
          userName,
          locationName,
          itemName: plan.itemName,
          mergedAt: FieldValue.serverTimestamp(),
        });
        return;
      }
      tx.set(newRef, entry);
    });
    logger.debug('history written', { spaceId, itemId, type: plan.type });
  },
);

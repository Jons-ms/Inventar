import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { logger } from 'firebase-functions';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { REGION } from './config';
import { becameOutOfStock, isDeadTokenError, outOfStockMessage } from './notifyPlan';

/**
 * Push (FCM): товар закінчився → сповіщення всім учасникам простору, крім автора зміни.
 * Токени пристроїв — у users/{uid}/devices/{token} (записує сам користувач).
 */
export const onItemOutOfStock = onDocumentWritten(
  { document: 'spaces/{spaceId}/items/{itemId}', region: REGION, retry: false },
  async (event) => {
    const change = event.data;
    if (!change) return;
    const before = change.before.exists ? (change.before.data() as { name: string; quantity: number; deletedAt?: unknown }) : null;
    const after = change.after.exists
      ? (change.after.data() as { name: string; quantity: number; deletedAt?: unknown; locationId?: string; updatedBy?: string })
      : null;
    if (!after || !becameOutOfStock(before, after)) return;

    const db = getFirestore();
    const spaceRef = db.doc(`spaces/${event.params.spaceId}`);
    const [members, location] = await Promise.all([
      spaceRef.collection('members').get(),
      after.locationId ? spaceRef.collection('locations').doc(after.locationId).get() : null,
    ]);
    const author = members.docs.find((m) => m.id === after.updatedBy);
    const recipients = members.docs.filter((m) => m.id !== after.updatedBy).map((m) => m.id);
    if (recipients.length === 0) return;

    const deviceSnaps = await Promise.all(recipients.map((uid) => db.collection(`users/${uid}/devices`).get()));
    const devices = deviceSnaps.flatMap((s) => s.docs);
    const tokens = devices.map((d) => String(d.get('token') ?? d.id));
    if (tokens.length === 0) return;

    const { title, body } = outOfStockMessage(
      after.name,
      (location?.get('name') as string | undefined) ?? '',
      (author?.get('name') as string | undefined) ?? 'Хтось',
    );
    const res = await getMessaging().sendEachForMulticast({
      tokens,
      notification: { title, body },
      data: { link: '/shopping', itemId: event.params.itemId, spaceId: event.params.spaceId },
      webpush: {
        fcmOptions: { link: '/shopping' },
        notification: { icon: '/pwa-192x192.png', badge: '/pwa-64x64.png', tag: `out-${event.params.itemId}`, lang: 'uk' },
      },
    });
    // Прибираємо токени пристроїв, які більше не зареєстровані
    await Promise.all(
      res.responses.map((r, i) => (!r.success && isDeadTokenError(r.error?.code) ? devices[i]?.ref.delete() : undefined)),
    );
    logger.info('out-of-stock push', { sent: res.successCount, failed: res.failureCount });
  },
);

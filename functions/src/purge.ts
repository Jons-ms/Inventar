import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { logger } from 'firebase-functions';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { REGION, TRASH_RETENTION_DAYS } from './config';

const PAGE = 300;

/** Щодня остаточно видаляє товари, що пролежали в кошику понад 30 днів, і прострочені запрошення. */
export const purgeTrash = onSchedule(
  { schedule: 'every day 03:30', timeZone: 'Europe/Kyiv', region: REGION },
  async () => {
    const db = getFirestore();
    const cutoff = Timestamp.fromMillis(Date.now() - TRASH_RETENTION_DAYS * 86_400_000);
    let removed = 0;
    for (;;) {
      const snap = await db.collectionGroup('items').where('deletedAt', '<=', cutoff).limit(PAGE).get();
      if (snap.empty) break;
      const batch = db.batch();
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      const bucket = getStorage().bucket();
      await Promise.all(
        snap.docs.map((d) => bucket.deleteFiles({ prefix: `${d.ref.path}/` }).catch(() => undefined)),
      );
      removed += snap.size;
      if (snap.size < PAGE) break;
    }
    const invites = await db
      .collectionGroup('invites')
      .where('expiresAt', '<=', Timestamp.now())
      .limit(500)
      .get();
    if (!invites.empty) {
      const batch = db.batch();
      invites.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    logger.info('purgeTrash done', { removedItems: removed, removedInvites: invites.size });
  },
);

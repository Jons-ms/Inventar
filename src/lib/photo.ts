import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';

/** Стискає фото до ≤ 1280 px по довшій стороні (JPEG ~0.82) — менше трафіку й місця. */
export async function compressImage(file: File, maxSide = 1280): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve) =>
    canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.82),
  );
}

export async function uploadItemPhoto(spaceId: string, itemId: string, file: File): Promise<string> {
  const blob = await compressImage(file);
  const photoRef = ref(storage, `spaces/${spaceId}/items/${itemId}/photo-${Date.now()}.jpg`);
  await uploadBytes(photoRef, blob, { contentType: 'image/jpeg', cacheControl: 'public,max-age=31536000' });
  return getDownloadURL(photoRef);
}

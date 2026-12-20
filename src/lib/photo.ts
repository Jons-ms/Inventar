/**
 * Фото товару зберігається як стиснена мініатюра (data URL JPEG) прямо в документі Firestore:
 * Cloud Storage недоступний на безкоштовному плані. Ліміт — ~200 КБ тексту.
 */
export const MAX_PHOTO_CHARS = 200_000;

export async function photoToDataUrl(file: Blob, maxSide = 640): Promise<string> {
  const bitmap = await createImageBitmap(file);
  let side = maxSide;
  let quality = 0.78;
  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) break;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.length <= MAX_PHOTO_CHARS) return url;
      side = Math.round(side * 0.8);
      quality = Math.max(0.5, quality - 0.08);
    }
  } finally {
    bitmap.close();
  }
  throw new Error('Фото завелике навіть після стиснення.');
}

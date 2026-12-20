/**
 * Розпізнавання штрихкодів. Якщо браузер уміє сам (BarcodeDetector у Chrome на Android),
 * використовуємо вбудований; інакше (Safari на iPhone, Firefox, ПК) — ZXing у WebAssembly.
 * Файл .wasm іде разом із застосунком, без сторонніх CDN.
 */
export interface Detector {
  detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]>;
}

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'] as const;

interface NativeDetectorCtor {
  new (opts?: { formats?: string[] }): Detector;
  getSupportedFormats?: () => Promise<string[]>;
}

async function nativeDetector(): Promise<Detector | null> {
  const Ctor = (window as unknown as { BarcodeDetector?: NativeDetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    const supported = (await Ctor.getSupportedFormats?.()) ?? [];
    const formats = FORMATS.filter((f) => supported.includes(f));
    if (!formats.includes('ean_13')) return null;
    return new Ctor({ formats });
  } catch {
    return null;
  }
}

async function wasmDetector(): Promise<Detector> {
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
    },
  });
  return new BarcodeDetector({ formats: [...FORMATS] });
}

let cached: Promise<Detector> | null = null;

export function getDetector(): Promise<Detector> {
  cached ??= nativeDetector().then((d) => d ?? wasmDetector());
  cached.catch(() => {
    cached = null;
  });
  return cached;
}

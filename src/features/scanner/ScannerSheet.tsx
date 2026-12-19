import { CameraOff, ScanBarcode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Sheet } from '@/components/ui/Sheet';
import { sheets, useSheets } from '@/features/items/sheetsStore';
import { useSpaceData } from '@/features/spaces/spaceDataStore';

interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

/** Знайдений штрихкод: відкрити наявний товар або створити новий зі штрихкодом. */
function handleCode(code: string) {
  const item = useSpaceData.getState().items.find((i) => !i.deletedAt && i.barcode === code);
  sheets.closeScanner();
  if (item) {
    if (window.matchMedia('(min-width: 1024px)').matches) sheets.openDetails(item.id);
    else sheets.openDetails(item.id);
  } else {
    sheets.openAdd({ barcode: code });
  }
}

export function ScannerSheet() {
  const open = useSheets((s) => s.scanner);
  return (
    <Sheet open={open} onOpenChange={(o) => !o && sheets.closeScanner()} title="Сканувати штрихкод">
      {open ? <Scanner /> : null}
    </Sheet>
  );
}

function Scanner() {
  const video = useRef<HTMLVideoElement>(null);
  const supported = typeof window !== 'undefined' && 'BarcodeDetector' in window;
  const [error, setError] = useState<string | null>(supported ? null : 'Цей браузер не вміє розпізнавати штрихкоди камерою. Введіть код вручну.');
  const [manual, setManual] = useState('');

  useEffect(() => {
    if (!supported || !window.BarcodeDetector) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    const detector = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'] });
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then(async (s) => {
        stream = s;
        if (!video.current) return;
        video.current.srcObject = s;
        await video.current.play();
        const loop = async () => {
          if (stopped || !video.current) return;
          try {
            const codes = await detector.detect(video.current);
            if (codes[0]?.rawValue) {
              stopped = true;
              handleCode(codes[0].rawValue);
              return;
            }
          } catch {
            // кадр ще не готовий
          }
          window.setTimeout(loop, 250);
        };
        void loop();
      })
      .catch(() => setError('Немає доступу до камери. Дозвольте його в налаштуваннях браузера або введіть код вручну.'));
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [supported]);

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <div className="flex items-start gap-3 rounded-2xl bg-surface-2 p-4 text-sm text-muted">
          <CameraOff aria-hidden className="size-5 shrink-0" />
          {error}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-3xl bg-black">
          <video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" />
          <div aria-hidden className="pointer-events-none absolute inset-x-10 top-1/2 h-0.5 -translate-y-1/2 bg-accent shadow-[0_0_12px_var(--accent)]" />
        </div>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (manual.trim()) handleCode(manual.trim());
        }}
      >
        <Field label="Код вручну" className="flex-1">
          {(p) => <Input {...p} inputMode="numeric" value={manual} onChange={(e) => setManual(e.target.value)} />}
        </Field>
        <Button type="submit" disabled={!manual.trim()}>
          <ScanBarcode aria-hidden className="size-5" />
          Знайти
        </Button>
      </form>
    </div>
  );
}

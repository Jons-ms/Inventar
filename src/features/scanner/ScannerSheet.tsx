import { Camera, CameraOff, Link2, PackagePlus, ScanBarcode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Sheet } from '@/components/ui/Sheet';
import { sheets, useSheets } from '@/features/items/sheetsStore';
import { useSpaceData } from '@/features/spaces/spaceDataStore';
import { addBarcode } from '@/features/items/itemsApi';
import { ItemPicker } from '@/features/items/ItemPicker';
import { hasBarcode } from '@/lib/barcodes';
import { getDetector, type Detector } from './detector';

/** Знайдений штрихкод: товар із ним (серед усіх його кодів) або null. */
function findByCode(code: string) {
  return useSpaceData.getState().items.find((i) => !i.deletedAt && hasBarcode(i.barcode, code)) ?? null;
}

export function ScannerSheet() {
  const open = useSheets((s) => s.scanner);
  return (
    <Sheet open={open} onOpenChange={(o) => !o && sheets.closeScanner()} title="Сканувати штрихкод">
      {open ? <ScanFlow /> : null}
    </Sheet>
  );
}

/** Сканування → знайдений товар; невідомий код — новий товар або ще один код наявного. */
function ScanFlow() {
  const [unknown, setUnknown] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  const onCode = (code: string) => {
    const item = findByCode(code);
    if (item) {
      sheets.closeScanner();
      sheets.openDetails(item.id);
    } else {
      setUnknown(code);
    }
  };

  if (!unknown) return <Scanner onCode={onCode} />;

  if (linking) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[15px]">
          До якого товару додати штрихкод <b className="tabular">{unknown}</b>? Після цього сканування цього коду
          відкриватиме обраний товар.
        </p>
        <ItemPicker
          label="Знайти товар для штрихкоду"
          onPick={(item) => {
            addBarcode(item, unknown);
            toast.success(`Штрихкод додано до «${item.name}»`, { description: 'Вкажіть, скільки додалося.' });
            sheets.closeScanner();
            sheets.openQty(item.id);
          }}
        />
        <Button variant="ghost" onClick={() => setLinking(false)}>
          Назад
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl bg-surface-2 p-4">
        <p className="text-sm text-muted">Відскановано новий штрихкод</p>
        <p className="mt-0.5 text-lg font-semibold tabular">{unknown}</p>
      </div>
      <Button size="lg" block onClick={() => {
          sheets.closeScanner();
          sheets.openAdd({ barcode: unknown });
        }}>
        <PackagePlus aria-hidden className="size-5" />
        Новий товар з цим кодом
      </Button>
      <Button size="lg" variant="secondary" block onClick={() => setLinking(true)}>
        <Link2 aria-hidden className="size-5" />
        Додати до наявного товару
      </Button>
      <p className="px-1 text-sm text-muted">
        Наприклад, ви купили ту саму гречку іншого бренду: додайте її штрихкод до наявної «Гречки», і обидва коди
        вестимуть до одного товару.
      </p>
      <Button variant="ghost" onClick={() => setUnknown(null)}>
        <ScanBarcode aria-hidden className="size-5" />
        Сканувати ще раз
      </Button>
    </div>
  );
}

function Scanner({ onCode: onCodeProp }: { onCode: (code: string) => void }) {
  // Камера запускається один раз; обробник беремо найсвіжіший через ref
  const onCodeRef = useRef(onCodeProp);
  useEffect(() => {
    onCodeRef.current = onCodeProp;
  });
  const onCode = (code: string) => onCodeRef.current(code);
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting');
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw Object.assign(new Error('no-camera-api'), { name: 'NoCameraApi' });
      }
      const [detector, s] = await Promise.all([
        getDetector(),
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        }),
      ]);
      stream = s;
      if (stopped || !video.current) return;
      video.current.srcObject = s;
      await video.current.play();
      setStatus('scanning');
      loop(detector);
    };

    const loop = (detector: Detector) => {
      const tick = async () => {
        if (stopped || !video.current) return;
        try {
          if (video.current.readyState >= 2) {
            const codes = await detector.detect(video.current);
            const value = codes.find((c) => c.rawValue)?.rawValue;
            if (value && !stopped) {
              stopped = true;
              navigator.vibrate?.(40);
              onCodeRef.current(value);
              return;
            }
          }
        } catch {
          // кадр ще не готовий
        }
        timer = window.setTimeout(() => void tick(), 200);
      };
      void tick();
    };

    start().catch((err: unknown) => {
      if (stopped) return;
      const name = (err as { name?: string }).name;
      setStatus('error');
      setError(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Немає доступу до камери. Дозвольте його в налаштуваннях браузера — або сфотографуйте штрихкод чи введіть код вручну.'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'Камеру не знайдено. Сфотографуйте штрихкод або введіть код вручну.'
            : name === 'NoCameraApi'
              ? 'Камера тут недоступна (потрібне захищене з’єднання https). Сфотографуйте штрихкод або введіть код вручну.'
              : 'Не вдалося запустити сканер. Сфотографуйте штрихкод або введіть код вручну.',
      );
    });

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const scanPhoto = async (file: File) => {
    setPhotoBusy(true);
    try {
      const detector = await getDetector();
      const bitmap = await createImageBitmap(file);
      const codes = await detector.detect(bitmap);
      bitmap.close?.();
      const value = codes.find((c) => c.rawValue)?.rawValue;
      if (value) onCode(value);
      else toast.error('Штрихкод на фото не знайдено', { description: 'Сфотографуйте ближче, рівно й при доброму світлі.' });
    } catch {
      toast.error('Не вдалося розпізнати фото');
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {status === 'error' ? (
        <div className="flex items-start gap-3 rounded-2xl bg-surface-2 p-4 text-sm text-muted" role="alert">
          <CameraOff aria-hidden className="size-5 shrink-0" />
          {error}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-3xl bg-black">
          <video ref={video} muted playsInline autoPlay className="aspect-[4/3] w-full object-cover" />
          <div aria-hidden className="pointer-events-none absolute inset-x-8 top-1/2 h-28 -translate-y-1/2 rounded-2xl border-2 border-white/80" />
          <div aria-hidden className="pointer-events-none absolute inset-x-10 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-accent shadow-[0_0_12px_var(--accent)]" />
          <p className="absolute inset-x-0 bottom-3 text-center text-sm font-medium text-white drop-shadow" aria-live="polite">
            {status === 'starting' ? 'Вмикаємо камеру…' : 'Наведіть камеру на штрихкод'}
          </p>
        </div>
      )}
      <label className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong px-4 text-[15px] font-medium hover:bg-surface-2 focus-within:outline-2 focus-within:outline-accent">
        <Camera aria-hidden className="size-5 text-muted" />
        {photoBusy ? 'Розпізнаємо…' : 'Сфотографувати штрихкод'}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          disabled={photoBusy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void scanPhoto(file);
          }}
        />
      </label>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (manual.trim()) onCode(manual.trim());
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

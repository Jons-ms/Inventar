import { Plus, X } from 'lucide-react';
import { useId, useState } from 'react';
import { joinBarcodes, MAX_BARCODE_LEN, MAX_BARCODES, parseBarcodes } from '@/lib/barcodes';
import { IconButton } from './Button';

/** Кілька штрихкодів одного товару: чипи з кнопкою «прибрати» і поле для нового коду. */
export function BarcodesField({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const id = useId();
  const codes = parseBarcodes(value);
  const [draft, setDraft] = useState('');
  const full = codes.length >= MAX_BARCODES;

  const add = () => {
    const fresh = parseBarcodes(draft);
    if (!fresh.length) return;
    onChange(joinBarcodes([...codes, ...fresh]) ?? '');
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-fg">
        Штрихкоди<span className="ml-1 font-normal text-muted">(необов’язково)</span>
      </label>
      {codes.length ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Штрихкоди товару">
          {codes.map((code) => (
            <li
              key={code}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border bg-surface-2 pr-1 pl-3 text-sm font-medium tabular"
            >
              {code}
              <button
                type="button"
                aria-label={`Прибрати штрихкод ${code}`}
                onClick={() => onChange(joinBarcodes(codes.filter((c) => c !== code)) ?? '')}
                className="flex size-7 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-fg"
              >
                <X aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-center gap-2">
        <input
          id={id}
          value={draft}
          disabled={full}
          inputMode="numeric"
          autoComplete="off"
          maxLength={MAX_BARCODE_LEN}
          enterKeyHint="done"
          placeholder={codes.length ? 'Ще один код (інший бренд)…' : 'Код з упаковки'}
          aria-invalid={error ? true : undefined}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={add}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          className="min-h-12 w-full rounded-2xl border border-border bg-surface px-3.5 text-[16px] text-fg placeholder:text-faint focus:border-accent focus:outline-none aria-[invalid=true]:border-danger disabled:opacity-60"
        />
        <IconButton label="Додати штрихкод" variant="secondary" disabled={!draft.trim() || full} onClick={add}>
          <Plus className="size-5" />
        </IconButton>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      ) : (
        <p className="text-sm text-muted">Один товар може мати кілька кодів — наприклад, від різних брендів.</p>
      )}
    </div>
  );
}

import { CloudOff, RefreshCw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useOnline } from '@/hooks/useOnline';
import { countLabel } from '@/lib/format';
import { useWrites } from '@/lib/writes';

/** «Немає мережі» + розмір черги змін; після появи мережі — «Синхронізуємо…». */
export function OfflineBanner() {
  const online = useOnline();
  const pending = useWrites((s) => s.pending);
  const show = !online || pending > 0;
  return (
    <div aria-live="polite" className="pointer-events-none">
      <AnimatePresence>
        {show && (!online || pending > 0) ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            {!online ? (
              <div className="flex items-center justify-center gap-2 bg-fg px-4 py-1.5 text-center text-[13px] font-medium text-bg" role="status">
                <CloudOff aria-hidden className="size-4" />
                Немає мережі.{' '}
                {pending > 0
                  ? `${countLabel(pending, ['зміна чекає', 'зміни чекають', 'змін чекають'])} на синхронізацію`
                  : 'Зміни збережуться й синхронізуються пізніше'}
              </div>
            ) : pending > 0 ? (
              <div className="flex items-center justify-center gap-2 bg-accent-soft px-4 py-1 text-[12px] font-medium text-accent-text" role="status">
                <RefreshCw aria-hidden className="size-3.5 animate-spin" />
                Синхронізуємо…
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

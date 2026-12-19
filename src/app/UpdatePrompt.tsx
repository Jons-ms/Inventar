import { useEffect } from 'react';
import { toast } from 'sonner';
import { useRegisterSW } from 'virtual:pwa-register/react';

/** Нова версія застосунку: пропонуємо оновитися тостом (без alert). */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) window.setInterval(() => void registration.update(), 60 * 60 * 1000);
    },
  });

  useEffect(() => {
    if (offlineReady) {
      toast.success('Застосунок готовий до роботи офлайн');
      setOfflineReady(false);
    }
  }, [offlineReady, setOfflineReady]);

  useEffect(() => {
    if (needRefresh) {
      toast('Доступна нова версія', {
        duration: Infinity,
        action: { label: 'Оновити', onClick: () => void updateServiceWorker(true) },
      });
    }
  }, [needRefresh, updateServiceWorker]);

  return null;
}

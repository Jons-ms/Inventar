import { create } from 'zustand';

/** Подія Chrome/Edge/Samsung Internet: браузер готовий показати вікно встановлення. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallState {
  event: InstallPromptEvent | null;
  installed: boolean;
}

export const useInstall = create<InstallState>(() => ({ event: null, installed: false }));

/** Викликати до рендеру: подія приходить один раз, невдовзі після завантаження сторінки. */
export function watchInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Браузер і далі показує власну підказку, тож preventDefault не викликаємо
    useInstall.setState({ event: e as InstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => useInstall.setState({ event: null, installed: true }));
}

export async function promptInstall(): Promise<void> {
  const { event } = useInstall.getState();
  if (!event) return;
  // Подію можна використати лише раз
  useInstall.setState({ event: null });
  await event.prompt();
  await event.userChoice;
}

export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export type InstallPlatform = 'ios' | 'android' | 'desktop';

/** iPadOS називає себе Mac, тому додатково дивимося на сенсорний екран. */
export function detectPlatform(ua: string, touchPoints: number): InstallPlatform {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

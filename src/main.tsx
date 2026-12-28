import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { ConfigMissing } from './app/ConfigMissing';
import { isFirebaseConfigured } from './lib/env';
import { watchInstallPrompt } from './lib/installPrompt';
import { startThemeSync } from './features/settings/themeStore';

startThemeSync();
watchInstallPrompt();
const root = createRoot(document.getElementById('root')!);

if (!isFirebaseConfigured) {
  root.render(<ConfigMissing />);
} else {
  // Firebase ініціалізується лише за наявності конфігу
  void Promise.all([import('./app/App'), import('./features/auth/authStore')]).then(([{ App }, auth]) => {
    auth.startAuthListener();
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
}

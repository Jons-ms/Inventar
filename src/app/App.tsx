import { MotionConfig } from 'motion/react';
import { RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { useTheme } from '@/features/settings/themeStore';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { router } from './router';
import { UpdatePrompt } from './UpdatePrompt';

export function App() {
  const choice = useTheme((s) => s.choice);
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const dark = choice === 'dark' || (choice === 'system' && systemDark);
  return (
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} />
      <Toaster
        position="top-center"
        theme={dark ? 'dark' : 'light'}
        closeButton
        offset={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}
        mobileOffset={{ top: 'calc(env(safe-area-inset-top) + 8px)' }}
        toastOptions={{
          classNames: {
            toast: '!rounded-2xl !border-border !bg-elevated !text-fg !shadow-float !font-sans',
            description: '!text-muted',
            actionButton: '!bg-accent !text-accent-fg !rounded-lg !font-semibold',
          },
        }}
      />
      <UpdatePrompt />
    </MotionConfig>
  );
}

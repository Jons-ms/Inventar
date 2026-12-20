import { useRouteError } from 'react-router';
import { Button } from '@/components/ui/Button';

export function RouteError() {
  const error = useRouteError();
  console.error(error);
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-bold">Щось пішло не так</h1>
      <p className="max-w-sm text-muted">Спробуйте перезавантажити сторінку. Ваші дані збережено.</p>
      <Button onClick={() => window.location.assign('/')}>Перезавантажити</Button>
    </main>
  );
}

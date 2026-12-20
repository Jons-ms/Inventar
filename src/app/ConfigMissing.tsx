/** Показується, якщо не заповнено .env (і не ввімкнено емулятори). */
export function ConfigMissing() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6">
      <div className="max-w-md rounded-3xl border border-border bg-surface p-6 shadow-card">
        <h1 className="mb-2 text-xl font-bold">Потрібно налаштувати Firebase</h1>
        <p className="mb-4 text-muted">
          Скопіюйте <code>.env.example</code> у <code>.env.local</code> і заповніть значення нового проєкту Firebase, або
          запустіть локально з емуляторами: <code>npm start</code>.
        </p>
        <p className="text-sm text-muted">Докладно — у README.md.</p>
      </div>
    </main>
  );
}

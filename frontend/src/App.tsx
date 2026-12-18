import { useEffect, useState } from 'react';
import { checkHealth } from './api';

type ServerStatus = 'loading' | 'available' | 'error';

const STATUS_VIEW: Record<ServerStatus, { text: string; className: string }> = {
  loading: { text: 'Перевіряємо з’єднання…', className: 'bg-slate-100 text-slate-700' },
  available: { text: 'Сервер доступний', className: 'bg-green-100 text-green-800' },
  error: { text: 'Сервер недоступний', className: 'bg-red-100 text-red-800' },
};

export default function App() {
  const [status, setStatus] = useState<ServerStatus>('loading');

  useEffect(() => {
    const controller = new AbortController();
    checkHealth(controller.signal)
      .then(() => setStatus('available'))
      .catch(() => {
        if (!controller.signal.aborted) setStatus('error');
      });
    return () => controller.abort();
  }, []);

  const view = STATUS_VIEW[status];

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 p-6 text-center text-slate-900">
      <h1 className="text-4xl font-bold">Skill-Gap</h1>
      <p className="max-w-md text-slate-600">
        Аналіз вимог вакансій та персональна Roadmap
      </p>
      <p role="status" className={`rounded-full px-4 py-2 text-sm font-medium ${view.className}`}>
        {view.text}
      </p>
    </main>
  );
}

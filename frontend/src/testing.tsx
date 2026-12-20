import { cleanup, configure, render } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, beforeEach, vi } from 'vitest';
import { AuthProvider } from './auth/AuthContext';
import { routes } from './routes';

// Перший рендер файлу на завантаженому комп'ютері триває довше за типову секунду.
configure({ asyncUtilTimeout: 4000 });

export type Reply = { status: number; body?: unknown } | 'offline';

export const errorReply = (
  status: number,
  code: string,
  message: string,
  issues?: unknown,
): Reply => ({ status, body: { error: { code, message, issues } } });

export const GUEST = errorReply(401, 'UNAUTHENTICATED', 'Потрібно увійти');

/**
 * Підміна backend: відповіді за адресою запиту, типово — гість без даних аналітики.
 * Ключ із методом, як-от «PUT /api/career/goal», має пріоритет.
 */
export function setupApi() {
  const fetchMock = vi.fn<typeof fetch>();
  const replies: Record<string, Reply> = {};

  beforeEach(() => {
    for (const path of Object.keys(replies)) delete replies[path];
    replies['/api/auth/me'] = GUEST;
    replies['/api/auth/refresh'] = GUEST;
    fetchMock.mockReset().mockImplementation((input, init) => {
      const path = String(input);
      const reply = replies[`${init?.method ?? 'GET'} ${path}`] ?? replies[path] ?? { status: 404, body: {} };
      if (reply === 'offline') return Promise.reject(new TypeError('Failed to fetch'));
      return Promise.resolve(
        new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
          status: reply.status,
        }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('scrollTo', vi.fn());
    // У jsdom цього методу немає.
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  return { fetchMock, replies };
}

export function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return router;
}

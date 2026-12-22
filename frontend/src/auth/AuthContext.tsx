import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { fetchCurrentUser, onSessionEnd, type User } from '../api';

export type Session =
  | { status: 'loading' }
  /** Сервер недоступний: невідомо, гість це чи користувач. */
  | { status: 'error' }
  | { status: 'guest' }
  | { status: 'user'; user: User };

interface AuthContextValue {
  session: Session;
  setUser: (user: User | null) => void;
  retry: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toSession(user: User | null): Session {
  return user ? { status: 'user', user } : { status: 'guest' };
}

/** Той самий користувач не змінює стану, щоб сторінка не оновлювалася без потреби. */
function withUser(current: Session, user: User | null): Session {
  if (current.status === 'guest' && !user) return current;
  if (
    current.status === 'user' &&
    current.user.id === user?.id &&
    current.user.role === user.role &&
    current.user.name === user.name &&
    current.user.avatarUrl === user.avatarUrl
  ) {
    return current;
  }
  return toSession(user);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchCurrentUser(controller.signal)
      .then((user) => {
        if (!controller.signal.aborted) setSession(toSession(user));
      })
      .catch(() => {
        if (!controller.signal.aborted) setSession({ status: 'error' });
      });
    return () => controller.abort();
  }, [attempt]);

  // Сесія могла завершитися деінде: в іншій вкладці або за терміном дії.
  useEffect(() => onSessionEnd(() => setSession({ status: 'guest' })), []);

  // В іншій вкладці могли увійти під іншим акаунтом: cookie спільна, а показаний користувач — ні.
  const recheck = useRef<AbortController>(null);
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      recheck.current?.abort();
      const controller = new AbortController();
      recheck.current = controller;
      fetchCurrentUser(controller.signal)
        .then((user) => {
          if (!controller.signal.aborted) setSession((current) => withUser(current, user));
        })
        // Без зв'язку лишаємо все як є: помилку покаже найближча дія користувача.
        .catch(() => {});
    };
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      recheck.current?.abort();
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  return (
    <AuthContext
      value={{
        session,
        setUser: (user) => {
          // Перевірка, розпочата до входу чи виходу, вже неактуальна.
          recheck.current?.abort();
          setSession(toSession(user));
        },
        retry: () => {
          setSession({ status: 'loading' });
          setAttempt(attempt + 1);
        },
      }}
    >
      {children}
    </AuthContext>
  );
}

export function useAuth(): AuthContextValue {
  const value = use(AuthContext);
  if (!value) throw new Error('useAuth потребує AuthProvider');
  return value;
}

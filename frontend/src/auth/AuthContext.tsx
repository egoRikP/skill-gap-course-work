import { createContext, use, useEffect, useState, type ReactNode } from 'react';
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

  return (
    <AuthContext
      value={{
        session,
        setUser: (user) => setSession(toSession(user)),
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

import { useState } from 'react';
import { useNavigate } from 'react-router';
import { logout } from '../api';
import { useAuth } from './AuthContext';

export function useLogout() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [isPending, setIsPending] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  async function handleLogout() {
    setIsPending(true);
    setHasFailed(false);
    try {
      await logout();
      // Спершу залишаємо персональну сторінку, інакше вона перенаправить на вхід.
      await navigate('/', { flushSync: true });
      setUser(null);
    } catch {
      setHasFailed(true);
    } finally {
      setIsPending(false);
    }
  }

  return { logout: handleLogout, isPending, hasFailed };
}

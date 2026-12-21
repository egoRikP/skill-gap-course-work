import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useLogout } from '../auth/useLogout';
import { Button, ButtonLink } from './Button';
import { Icon } from './Icon';
import { ErrorNotice } from './Notice';

export const WRAP = 'mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-7';
/** Сторінки в одну колонку: особисті та адміністратора. */
export const NARROW_WRAP = 'mx-auto w-full max-w-[824px] px-4 sm:px-6 lg:px-7';

function Brand() {
  return (
    <Link
      to="/"
      aria-label="Skill-Gap — головна"
      className="inline-flex min-h-11 items-center gap-2.5 text-[17px] font-bold tracking-tight whitespace-nowrap"
    >
      <img src="/favicon.svg" alt="" className="size-6" />
      Skill-Gap
    </Link>
  );
}

function NavItems({ className }: { className: string }) {
  const { session } = useAuth();
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `${className} ${isActive ? 'text-primary' : 'text-muted'}`;
  return (
    <>
      <NavLink to="/analytics" className={linkClass}>
        Аналітика ринку
      </NavLink>
      <Link to="/#how-it-works" className={`${className} text-muted`}>
        Як це працює
      </Link>
      {session.status === 'user' && (
        <>
          <NavLink to="/goal" className={linkClass}>
            Моя ціль
          </NavLink>
          <NavLink to="/profile" className={linkClass}>
            Профіль
          </NavLink>
          {session.user.role === 'ADMIN' && (
            <NavLink to="/admin" className={linkClass}>
              Адмін
            </NavLink>
          )}
        </>
      )}
    </>
  );
}

function AccountActions({ onLogout, isPending }: { onLogout: () => void; isPending: boolean }) {
  const { session } = useAuth();
  if (session.status === 'loading') return null;
  if (session.status === 'user') {
    return (
      <Button variant="secondary" disabled={isPending} onClick={onLogout}>
        Вийти
      </Button>
    );
  }
  return (
    <>
      <ButtonLink to="/login" variant="quiet">
        Увійти
      </ButtonLink>
      <ButtonLink to="/register">Зареєструватися</ButtonLink>
    </>
  );
}

function Header() {
  const { logout, isPending, hasFailed } = useLogout();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  // Кожен перехід, зокрема «Назад», закриває меню.
  const [shownAt, setShownAt] = useState(location.key);
  if (shownAt !== location.key) {
    setShownAt(location.key);
    setIsOpen(false);
  }
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      menuButton.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const account = <AccountActions onLogout={() => void logout()} isPending={isPending} />;

  return (
    <header className="print:hidden sticky top-0 z-10 border-b border-line bg-surface">
      <div className={`${WRAP} flex min-h-16 items-center justify-between gap-6`}>
        <Brand />
        <nav aria-label="Основна навігація" className="hidden items-center gap-4 whitespace-nowrap md:flex lg:gap-7">
          <NavItems className="py-2.5 text-sm font-medium hover:text-primary aria-[current=page]:font-semibold" />
        </nav>
        <div className="hidden min-h-11 items-center gap-2.5 md:flex">{account}</div>
        <button
          ref={menuButton}
          type="button"
          aria-label={isOpen ? 'Закрити меню' : 'Відкрити меню'}
          aria-expanded={isOpen}
          aria-controls="mobile-menu"
          onClick={() => setIsOpen(!isOpen)}
          className="grid size-11 place-items-center rounded-control border border-line md:hidden"
        >
          <Icon name={isOpen ? 'close' : 'menu'} />
        </button>
      </div>
      <div id="mobile-menu" hidden={!isOpen} className="border-t border-line md:hidden">
        <div className={`${WRAP} py-3`}>
          <nav aria-label="Мобільна навігація" className="mb-3 grid">
            <NavItems className="rounded-control px-2 py-3 font-medium hover:bg-tint aria-[current=page]:bg-tint" />
          </nav>
          <div className="flex gap-2.5 *:flex-1">{account}</div>
        </div>
      </div>
      {hasFailed && (
        <div className={`${WRAP} pb-3`}>
          <ErrorNotice>Не вдалося вийти. Спробуйте ще раз.</ErrorNotice>
        </div>
      )}
    </header>
  );
}

export function Layout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="print:hidden sr-only z-20 rounded-control bg-surface px-4 py-3 font-semibold text-primary focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Перейти до вмісту
      </a>
      <Header />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>
      <footer className="print:hidden border-t border-line bg-surface">
        <div
          className={`${WRAP} flex min-h-18 flex-wrap items-center justify-between gap-3 py-4 text-sm text-muted`}
        >
          <span>Skill-Gap — аналіз вимог вакансій і персональна Roadmap</span>
          <span>© 2026</span>
        </div>
      </footer>
      <ScrollRestoration />
    </div>
  );
}

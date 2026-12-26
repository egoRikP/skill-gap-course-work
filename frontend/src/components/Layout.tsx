import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useLogout } from '../auth/useLogout';
import { AccountMenu } from './AccountMenu';
import { ButtonLink } from './Button';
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
        Аналітика вакансій
      </NavLink>
      {session.status === 'user' && (
        <NavLink to="/goal" className={linkClass}>
          Мій розвиток
        </NavLink>
      )}
    </>
  );
}

function GuestActions() {
  const { pathname, state } = useLocation();
  // Між входом і реєстрацією зберігаємо сторінку, на яку гість має повернутися.
  const from: unknown = pathname === '/login' || pathname === '/register' ? state : null;
  return (
    <>
      <ButtonLink to="/login" state={from} variant="quiet">
        Увійти
      </ButtonLink>
      <ButtonLink to="/register" state={from}>
        Зареєструватися
      </ButtonLink>
    </>
  );
}

function Header() {
  const { session } = useAuth();
  const { logout, isPending, hasFailed } = useLogout();
  const location = useLocation();
  const [openMenu, setOpenMenu] = useState<'nav' | 'account' | null>(null);
  const isNavOpen = openMenu === 'nav';
  // Кожен перехід, зокрема «Назад», закриває меню.
  const [shownAt, setShownAt] = useState(location.key);
  if (shownAt !== location.key) {
    setShownAt(location.key);
    setOpenMenu(null);
  }
  const navButton = useRef<HTMLButtonElement>(null);
  const accountButton = useRef<HTMLButtonElement>(null);
  const setAccountOpen = useCallback((isOpen: boolean) => {
    // Закриття меню акаунта не чіпає меню навігації, яке могли відкрити тим самим натисканням.
    setOpenMenu((current) => (isOpen ? 'account' : current === 'account' ? null : current));
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpenMenu(null);
      (openMenu === 'nav' ? navButton : accountButton).current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [openMenu]);

  function handleLogout() {
    setOpenMenu(null);
    accountButton.current?.focus();
    void logout();
  }

  // Поки невідомо, хто це, кнопок гостя не показуємо.
  const isGuest = session.status === 'guest';

  return (
    <header className="print:hidden sticky top-0 z-10 border-b border-line bg-surface">
      <div className={`${WRAP} flex min-h-16 items-center justify-between gap-6`}>
        <Brand />
        <nav aria-label="Основна навігація" className="hidden items-center gap-4 whitespace-nowrap md:flex lg:gap-7">
          <NavItems className="py-2.5 text-sm font-medium hover:text-primary aria-[current=page]:font-semibold" />
        </nav>
        <div className="flex min-h-11 items-center gap-2.5">
          {isGuest && (
            <div className="hidden items-center gap-2.5 md:flex">
              <GuestActions />
            </div>
          )}
          {session.status === 'user' && (
            <AccountMenu
              user={session.user}
              isOpen={openMenu === 'account'}
              setIsOpen={setAccountOpen}
              buttonRef={accountButton}
              onLogout={handleLogout}
              isLoggingOut={isPending}
            />
          )}
          <button
            ref={navButton}
            type="button"
            aria-label={isNavOpen ? 'Закрити меню' : 'Відкрити меню'}
            aria-expanded={isNavOpen}
            aria-controls="mobile-menu"
            onClick={() => setOpenMenu(isNavOpen ? null : 'nav')}
            className="grid size-11 place-items-center rounded-control border border-line md:hidden"
          >
            <Icon name={isNavOpen ? 'close' : 'menu'} />
          </button>
        </div>
      </div>
      <div id="mobile-menu" hidden={!isNavOpen} className="border-t border-line md:hidden">
        <div className={`${WRAP} py-3`}>
          <nav aria-label="Мобільна навігація" className="grid">
            <NavItems className="rounded-control px-2 py-3 font-medium hover:bg-tint aria-[current=page]:bg-tint" />
          </nav>
          {isGuest && (
            <div className="mt-3 flex gap-2.5 *:flex-1">
              <GuestActions />
            </div>
          )}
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
          <span>Skill-Gap — аналіз вимог вакансій і персональний план розвитку</span>
          <span>© 2026</span>
        </div>
      </footer>
      <ScrollRestoration />
    </div>
  );
}

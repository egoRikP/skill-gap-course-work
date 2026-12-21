import { useEffect, useRef, type RefObject } from 'react';
import { NavLink } from 'react-router';
import type { User } from '../api';
import { Avatar } from './Avatar';
import { Icon, type IconName } from './Icon';

interface AccountMenuProps {
  user: User;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onLogout: () => void;
  isLoggingOut: boolean;
}

const ITEM =
  'flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-sm font-medium hover:bg-tint';

/** Кнопка акаунта в шапці та її випадаюче меню. Escape і переходи обробляє шапка. */
export function AccountMenu({
  user,
  isOpen,
  setIsOpen,
  buttonRef,
  onLogout,
  isLoggingOut,
}: AccountMenuProps) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isOpen, setIsOpen]);

  return (
    <div
      ref={container}
      // На телефоні меню вирівнюється за шапкою, інакше воно вийшло б за край екрана.
      className="md:relative"
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next && !event.currentTarget.contains(next)) setIsOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Меню акаунта: ${user.email}`}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors md:rounded-control md:py-1 md:pr-2.5 md:pl-1.5 md:hover:bg-tint"
      >
        <Avatar user={user} className="size-9 text-base md:size-8 md:text-sm" />
        <span className="hidden max-w-40 truncate md:block lg:max-w-56">{user.email}</span>
        <Icon
          name="down"
          className={`hidden size-4 text-muted transition-transform md:block ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {isOpen && (
        <div className="absolute top-full right-4 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-panel border border-line bg-surface p-2 sm:right-6 md:right-0 md:mt-3">
          <div className="flex items-center gap-3 px-3 pt-2 pb-3">
            <Avatar user={user} className="size-11 text-lg" />
            <div className="min-w-0 wrap-anywhere">
              {user.name && <p className="font-semibold">{user.name}</p>}
              <p className={user.name ? 'text-sm text-muted' : 'font-semibold'}>{user.email}</p>
            </div>
          </div>
          <nav aria-label="Меню акаунта" className="border-t border-line py-2">
            <MenuLink to="/profile" icon="user" label="Профіль" />
            <MenuLink to="/goal" icon="target" label="Професійна ціль" />
            {user.role === 'ADMIN' && (
              <MenuLink to="/admin" icon="settings" label="Панель адміністратора" />
            )}
          </nav>
          <div className="border-t border-line pt-2">
            <button
              type="button"
              disabled={isLoggingOut}
              onClick={onLogout}
              className={`${ITEM} text-danger disabled:opacity-60`}
            >
              <Icon name="logout" />
              Вийти
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MenuLink({ to, icon, label }: { to: string; icon: IconName; label: string }) {
  return (
    <NavLink to={to} className={`${ITEM} aria-[current=page]:text-primary`}>
      <Icon name={icon} className="size-5 text-muted" />
      {label}
    </NavLink>
  );
}

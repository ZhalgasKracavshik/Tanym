'use client';

/**
 * Верхнее меню приложения. Одна строка вместо боковой колонки: страницам
 * достаётся вся ширина, а разделы всегда на одном месте.
 *
 *  - слева знак, по центру разделы роли (nav.ts), текущий под плашкой,
 *    которая переезжает за нажатием;
 *  - справа поиск (Ctrl K), ближайший срок, «Опубликовать», тема и профиль;
 *  - вторая группа разделов (возможности или «Сайт» у модератора) в «Ещё»;
 *  - на телефоне сверху знак, поиск и аватар, разделы внизу (MobileTabBar).
 */

import { useEffect, useMemo, useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import Link, { usePathname } from '@/lib/navigation';
import { usePublishedEvents, useSavedEvents } from '@/lib/supabase/events';
import { daysLeftUntil, pickNearestDeadline } from '@/lib/events';
import { pluralRu } from '@/lib/plural';
import { useStore } from './StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { canPropose, isStaff, ROLE_LABELS } from '@/lib/roles';
import type { Dict, Language } from '@/lib/i18n';
import { Icon } from './Icon';
import { NavIcon } from './Loaders';
import { NavPill } from './NavPill';
import { Logo } from './Logo';
import { MobileTabBar } from './MobileTabBar';
import { MoreSheet } from './MoreSheet';
import { ThemeToggle } from './ThemeToggle';
import { ProfileMenu } from './ProfileMenu';
import { openSearch } from './CommandPalette';
import { useIncomingRequests } from '@/lib/supabase/friends';
import { usePendingPath } from '@/lib/navPending';
import { NAV_TEXT, isActive, sidebarGroups, useModerationQueue, type NavLink } from './nav';

const TEXT: Dict<{
  nav: string;
  search: string;
  grade: (n: number) => string;
  nearest: string;
  days: (n: number) => string;
  today: string;
}> = {
  ru: {
    nav: 'Основная навигация',
    search: 'Поиск',
    grade: (n) => `${n} класс`,
    nearest: 'Ближайший срок',
    days: (n) => `${n} ${pluralRu(n, 'день', 'дня', 'дней')}`,
    today: 'сегодня',
  },
  kk: {
    nav: 'Негізгі навигация',
    search: 'Іздеу',
    grade: (n) => `${n}-сынып`,
    nearest: 'Жақын мерзім',
    days: (n) => `${n} күн`,
    today: 'бүгін',
  },
  en: {
    nav: 'Main navigation',
    search: 'Search',
    grade: (n) => `Grade ${n}`,
    nearest: 'Next deadline',
    days: (n) => `${n} ${n === 1 ? 'day' : 'days'}`,
    today: 'today',
  },
};

const iconButton =
  't-lift grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-2 outline-none hover:bg-surface-2 hover:text-ink focus-visible:ring-2 focus-visible:ring-brand';

/** Число в золотом кружке: очередь модерации или заявки в друзья. */
export function CountBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 text-[12px] font-bold leading-none text-[#3a2500] ${className}`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

/** Кнопка поиска для любой шапки: на широком экране с подписью и сочетанием. */
export function SearchButton({ wide = false }: { wide?: boolean }) {
  const { state } = useStore();
  const label = TEXT[state.language].search;
  const [mac, setMac] = useState(false);
  useEffect(() => {
    // Платформа известна только в браузере; на сервере показываем Ctrl.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
  }, []);
  return (
    <button
      type="button"
      onClick={openSearch}
      aria-label={label}
      title={`${label} (${mac ? '⌘K' : 'Ctrl K'})`}
      className={`${iconButton} ${wide ? 'xl:flex xl:w-auto xl:items-center xl:gap-2 xl:bg-surface-2 xl:px-3.5' : ''}`}
    >
      <Icon name="search" size={19} />
      {wide && (
        <span className="hidden items-center gap-4 text-sm font-medium text-ink-3 xl:flex">
          {label}
          <kbd className="font-sans text-xs text-ink-3">{mac ? '⌘K' : 'Ctrl K'}</kbd>
        </span>
      )}
    </button>
  );
}

function TopLink({ link, active, pending, count }: { link: NavLink; active: boolean; pending: boolean; count: number }) {
  return (
    <Link
      href={link.href}
      aria-current={active ? 'page' : undefined}
      aria-busy={pending || undefined}
      aria-label={link.label}
      title={link.label}
      data-press
      className={`relative isolate flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[14.5px] font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brand lg:px-4 ${
        active ? 'text-on-marker' : 'text-ink-2 hover:text-ink'
      }`}
    >
      {active && <NavPill id="topbar-pill" className="rounded-full" />}
      <span className="lg:hidden xl:inline-flex">
        <NavIcon name={link.icon} size={18} pending={pending} />
      </span>
      <span className="hidden lg:inline">{link.label}</span>
      {(link.queue || link.requests) && <CountBadge count={count} />}
    </Link>
  );
}

function MoreMenu({ label, items, pathname }: { label: string; items: NavLink[]; pathname: string }) {
  const active = items.some((item) => isActive(item, pathname));
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        className={`group relative isolate flex h-10 items-center gap-1 rounded-full px-3 text-[14.5px] font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brand ${
          active ? 'text-on-marker' : 'text-ink-2 hover:text-ink'
        }`}
      >
        {active && <NavPill id="topbar-pill" className="rounded-full" />}
        {label}
        <Icon name="chevron-down" size={15} className="transition-transform duration-200 group-data-[state=open]:rotate-180" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="center"
          sideOffset={10}
          className="z-[70] min-w-52 rounded-[22px] bg-raised p-1.5 shadow-[var(--shadow-2)] data-[state=open]:animate-[menu-in_180ms_var(--ease-out-expo)]"
        >
          {items.map((item) => (
            <DropdownMenu.Item key={item.href} asChild>
              <Link
                href={item.href}
                className="flex h-11 items-center gap-3 rounded-2xl px-3 text-sm font-semibold text-ink outline-none data-[highlighted]:bg-surface-2"
              >
                <Icon name={item.icon} size={18} className="text-brand-ink" />
                {item.label}
              </Link>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Ближайший срок виден с любой страницы: сначала из сохранённых, иначе из афиши. */
function NextDeadline({ lang }: { lang: Language }) {
  const t = TEXT[lang];
  const events = usePublishedEvents();
  const { ids } = useSavedEvents();
  const nearest = useMemo(() => (events ? pickNearestDeadline(events, ids) : null), [events, ids]);
  if (!nearest) return null;
  const left = daysLeftUntil(nearest.event.registrationDeadline);
  const text = left <= 0 ? t.today : t.days(left);
  return (
    <Link
      href={`/events/${nearest.event.id}`}
      title={`${t.nearest}: ${nearest.event.title}`}
      aria-label={`${t.nearest}: ${nearest.event.title}, ${text}`}
      className={`t-lift hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-bold outline-none focus-visible:ring-2 focus-visible:ring-brand xl:flex ${
        left <= 3 ? 'bg-hot-soft text-hot' : 'bg-gold-soft text-gold-ink'
      }`}
    >
      <Icon name="clock" size={16} />
      {text}
    </Link>
  );
}

export function SiteTopbar() {
  const pathname = usePathname();
  const { state } = useStore();
  const { profile } = useSchoolAuth();
  const lang = state.language;
  const t = TEXT[lang];
  const nt = NAV_TEXT[lang];
  const [sheetOpen, setSheetOpen] = useState(false);
  const queue = useModerationQueue(profile?.role);
  const pendingPath = usePendingPath();
  const requests = useIncomingRequests();

  /*
    Шторку закрываем при переходе: следующая страница не должна открываться
    с ней поверх себя. Правка во время рендера, а не в эффекте — так
    промежуточный кадр с открытой шторкой не попадает на экран.
  */
  const [renderedPath, setRenderedPath] = useState(pathname);
  if (renderedPath !== pathname) {
    setRenderedPath(pathname);
    setSheetOpen(false);
  }

  const role = profile?.role;
  const [main, extra] = sidebarGroups(role, lang);
  const home = role === 'parent' ? '/family' : isStaff(role) ? '/admin' : '/dashboard';
  const target = pendingPath ?? pathname;
  const subLabel = role
    ? role === 'student' && profile?.grade
      ? t.grade(profile.grade)
      : ROLE_LABELS[role]?.[lang]
    : null;

  return (
    <>
      <header className="aj-topbar sticky top-0 z-50 bg-glass backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-14 max-w-[1360px] items-center gap-2 px-4 md:h-[68px] md:px-6">
          <Link href={home} className="mr-auto flex shrink-0 items-center rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand md:mr-3">
            <Logo size={28} className="text-ink" />
          </Link>

          <nav aria-label={t.nav} className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 md:flex">
            {main?.items.map((link) => (
              <TopLink
                key={link.href}
                link={link}
                active={isActive(link, target)}
                pending={pendingPath !== null && isActive(link, pendingPath) && !isActive(link, pathname)}
                count={link.requests ? requests : queue}
              />
            ))}
            {extra && extra.items.length > 0 && <MoreMenu label={extra.label ?? nt.more} items={extra.items} pathname={target} />}
          </nav>

          <div className="flex shrink-0 items-center gap-1 md:gap-1.5">
            {isStaff(role) && (
              <span title={nt.staffBadge(role === 'admin')} className="hidden h-10 w-10 place-items-center rounded-full bg-gold-soft text-gold-ink md:grid">
                <Icon name="shieldCheck" size={18} aria-label={nt.staffBadge(role === 'admin')} />
              </span>
            )}
            {(role === 'student' || role === 'teacher') && <NextDeadline lang={lang} />}
            <SearchButton wide />
            {canPropose(role) && (
              <Link href="/publish" aria-label={nt.publish} title={nt.publish} className={`${iconButton} hidden md:grid`}>
                <Icon name="plus" size={20} />
              </Link>
            )}
            <ThemeToggle size={40} className="!bg-transparent hover:!bg-surface-2" />
            <ProfileMenu size={36} />
          </div>
        </div>
      </header>

      <MobileTabBar queue={queue} requests={requests} moreOpen={sheetOpen} onMore={() => setSheetOpen((value) => !value)} />
      <MoreSheet open={sheetOpen} onClose={() => setSheetOpen(false)} subLabel={subLabel} />
    </>
  );
}

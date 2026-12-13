'use client';

/**
 * Оболочка приложения: боковое меню на ПК, верхняя полоса и нижняя панель на телефоне.
 *
 * Состав пунктов по ролям — в nav.ts, общий для всех трёх мест. Здесь только
 * то, как они нарисованы:
 *
 *  - колонка 248px: логотип и кнопка «свернуть», у модератора и админа —
 *    золотая плашка «вход с 2FA» (напоминание, что это служебный режим),
 *    пункты с подсветкой текущего, группа «Ещё» или «Сайт», акцентная
 *    кнопка «Опубликовать», внизу — ты сам и переключатель языка;
 *  - свёрнутая колонка сжимается до значков, а не прячется: без неё
 *    пропадает понимание, где ты находишься;
 *  - на телефоне сверху только логотип, поиск и аватар, навигация — внизу,
 *    под пальцем (MobileTabBar), редкое — в шторке «Ещё» (MoreSheet).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Link, { usePathname, useRouter } from '@/lib/navigation';
import { usePublishedEvents, useSavedEvents } from '@/lib/supabase/events';
import { daysLeftUntil, formatEventDate, pickNearestDeadline } from '@/lib/events';
import { useStore } from './StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { canPropose, isStaff, ROLE_LABELS } from '@/lib/roles';
import type { Dict } from '@/lib/i18n';
import { Icon } from './Icon';
import { NavIcon } from './Loaders';
import { NavPill } from './NavPill';
import { Logo } from './Logo';
import { Avatar } from './Avatar';
import { MobileTabBar } from './MobileTabBar';
import { MoreSheet } from './MoreSheet';
import { LanguageSwitch, ThemeSwitch } from './Switches';
import { ThemeToggle } from './ThemeToggle';
import { useSidebarCollapsed } from '@/lib/localSetting';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { useIncomingRequests } from '@/lib/supabase/friends';
import { usePendingPath } from '@/lib/navPending';
import { NAV_TEXT, SETTINGS_HREF, isActive, sidebarGroups, useModerationQueue, type NavLink } from './nav';

const TEXT: Dict<{
  nav: string;
  settings: string;
  collapse: string;
  expand: string;
  search: string;
  profile: string;
  menu: string;
  language: string;
  theme: string;
  signOut: string;
  grade: (n: number) => string;
  nearest: string;
  nearestSaved: string;
  days: (n: number) => string;
  today: string;
}> = {
  ru: {
    nav: 'Основная навигация',
    settings: 'Настройки',
    collapse: 'Свернуть меню',
    expand: 'Развернуть меню',
    search: 'Поиск по афише',
    profile: 'Мой профиль',
    menu: 'Меню профиля',
    language: 'Язык',
    theme: 'Тема',
    signOut: 'Выйти',
    grade: (n) => `${n} класс`,
    nearest: 'Ближайший срок',
    nearestSaved: 'Из сохранённых',
    days: (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'день' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'дня' : 'дней'}`,
    today: 'Сегодня последний день',
  },
  kk: {
    nav: 'Негізгі навигация',
    settings: 'Баптаулар',
    collapse: 'Мәзірді жию',
    expand: 'Мәзірді жаю',
    search: 'Афишадан іздеу',
    profile: 'Менің профилім',
    menu: 'Профиль мәзірі',
    language: 'Тіл',
    theme: 'Тақырып',
    signOut: 'Шығу',
    grade: (n) => `${n}-сынып`,
    nearest: 'Жақын мерзім',
    nearestSaved: 'Сақталғандардан',
    days: (n) => `${n} күн`,
    today: 'Бүгін соңғы күн',
  },
  en: {
    nav: 'Main navigation',
    settings: 'Settings',
    collapse: 'Collapse menu',
    expand: 'Expand menu',
    search: 'Search events',
    profile: 'My profile',
    menu: 'Profile menu',
    language: 'Language',
    theme: 'Theme',
    signOut: 'Sign out',
    grade: (n) => `Grade ${n}`,
    nearest: 'Next deadline',
    nearestSaved: 'From your saved',
    days: (n) => `${n} ${n === 1 ? 'day' : 'days'}`,
    today: 'Last day today',
  },
};

/** Число в золотом кружке — очередь модерации. «99+», чтобы не раздувать пункт. */
export function QueueBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold leading-none text-[#2a1e04] ${className}`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

function SidebarLink({
  link,
  active,
  pending,
  collapsed,
  queue,
}: {
  link: NavLink;
  active: boolean;
  /** Переход сюда начат, но ещё не завершён — на значке кольцо. */
  pending: boolean;
  collapsed: boolean;
  queue: number;
}) {
  return (
    <Link
      href={link.href}
      aria-current={active ? 'page' : undefined}
      aria-busy={pending || undefined}
      data-press
      title={collapsed ? link.label : undefined}
      aria-label={collapsed ? link.label : undefined}
      className={`relative isolate flex h-10 items-center rounded-[var(--radius-control)] text-sm outline-none transition-[background-color,color,scale] duration-150 focus-visible:ring-2 focus-visible:ring-brand-500 ${
        collapsed ? 'justify-center' : 'gap-3 px-3'
      } ${active ? 'font-semibold text-on-marker' : 'font-medium text-ink-2 hover:bg-surface-2 hover:text-ink-900'}`}
    >
      {active && <NavPill id="sidebar-pill" className="rounded-[var(--radius-control)]" />}
      <NavIcon name={link.icon} size={18} pending={pending} className={active ? '' : 'text-ink-3'} />
      {!collapsed && <span className="min-w-0 flex-1 truncate">{link.label}</span>}
      {(link.queue || link.requests) &&
        (collapsed ? (
          queue > 0 && <span aria-hidden className="absolute right-2 top-2 h-2 w-2 rounded-full bg-gold" />
        ) : (
          <QueueBadge count={queue} />
        ))}
    </Link>
  );
}

export function SiteSidebar() {
  const pathname = usePathname();
  const { state } = useStore();
  const { profile } = useSchoolAuth();
  const lang = state.language;
  const t = TEXT[lang];
  const nt = NAV_TEXT[lang];
  const [sheetOpen, setSheetOpen] = useState(false);
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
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
  const groups = sidebarGroups(role, lang);
  const displayName = profile?.name ?? state.profile?.name ?? null;
  const photoUrl = state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile?.avatar_photo_path);
  const subLabel = role
    ? role === 'student' && profile?.grade
      ? t.grade(profile.grade)
      : ROLE_LABELS[role]?.[lang]
    : null;

  const avatar = (size: number) => (
    <Avatar name={displayName ?? ''} colorId={profile?.avatar_color} photoUrl={photoUrl} size={size} />
  );

  return (
    <>
      {/* Телефон: логотип, поиск по афише и аватар — вход в профиль. */}
      <div className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-line bg-bg px-4 md:hidden">
        <Link
          href={role === 'parent' ? '/family' : isStaff(role) ? '/admin' : '/dashboard'}
          className="flex min-w-0 flex-1 items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Logo size={24} className="min-w-0 text-ink-900" />
        </Link>
        <ThemeToggle size={36} />
        <Link
          href="/events?focus=search"
          aria-label={t.search}
          className="flex h-10 w-10 items-center justify-center rounded-full text-ink-2 outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Icon name="search" size={20} />
        </Link>
        {displayName && (
          <Link
            href="/profile"
            aria-label={t.profile}
            className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            {avatar(32)}
          </Link>
        )}
      </div>

      <MobileTabBar queue={queue} requests={requests} moreOpen={sheetOpen} onMore={() => setSheetOpen((value) => !value)} />
      <MoreSheet open={sheetOpen} onClose={() => setSheetOpen(false)} subLabel={subLabel} />

      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col gap-5 overflow-y-auto overflow-x-hidden border-r border-line bg-surface py-5 transition-[width] duration-200 md:flex ${
          collapsed ? 'w-[72px] px-3' : 'w-[248px] px-4'
        }`}
      >
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between gap-2 pl-1'}`}>
          {!collapsed && (
            <Link
              href={role === 'parent' ? '/family' : isStaff(role) ? '/admin' : '/dashboard'}
              className="min-w-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
              <Logo size={26} className="text-ink-900" />
            </Link>
          )}
          <div className="flex shrink-0 items-center gap-1">
            {!collapsed && <ThemeToggle size={32} />}
            <button
              type="button"
              onClick={toggleCollapsed}
              title={collapsed ? t.expand : t.collapse}
              aria-label={collapsed ? t.expand : t.collapse}
              aria-expanded={!collapsed}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-3 outline-none transition-colors duration-150 hover:bg-surface-2 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <Icon name={collapsed ? 'chevron-right' : 'chevron-left'} size={16} />
            </button>
          </div>
        </div>

        <SearchButton collapsed={collapsed} label={t.search} />
        {collapsed && <ThemeToggle size={40} className="mx-auto" />}

        {isStaff(role) &&
          (collapsed ? (
            <span
              title={nt.staffBadge(role === 'admin')}
              className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-gold-soft text-gold-ink"
            >
              <Icon name="shieldCheck" size={16} />
            </span>
          ) : (
            <p className="flex items-start gap-2 rounded-[var(--radius-control)] bg-gold-soft px-3 py-2 text-xs font-semibold leading-snug text-gold-ink">
              <Icon name="shieldCheck" size={15} className="mt-px shrink-0" />
              {nt.staffBadge(role === 'admin')}
            </p>
          ))}

        <nav aria-label={t.nav} className="flex flex-col gap-1">
          {groups.map((group, index) => (
            <div key={group.label ?? index} className="flex flex-col gap-0.5">
              {group.label &&
                (collapsed ? (
                  <span aria-hidden className="mx-auto my-2 block h-px w-6 bg-line" />
                ) : (
                  <p className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">
                    {group.label}
                  </p>
                ))}
              {group.items.map((link) => (
                <SidebarLink
                  key={link.href}
                  link={link}
                  // Нажатая вкладка подсвечивается сразу, не дожидаясь загрузки страницы.
                  active={isActive(link, pendingPath ?? pathname)}
                  pending={pendingPath !== null && isActive(link, pendingPath) && !isActive(link, pathname)}
                  collapsed={collapsed}
                  queue={link.requests ? requests : queue}
                />
              ))}
            </div>
          ))}
        </nav>

        {canPropose(role) && (
          <Link
            href="/publish"
            title={collapsed ? nt.publish : undefined}
            aria-label={collapsed ? nt.publish : undefined}
            className={`flex h-10 items-center justify-center gap-2 t-lift rounded-full bg-marker text-sm font-bold text-on-marker outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 ${
              collapsed ? 'w-10 self-center' : ''
            }`}
          >
            <Icon name="plus" size={17} />
            {!collapsed && nt.publish}
          </Link>
        )}

        <div className="flex-1" />

        {!collapsed && role !== 'parent' && <NearestDeadline t={t} lang={lang} />}

        {displayName && (
          <ProfileMenu
            collapsed={collapsed}
            name={displayName}
            subLabel={subLabel}
            avatar={avatar}
            t={t}
          />
        )}
      </aside>
    </>
  );
}

/**
 * Поиск по афише с подсказкой ⌘K / Ctrl+K — как командная строка в Linear
 * и Raycast. Сочетание работает на любой странице: на афише фокусирует
 * поле поиска, с остальных страниц ведёт туда.
 */
function SearchButton({ collapsed, label }: { collapsed: boolean; label: string }) {
  const router = useRouter();
  const [mac, setMac] = useState(false);

  useEffect(() => {
    // Платформа известна только в браузере; на сервере показываем Ctrl.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey) || event.altKey) return;
      event.preventDefault();
      open();
    }
    function open() {
      const field = document.querySelector<HTMLInputElement>('[data-search-input]');
      if (field) field.focus();
      else router.push('/events?focus=search');
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router]);

  return (
    <button
      type="button"
      onClick={() => {
        const field = document.querySelector<HTMLInputElement>('[data-search-input]');
        if (field) field.focus();
        else router.push('/events?focus=search');
      }}
      title={collapsed ? label : undefined}
      aria-label={label}
      className={`flex h-10 items-center gap-2.5 rounded-[var(--radius-control)] bg-surface-2 text-sm text-ink-3 outline-none transition-colors hover:bg-line hover:text-ink focus-visible:ring-2 focus-visible:ring-accent ${
        collapsed ? 'w-10 justify-center self-center' : 'px-3'
      }`}
    >
      <Icon name="search" size={16} />
      {!collapsed && (
        <>
          <span className="flex-1 text-left">{label}</span>
          <kbd className="rounded-md bg-surface px-1.5 py-0.5 font-sans text-[11px] font-semibold text-ink-3">
            {mac ? '⌘K' : 'Ctrl K'}
          </kbd>
        </>
      )}
    </button>
  );
}

/**
 * Ближайший срок в пустом месте над профилем: сначала среди сохранённых,
 * иначе среди всей афиши. Срок — главное, ради чего сюда приходят, и
 * теперь он виден с любой страницы, а не только в профиле.
 */
function NearestDeadline({ t, lang }: { t: (typeof TEXT)['ru']; lang: 'ru' | 'kk' | 'en' }) {
  const events = usePublishedEvents();
  const { ids } = useSavedEvents();
  const nearest = useMemo(() => (events ? pickNearestDeadline(events, ids) : null), [events, ids]);
  if (!nearest) return null;
  const left = daysLeftUntil(nearest.event.registrationDeadline);
  const hot = left <= 3;

  return (
    <Link
      href={`/events/${nearest.event.id}`}
      className="group relative isolate block overflow-hidden rounded-[var(--radius-control)] bg-surface-2 p-3.5 outline-none transition-colors hover:bg-line focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-8 -top-10 -z-10 h-24 w-24 rounded-full opacity-50 blur-2xl"
        style={{ background: hot ? '#ff3d00' : '#ff7a1a' }}
      />
      <span className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-3">
        {t.nearest}
        {nearest.fromSaved && <Icon name="star" size={12} className="text-gold" />}
      </span>
      <span className={`mt-1.5 block text-[22px] font-extrabold leading-none tracking-[-0.03em] ${hot ? 'text-hot' : 'text-ink'}`}>
        {left <= 0 ? t.today : t.days(left)}
      </span>
      <span className="mt-1.5 line-clamp-2 block text-[13px] font-semibold leading-snug text-ink-2 group-hover:text-ink">
        {nearest.event.title}
      </span>
      <span className="mt-1 block text-[11px] text-ink-3">{formatEventDate(nearest.event.registrationDeadline, lang)}</span>
    </Link>
  );
}

/**
 * Низ бокового меню: одна кнопка профиля. Язык, тема, настройки и выход
 * живут во всплывающем меню над ней, а не отдельными рядами под аватаром.
 * Меню позиционируется fixed от кнопки: в свёрнутом сайдбаре оно открывается
 * вправо и не обрезается его overflow.
 */
function ProfileMenu({
  collapsed,
  name,
  subLabel,
  avatar,
  t,
}: {
  collapsed: boolean;
  name: string;
  subLabel: string | null;
  avatar: (size: number) => React.ReactNode;
  t: (typeof TEXT)['ru'];
}) {
  const { signOut } = useSchoolAuth();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; bottom: number; width: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onResize = () => setOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  // Переход по ссылке из меню закрывает его.
  useEffect(() => {
    const id = window.setTimeout(() => setOpen(false), 0);
    return () => window.clearTimeout(id);
  }, [pathname]);

  function toggle() {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      setPos(
        collapsed
          ? { left: rect.right + 10, bottom: window.innerHeight - rect.bottom, width: 248 }
          : { left: rect.left, bottom: window.innerHeight - rect.top + 8, width: Math.max(rect.width, 232) },
      );
    }
    setOpen((value) => !value);
  }

  const item =
    'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium text-ink-900 outline-none hover:bg-surface-2 focus-visible:bg-surface-2';

  return (
    <div className={collapsed ? 'flex justify-center' : 'border-t border-line pt-3'}>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={collapsed ? `${name}. ${t.menu}` : t.menu}
        title={collapsed ? name : undefined}
        className={`flex items-center gap-2.5 rounded-2xl text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ink ${
          collapsed ? 'p-0.5' : 'w-full px-1.5 py-1.5'
        } ${open ? 'bg-surface-2' : 'hover:bg-surface-2'}`}
      >
        {avatar(34)}
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-ink-900">{name}</span>
              {subLabel && <span className="block truncate text-xs text-ink-3">{subLabel}</span>}
            </span>
            <Icon name="chevron-up" size={16} className={`shrink-0 text-ink-3 transition-transform ${open ? '' : 'rotate-180'}`} />
          </>
        )}
      </button>

      <AnimatePresence>
        {open && pos && (
          <motion.div
            ref={menuRef}
            role="menu"
            aria-label={t.menu}
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            style={{ left: pos.left, bottom: pos.bottom, width: pos.width, transformOrigin: collapsed ? 'left bottom' : 'center bottom' }}
            className="fixed z-[80] rounded-2xl bg-surface p-1.5 shadow-[0_12px_40px_-12px_rgba(14,15,12,0.28)]"
          >
            <Link href="/profile" role="menuitem" className={item}>
              <Icon name="user" size={17} className="text-ink-3" />
              {t.profile}
            </Link>
            <Link href={SETTINGS_HREF} role="menuitem" className={item}>
              <Icon name="settings" size={17} className="text-ink-3" />
              {t.settings}
            </Link>
            <div className="my-1.5 h-px bg-line" />
            <div className="space-y-2 px-2.5 py-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-ink-3">{t.language}</span>
                <LanguageSwitch className="w-[132px]" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-ink-3">{t.theme}</span>
                <ThemeSwitch className="w-[132px]" />
              </div>
            </div>
            <div className="my-1.5 h-px bg-line" />
            <button type="button" role="menuitem" onClick={() => void signOut()} className={`${item} text-ink-2 hover:text-hot`}>
              <Icon name="logout" size={17} className="text-ink-3" />
              {t.signOut}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

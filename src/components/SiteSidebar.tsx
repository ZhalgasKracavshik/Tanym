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

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
import { LanguageSwitch } from './Switches';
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
  grade: (n: number) => string;
}> = {
  ru: {
    nav: 'Основная навигация',
    settings: 'Настройки',
    collapse: 'Свернуть меню',
    expand: 'Развернуть меню',
    search: 'Поиск по афише',
    profile: 'Мой профиль',
    grade: (n) => `${n} класс`,
  },
  kk: {
    nav: 'Негізгі навигация',
    settings: 'Баптаулар',
    collapse: 'Мәзірді жию',
    expand: 'Мәзірді жаю',
    search: 'Афишадан іздеу',
    profile: 'Менің профилім',
    grade: (n) => `${n}-сынып`,
  },
  en: {
    nav: 'Main navigation',
    settings: 'Settings',
    collapse: 'Collapse menu',
    expand: 'Expand menu',
    search: 'Search events',
    profile: 'My profile',
    grade: (n) => `Grade ${n}`,
  },
};

/** Число в золотом кружке — очередь модерации. «99+», чтобы не раздувать пункт. */
export function QueueBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold leading-none text-[#3a2a06] ${className}`}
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
      } ${active ? 'font-semibold text-brand-ink' : 'font-medium text-ink-2 hover:bg-surface-2 hover:text-ink-900'}`}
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
      <div className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-line bg-bg/85 px-4 backdrop-blur-xl md:hidden">
        <Link
          href={role === 'parent' ? '/family' : isStaff(role) ? '/admin' : '/dashboard'}
          className="flex min-w-0 flex-1 items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Logo size={24} className="min-w-0 text-ink-900" />
        </Link>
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
            className={`flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand text-sm font-semibold text-on-brand outline-none transition-colors duration-150 hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 ${
              collapsed ? 'w-10 self-center' : ''
            }`}
          >
            <Icon name="plus" size={17} />
            {!collapsed && nt.publish}
          </Link>
        )}

        <div className="flex-1" />

        {displayName &&
          (collapsed ? (
            <Link
              href="/profile"
              title={displayName}
              aria-label={displayName}
              className="mx-auto rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              {avatar(34)}
            </Link>
          ) : (
            <div className="flex flex-col gap-3 border-t border-line pt-3">
              <div className="flex items-center gap-1">
                <Link
                  href="/profile"
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[var(--radius-control)] px-1.5 py-1.5 outline-none transition-colors duration-150 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  {avatar(34)}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink-900">{displayName}</span>
                    {subLabel && <span className="block truncate text-xs text-ink-3">{subLabel}</span>}
                  </span>
                </Link>
                <Link
                  href={SETTINGS_HREF}
                  title={t.settings}
                  aria-label={t.settings}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-3 outline-none transition-colors duration-150 hover:bg-surface-2 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <Icon name="settings" size={17} />
                </Link>
              </div>
              <LanguageSwitch />
            </div>
          ))}
      </aside>
    </>
  );
}

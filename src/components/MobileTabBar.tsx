'use client';

/**
 * Нижняя панель телефона: плавающая пилюля из пяти пунктов.
 *
 * Первый пункт зависит от роли (Мой путь / Дети / Админ), дальше Афиша,
 * Архив, Профиль и «Ещё». Пять — потолок: на шести подписи переносятся.
 *
 * Белая полоса с тонкой линией сверху, значки линиями с подписями.
 * Текущий пункт отмечен лаймовой капсулой вокруг значка, она переезжает
 * между пунктами (общий layoutId), подпись под ним становится чернильной.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useStore } from './StoreProvider';
import { Icon } from './Icon';
import { NavIcon } from './Loaders';
import { NavPill } from './NavPill';
import { usePendingPath } from '@/lib/navPending';
import { NAV_TEXT, isActive, tabLinks } from './nav';

const item =
  'relative isolate flex h-[52px] w-full flex-col items-center justify-center gap-1 rounded-[14px] text-[10.5px] font-semibold leading-none outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ink';

export function MobileTabBar({
  onMore,
  moreOpen,
  queue,
  requests = 0,
}: {
  onMore: () => void;
  moreOpen: boolean;
  queue: number;
  /** Входящие заявки в друзья: «Друзья» живут в «Ещё», поэтому точка — на ней. */
  requests?: number;
}) {
  const pathname = usePathname();
  const { state } = useStore();
  const { profile } = useSchoolAuth();
  const lang = state.language;
  const tabs = tabLinks(profile?.role, lang);
  const pendingPath = usePendingPath();

  // На странице события внизу своя панель — срок и «Зарегистрироваться» (как в макете).
  if (/^\/events\/(?!new$)[^/]+$/.test(pathname) || pathname === '/profile/edit') return null;

  return (
    <nav
      aria-label={NAV_TEXT[lang].tabs}
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-line bg-surface px-2 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5 md:hidden"
    >
      <ul className="mx-auto flex max-w-md items-stretch gap-0.5">
        {tabs.map((tab) => {
          // Нажатая вкладка подсвечивается сразу, не дожидаясь загрузки страницы.
          const active = !moreOpen && isActive(tab, pendingPath ?? pathname);
          const pending = pendingPath !== null && isActive(tab, pendingPath) && !isActive(tab, pathname);
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                aria-busy={pending || undefined}
                data-press
                className={`t-tab ${item} ${active ? 'font-bold text-ink-900' : 'text-ink-3 hover:text-ink-900'}`}
              >
                <span className={`t-tab-icon relative isolate flex h-[30px] w-[52px] items-center justify-center rounded-full ${active ? 'text-on-marker' : ''}`}>
                  {active && <NavPill id="tabbar-pill" className="rounded-full" />}
                  <NavIcon name={tab.icon} size={20} pending={pending} />
                  {tab.queue && queue > 0 && (
                    <span className="absolute -right-2 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[9px] font-bold text-[#2a1e04]">
                      {queue > 99 ? '99+' : queue}
                    </span>
                  )}
                </span>
                {tab.label}
              </Link>
            </li>
          );
        })}
        <li className="flex-1">
          <button
            type="button"
            onClick={onMore}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            className={`${item} ${moreOpen ? 'font-bold text-ink-900' : 'text-ink-3 hover:text-ink-900'}`}
          >
            <span className={`relative isolate flex h-[30px] w-[52px] items-center justify-center rounded-full ${moreOpen ? 'text-on-marker' : ''}`}>
              {moreOpen && <NavPill id="tabbar-pill" className="rounded-full" />}
              <Icon name="menu" size={20} />
              {requests > 0 && (
                <span className="absolute -right-2 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[9px] font-bold text-[#2a1e04]">
                  {requests}
                </span>
              )}
            </span>
            {NAV_TEXT[lang].more}
          </button>
        </li>
      </ul>
    </nav>
  );
}

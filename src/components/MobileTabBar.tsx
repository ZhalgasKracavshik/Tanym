'use client';

/**
 * Нижняя панель телефона: плавающая пилюля из пяти пунктов.
 *
 * Состав зависит от роли (`tabLinks` в nav.ts), последний пункт всегда «Ещё».
 * Пять — потолок. Ширина пункта идёт от подписи: на экране 320 px «Мой город»
 * остаётся в одну строку, а короткие слова отдают лишнее место.
 *
 * Текущий пункт отмечен капсулой вокруг значка, она переезжает между
 * пунктами. Когда страницу листают вниз, подписи складываются и панель
 * становится ниже: больше места тексту, а пункты остаются под пальцем.
 */

import Link, { usePathname } from '@/lib/navigation';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useStore } from './StoreProvider';
import { Icon } from './Icon';
import { NavIcon } from './Loaders';
import { NavPill } from './NavPill';
import { BarFade } from './ui/ActionBar';
import { CountBadge } from './ui/CountBadge';
import { usePendingPath } from '@/lib/navPending';
import { useScrolledDown } from '@/lib/useScrollDirection';
import { NAV_TEXT, isActive, tabLinks } from './nav';

const item =
  'flex w-full flex-col items-center rounded-[20px] pb-1.5 pt-1.5 text-[12px] font-semibold leading-none outline-none [--press:.92] focus-visible:ring-2 focus-visible:ring-brand';

/**
 * Страницы со своей панелью внизу: там одно главное действие (записаться,
 * отправить), и вторая панель под ним только мешала бы.
 */
const OWN_BAR = [/^\/events\/[^/]+$/, /^\/profile\/edit$/, /^\/marketplace\/[^/]+$/, /^\/archive\/(community\/)?[^/]+$/, /^\/city\/submit$/];

export function hasOwnBottomBar(pathname: string): boolean {
  return OWN_BAR.some((route) => route.test(pathname));
}

export function MobileTabBar({
  onMore,
  moreOpen,
  queue,
  requests = 0,
}: {
  onMore: () => void;
  moreOpen: boolean;
  queue: number;
  /** Входящие заявки в друзья: «Друзья» живут в «Ещё», поэтому число — на ней. */
  requests?: number;
}) {
  const pathname = usePathname();
  const { state } = useStore();
  const { profile } = useSchoolAuth();
  const lang = state.language;
  const tabs = tabLinks(profile?.role, lang);
  const pendingPath = usePendingPath();
  const compact = useScrolledDown();

  if (hasOwnBottomBar(pathname)) return null;

  const icon = (active: boolean) =>
    `relative isolate flex h-[30px] w-[54px] items-center justify-center rounded-full max-[349px]:w-12 ${active ? 'text-on-marker' : ''}`;
  const label = (text: string) => (
    <span className="aj-tab-label">
      <span>
        <span className="block whitespace-nowrap pt-1">{text}</span>
      </span>
    </span>
  );

  return (
    <>
      <BarFade className="z-[39] md:hidden" />
      <nav
        aria-label={NAV_TEXT[lang].tabs}
        data-compact={compact && !moreOpen}
        className="aj-tabbar fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-[26px] bg-glass px-1.5 shadow-[var(--shadow-2)] backdrop-blur-xl backdrop-saturate-150 md:hidden"
      >
        <ul className="flex items-stretch py-1">
          {tabs.map((tab) => {
            // Нажатая вкладка подсвечивается сразу, не дожидаясь загрузки страницы.
            const active = !moreOpen && isActive(tab, pendingPath ?? pathname);
            const pending = pendingPath !== null && isActive(tab, pendingPath) && !isActive(tab, pathname);
            return (
              <li key={tab.href} className="flex-auto">
                <Link
                  href={tab.href}
                  aria-label={tab.label}
                  aria-current={active ? 'page' : undefined}
                  aria-busy={pending || undefined}
                  data-press
                  className={`${item} ${active ? 'font-bold text-ink' : 'text-ink-3'}`}
                >
                  <span className={icon(active)}>
                    {active && <NavPill id="tabbar-pill" className="rounded-full" />}
                    <NavIcon name={tab.icon} size={21} pending={pending} />
                    {tab.queue && <CountBadge count={queue} className="absolute -right-0.5 -top-1.5" />}
                  </span>
                  {label(tab.label)}
                </Link>
              </li>
            );
          })}
          <li className="flex-auto">
            <button
              type="button"
              onClick={onMore}
              aria-label={NAV_TEXT[lang].more}
              aria-expanded={moreOpen}
              aria-haspopup="dialog"
              className={`${item} ${moreOpen ? 'font-bold text-ink' : 'text-ink-3'}`}
            >
              <span className={icon(moreOpen)}>
                {moreOpen && <NavPill id="tabbar-pill" className="rounded-full" />}
                <Icon name="menu" size={21} />
                <CountBadge count={requests} className="absolute -right-0.5 -top-1.5" />
              </span>
              {label(NAV_TEXT[lang].more)}
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}

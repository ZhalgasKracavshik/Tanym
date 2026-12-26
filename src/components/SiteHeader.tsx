'use client';

/**
 * Шапка гостя: лендинг, открытая афиша, приглашение в школу, согласие родителя.
 *
 * Язык здесь же: ссылку часто открывают из WhatsApp, и человек, который
 * читает по-казахски, не должен искать переключатель. На телефоне одна
 * кнопка «Войти»: зарегистрироваться предлагает сама страница и экран входа.
 * На лендинге шапка лежит на картинке города и становится стеклянной, когда
 * страница прокручена.
 */

import { useEffect, useState } from 'react';
import Link, { usePathname } from '@/lib/navigation';
import { useStore } from './StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import type { Dict } from '@/lib/i18n';
import { Logo } from './Logo';
import { LanguageMenu } from './Switches';
import { ThemeToggle } from './ThemeToggle';
import { ProfileMenu } from './ProfileMenu';
import { SearchButton } from './SiteTopbar';

const TEXT: Dict<{ events: string; archive: string; schools: string; login: string; signup: string }> = {
  ru: { events: 'Афиша', archive: 'Архив заданий', schools: 'Для школ', login: 'Войти', signup: 'Создать аккаунт' },
  kk: { events: 'Афиша', archive: 'Тапсырмалар мұрағаты', schools: 'Мектептерге', login: 'Кіру', signup: 'Аккаунт ашу' },
  en: { events: 'Events', archive: 'Task archive', schools: 'For schools', login: 'Log in', signup: 'Create account' },
};

export function SiteHeader() {
  const { state } = useStore();
  const { isSignedIn, loading } = useSchoolAuth();
  const pathname = usePathname();
  // Гостю вместо аватара вход: афиша открыта без регистрации, и шапка
  // должна вести либо в неё, либо к созданию аккаунта.
  const guest = !loading && !isSignedIn;
  const t = TEXT[state.language];
  const onLanding = pathname === '/';
  // После входа человек возвращается туда, откуда нажал «Войти».
  const back = onLanding ? '' : `?next=${encodeURIComponent(pathname)}`;

  // Слушатель пассивный и меняет состояние только при переходе через порог.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const link =
    'hidden h-11 items-center rounded-full px-4 text-[15px] font-semibold text-ink outline-none hover:bg-surface/60 focus-visible:ring-2 focus-visible:ring-brand';

  return (
    <header
      className={`sticky top-0 z-50 h-[60px] transition-[background-color,backdrop-filter] duration-300 md:h-[68px] ${
        onLanding ? '-mb-[60px] md:-mb-[68px]' : ''
      } ${scrolled || !onLanding ? 'bg-glass backdrop-blur-xl backdrop-saturate-150' : ''}`}
    >
      <div className="mx-auto flex h-full max-w-[1360px] items-center gap-2 px-4 md:px-6">
        <Link
          href="/"
          data-press
          className="-ml-1.5 mr-auto flex h-11 shrink-0 items-center rounded-xl px-1.5 outline-none focus-visible:ring-2 focus-visible:ring-brand lg:mr-6"
        >
          <Logo size={28} className="text-ink" />
        </Link>

        <nav className="hidden flex-1 items-center gap-1 md:flex">
          <Link href="/events" data-press className={`${link} md:inline-flex`}>
            {t.events}
          </Link>
          <Link href="/archive" data-press className={`${link} lg:inline-flex`}>
            {t.archive}
          </Link>
          <Link href={onLanding ? '#schools' : '/#schools'} data-press className={`${link} lg:inline-flex`}>
            {t.schools}
          </Link>
        </nav>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          {/* На узком телефоне место отдано языку и входу, поиск есть в самой афише. */}
          <span className="max-[389px]:hidden">
            <SearchButton />
          </span>
          <LanguageMenu />
          <ThemeToggle className="!bg-transparent hover:!bg-surface/60" />
          {guest ? (
            <>
              <Link href={`/login${back}`} data-press className={`${link} sm:inline-flex`}>
                {t.login}
              </Link>
              <Link
                href={`/register${back}`}
                data-press
                className="ml-1 hidden h-11 items-center whitespace-nowrap rounded-full bg-marker px-5 text-[15px] font-bold text-on-marker outline-none hover:bg-brand-strong focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:inline-flex"
              >
                {t.signup}
              </Link>
              <Link
                href={`/login${back}`}
                data-press
                className="ml-1 inline-flex h-11 items-center whitespace-nowrap rounded-full bg-marker px-[18px] text-[15px] font-bold text-on-marker outline-none hover:bg-brand-strong focus-visible:ring-2 focus-visible:ring-brand sm:hidden"
              >
                {t.login}
              </Link>
            </>
          ) : (
            <ProfileMenu size={38} />
          )}
        </div>
      </div>
    </header>
  );
}

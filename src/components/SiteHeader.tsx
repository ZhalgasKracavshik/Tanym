'use client';

/**
 * Шапка лендинга.
 *
 * Гостю — «Войти / Регистрация», вошедшему — кнопка профиля с меню
 * (ProfileMenu).
 */

import { useEffect, useState } from 'react';
import Link, { usePathname } from '@/lib/navigation';
import { useStore } from './StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import type { Dict } from '@/lib/i18n';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { ProfileMenu } from './ProfileMenu';

const TEXT: Dict<{
  profile: string;
  language: string;
  events: string;
  archive: string;
  schools: string;
  login: string;
  signup: string;
}> = {
  ru: { profile: 'Мой профиль', language: 'Язык интерфейса', events: 'Афиша', archive: 'Архив заданий', schools: 'Для школ', login: 'Войти', signup: 'Создать аккаунт' },
  kk: { profile: 'Менің профилім', language: 'Интерфейс тілі', events: 'Афиша', archive: 'Тапсырмалар мұрағаты', schools: 'Мектептерге', login: 'Кіру', signup: 'Аккаунт ашу' },
  en: { profile: 'My profile', language: 'Interface language', events: 'Events', archive: 'Task archive', schools: 'For schools', login: 'Log in', signup: 'Create account' },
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

  /*
    Состояние прокрутки: у самого верха шапка сливается с полосой первого
    экрана, после прокрутки получает тонкую линию снизу. Слушатель пассивный
    и меняет состояние только при переходе через порог.
  */
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const link = 't-ul rounded-sm text-[15px] font-semibold text-ink-900 outline-none focus-visible:ring-2 focus-visible:ring-ink';

  return (
    <header
      className={`sticky top-0 z-40 transition-[box-shadow] duration-200 ${onLanding ? 'bg-sage' : 'bg-bg'} ${
        scrolled ? 'shadow-[0_1px_0_var(--line)]' : ''
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:h-[72px] sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ink">
          <Logo size={28} className="text-ink-900" />
        </Link>

        <nav className="flex shrink-0 items-center gap-3 sm:gap-6">
          <Link href="/events" className={`hidden md:inline ${link}`}>
            {t.events}
          </Link>
          <Link href="/archive" className={`hidden lg:inline ${link}`}>
            {t.archive}
          </Link>
          <Link href={onLanding ? '#schools' : '/#schools'} className={`hidden lg:inline ${link}`}>
            {t.schools}
          </Link>
          <ThemeToggle size={40} />
          {guest ? (
            <>
              <Link href="/login" className={`hidden sm:inline ${link}`}>
                {t.login}
              </Link>
              <Link
                href="/register"
                className="t-lift inline-flex h-10 items-center rounded-[var(--radius-control)] bg-marker px-4 text-sm font-bold text-on-marker outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 sm:h-11 sm:px-5"
              >
                {t.signup}
              </Link>
            </>
          ) : (
            <ProfileMenu showName />
          )}
        </nav>
      </div>
    </header>
  );
}

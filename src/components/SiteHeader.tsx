'use client';

/**
 * Шапка лендинга.
 *
 * Гостю — «Войти / Регистрация», вошедшему — кнопка профиля с меню
 * (ProfileMenu).
 */

import Link from 'next/link';
import { useStore } from './StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { LANGUAGES } from '@/lib/i18n-shared';
import type { Dict } from '@/lib/i18n';
import { Logo } from './Logo';
import { ProfileMenu } from './ProfileMenu';

const TEXT: Dict<{
  profile: string;
  language: string;
  events: string;
  login: string;
  signup: string;
}> = {
  ru: { profile: 'Мой профиль', language: 'Язык интерфейса', events: 'Афиша', login: 'Войти', signup: 'Регистрация' },
  kk: { profile: 'Менің профилім', language: 'Интерфейс тілі', events: 'Афиша', login: 'Кіру', signup: 'Тіркелу' },
  en: { profile: 'My profile', language: 'Interface language', events: 'Events', login: 'Log in', signup: 'Sign up' },
};

export function SiteHeader() {
  const { state, setLanguage } = useStore();
  const { isSignedIn, loading } = useSchoolAuth();
  // Гостю вместо аватара — вход: афиша открыта без регистрации, и шапка
  // должна вести либо в неё, либо к созданию аккаунта.
  const guest = !loading && !isSignedIn;
  const t = TEXT[state.language];

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Logo size={28} className="text-ink-900" />
        </Link>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href="/events"
            className="hidden rounded-lg px-2 py-1 text-sm font-semibold text-ink-600 outline-none hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500 sm:block"
          >
            {t.events}
          </Link>
          {/*
            На телефоне — одна кнопка, которая переключает язык по кругу.
            Три кнопки RU/KZ/EN рядом с логотипом и «Регистрацией» не
            помещались в 360px, и браузер расширял всю страницу вбок.
          */}
          <button
            type="button"
            onClick={() => {
              const index = LANGUAGES.findIndex((item) => item.id === state.language);
              setLanguage(LANGUAGES[(index + 1) % LANGUAGES.length].id);
            }}
            aria-label={t.language}
            className="flex h-9 min-w-9 items-center justify-center rounded-lg border border-ink-200 px-2 text-xs font-semibold text-ink-700 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:hidden"
          >
            {LANGUAGES.find((item) => item.id === state.language)?.label}
          </button>
          <div className="hidden rounded-[10px] bg-surface-2 p-0.5 sm:flex" role="group" aria-label={t.language}>
            {LANGUAGES.map((item) => (
              <button
                key={item.id}
                onClick={() => setLanguage(item.id)}
                title={item.title}
                aria-pressed={state.language === item.id}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold outline-none transition-all duration-150 focus-visible:ring-2 focus-visible:ring-brand-500 ${
                  state.language === item.id ? 'bg-raised text-ink-900 shadow-[var(--shadow-1)]' : 'text-ink-3 hover:text-ink-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {guest ? (
            <>
              <Link
                href="/login"
                className="hidden rounded-lg px-2 py-1 text-sm font-semibold text-ink-600 outline-none hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500 sm:block"
              >
                {t.login}
              </Link>
              <Link
                href="/register"
                className="rounded-[var(--radius-control)] bg-brand px-4 py-2 text-sm font-semibold text-on-brand outline-none transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
              >
                {t.signup}
              </Link>
            </>
          ) : (
            <ProfileMenu showName />
          )}
        </div>
      </div>
    </header>
  );
}

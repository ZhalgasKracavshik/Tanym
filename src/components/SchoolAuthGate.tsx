'use client';

/**
 * Ворота перед публикацией.
 *
 * Просмотр афиши, возможностей, архива остаётся гостевым — этот компонент
 * оборачивает только формы публикации. Состояния по очереди: кнопка входа
 * и сама форма (children) — но только с ожидаемой ролью.
 */

import { useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import type { SchoolProfile } from '@/lib/supabase/useSchoolAuth';
import { ButtonLink } from './ui';

const AUTH_ERROR_TEXT: Record<string, Record<'ru' | 'kk' | 'en', string>> = {
  wrong_domain: {
    ru: 'Вход разрешён только с почтой школьного домена.',
    kk: 'Кіру тек мектеп домені поштасымен рұқсат етілген.',
    en: 'Sign-in is only allowed with a school-domain email.',
  },
  exchange_failed: {
    ru: 'Не удалось войти. Попробуйте ещё раз.',
    kk: 'Кіру мүмкін болмады. Қайта көріңіз.',
    en: 'Sign-in failed. Please try again.',
  },
};

import type { SchoolRole } from '@/lib/roles';

interface SchoolAuthGateProps {
  requireRole: SchoolRole | SchoolRole[];
  language: 'ru' | 'kk' | 'en';
  children: (profile: SchoolProfile) => ReactNode;
}

const TEXT = {
  ru: { signIn: 'Войти', register: 'Создать аккаунт', hint: 'Публиковать можно после входа: события и объявления проверяет модератор.' },
  kk: { signIn: 'Кіру', register: 'Аккаунт құру', hint: 'Жариялау кіргеннен кейін: іс-шараларды модератор тексереді.' },
  en: { signIn: 'Sign in', register: 'Create account', hint: 'Sign in to publish: a moderator reviews events and listings.' },
} as const;

export function SchoolAuthGate({ requireRole, language, children }: SchoolAuthGateProps) {
  const { loading, isSignedIn, profile } = useSchoolAuth();
  const searchParams = useSearchParams();
  const authError = searchParams.get('authError');
  const t = TEXT[language];

  if (loading) return null;

  if (!isSignedIn) {
    return (
      <div className="rounded-[var(--radius-card)] border border-ink-200 bg-ink-50/70 p-6">
        {authError && AUTH_ERROR_TEXT[authError] && (
          <p className="mb-3 text-sm font-semibold text-danger-600">{AUTH_ERROR_TEXT[authError][language]}</p>
        )}
        {/* Способов входа теперь три (почта, Google, Apple), и держать их
            копию в каждых воротах публикации значило бы поддерживать одну
            и ту же форму в пяти местах. Ведём на /login. */}
        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink href="/login" size="sm">
            {t.signIn}
          </ButtonLink>
          <ButtonLink href="/register" size="sm" variant="secondary">
            {t.register}
          </ButtonLink>
        </div>
        <p className="mt-3 text-xs text-ink-400">{t.hint}</p>
      </div>
    );
  }

  // Вошёл, а профиля ещё нет: его создаёт AppShell (AutoStudentProfile) — ждём.
  if (!profile) return null;

  /*
    Нет прав — раздела просто нет.

    Раньше здесь выводилось «этот раздел только для роли admin». Такое
    сообщение бесполезно вдвойне: ученик всё равно не может стать
    админом, а на экране остаётся заголовок «Опубликовать объявление»
    над серой плашкой — то есть обещание действия, которого не будет.
    Пустой раздел честнее: не показываем того, чего человек не может.
  */
  const allowedRoles = Array.isArray(requireRole) ? requireRole : [requireRole];
  if (!allowedRoles.includes(profile.role)) return null;

  /*
    Никакой строки «Вы вошли как …» с кнопкой выхода здесь больше нет.
    Выход живёт в настройках и в боковом меню, а на странице публикации
    он оказывался в случайном месте посреди контента и сбивал с толку.
    Класс и код класса тоже видны в настройках — дублировать их над
    каждой формой незачем.
  */
  return <>{children(profile)}</>;
}

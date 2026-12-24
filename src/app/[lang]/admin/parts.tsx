'use client';

/**
 * Каркас админки: права, заголовок и переход между разделами.
 *
 * На широком экране разделы стоят в верхнем меню сайта, поэтому своя
 * строка разделов есть только на телефоне: внизу у всей админки одна
 * вкладка.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { NavPill } from '@/components/NavPill';
import { adminLinks, isActive } from '@/components/nav';
import { useStore } from '@/components/StoreProvider';
import { ButtonLink, EmptyState } from '@/components/ui';
import { PageHeader } from '@/components/ui/PageHeader';
import { almatyDateIso, daysBetween } from '@/lib/date';
import type { Dict, Language } from '@/lib/i18n';
import Link, { usePathname, useSearchParams } from '@/lib/navigation';
import { usePendingPath } from '@/lib/navPending';
import { pluralEn, pluralRu } from '@/lib/plural';
import { ROLE_LABELS, isStaff, type SchoolRole } from '@/lib/roles';
import { useSchoolAuth, type SchoolProfile } from '@/lib/supabase/useSchoolAuth';

const TEXT: Dict<{ sections: string; adminOnly: [string, string]; staffOnly: [string, string]; toEvents: string }> = {
  ru: {
    sections: 'Разделы админки',
    adminOnly: ['Раздел для администратора', 'Роли учителя, модератора и администратора раздаёт только администратор.'],
    staffOnly: ['Раздел для модераторов', 'Здесь проверяют события, объявления и материалы. Модераторов назначает администратор.'],
    toEvents: 'Открыть афишу',
  },
  kk: {
    sections: 'Админка бөлімдері',
    adminOnly: ['Әкімшіге арналған бөлім', 'Мұғалім, модератор және әкімші рөлдерін тек әкімші береді.'],
    staffOnly: ['Модераторларға арналған бөлім', 'Мұнда іс-шаралар, хабарландырулар мен материалдар тексеріледі. Модераторларды әкімші тағайындайды.'],
    toEvents: 'Афишаны ашу',
  },
  en: {
    sections: 'Admin sections',
    adminOnly: ['For administrators only', 'Only an administrator can assign the teacher, moderator and admin roles.'],
    staffOnly: ['For moderators only', 'Events, listings and materials are reviewed here. Moderators are appointed by an administrator.'],
    toEvents: 'Open events',
  },
};

/** «сегодня», «вчера», «3 дня назад» по времени Алматы. */
export function agoText(iso: string, lang: Language): string {
  const days = Math.max(0, daysBetween(almatyDateIso(new Date(iso)), almatyDateIso()));
  if (lang === 'kk') return days === 0 ? 'бүгін' : days === 1 ? 'кеше' : `${days} күн бұрын`;
  if (lang === 'en') return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} ${pluralEn(days, 'day', 'days')} ago`;
  return days === 0 ? 'сегодня' : days === 1 ? 'вчера' : `${days} ${pluralRu(days, 'день', 'дня', 'дней')} назад`;
}

/** «3 күн бұрын» в начале предложения. */
export const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/**
 * Меняет параметры адреса и не трогает остальные; пустое значение убирает
 * параметр. Фильтры живут в адресе, поэтому переживают смену языка и
 * возврат со страницы события.
 */
export function setAddress(patch: Record<string, string | null>) {
  const params = new URLSearchParams(window.location.search);
  for (const [name, value] of Object.entries(patch)) {
    if (value) params.set(name, value);
    else params.delete(name);
  }
  const query = params.toString();
  if (query === new URLSearchParams(window.location.search).toString()) return;
  window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
}

/** Строка поиска, которая остаётся в адресе. Пишется после паузы: Safari ограничивает частоту replaceState. */
export function useSearchText(): [string, (text: string) => void] {
  const search = useSearchParams();
  const [text, setText] = useState(search.get('q') ?? '');
  useEffect(() => {
    const id = window.setTimeout(() => setAddress({ q: text.trim() }), 250);
    return () => window.clearTimeout(id);
  }, [text]);
  return [text, setText];
}

/** Для поиска регистр и «ё» не важны. */
export const plain = (text: string) => text.toLocaleLowerCase().replace(/ё/g, 'е');

const GRADE: Dict<(grade: number) => string> = { ru: (n) => `${n} класс`, kk: (n) => `${n}-сынып`, en: (n) => `grade ${n}` };

/** «Ученик, 9 класс» под именем человека. */
export function personLine(role: string, grade: number | null, lang: Language): string {
  const label = ROLE_LABELS[role as SchoolRole]?.[lang] ?? role;
  return role === 'student' && grade ? `${label}, ${GRADE[lang](grade)}` : label;
}

export function AdminShell({
  title,
  text,
  action,
  adminOnly = false,
  children,
}: {
  title: string;
  text?: ReactNode;
  action?: Parameters<typeof PageHeader>[0]['action'];
  /** Раздел только для администратора: модератор его не видит. */
  adminOnly?: boolean;
  children: (profile: SchoolProfile) => ReactNode;
}) {
  const lang = useStore().state.language;
  const { profile, loading } = useSchoolAuth();
  if (loading || !profile) return null;

  const allowed = adminOnly ? profile.role === 'admin' : isStaff(profile.role);
  if (!allowed) {
    const t = TEXT[lang];
    const [heading, description] = adminOnly ? t.adminOnly : t.staffOnly;
    return (
      <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6 lg:py-10">
        <EmptyState
          as="h1"
          icon="lock"
          title={heading}
          description={description}
          action={
            <ButtonLink href="/events" size="lg">
              {t.toEvents}
            </ButtonLink>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:py-10">
      <Sections profile={profile} lang={lang} />
      <PageHeader title={title} text={text} action={action} className="aj-rise" />
      <div className="mt-5 lg:mt-7">{children(profile)}</div>
    </div>
  );
}

function Sections({ profile, lang }: { profile: SchoolProfile; lang: Language }) {
  const pathname = usePathname();
  const target = usePendingPath() ?? pathname;
  return (
    <nav aria-label={TEXT[lang].sections} className="aj-rail mb-5 flex overflow-x-auto rounded-[18px] bg-surface p-1 md:hidden">
      {adminLinks(profile.role, lang).map((link) => {
        const active = isActive(link, target);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? 'page' : undefined}
            data-press
            className={`relative isolate flex min-h-11 flex-auto items-center justify-center whitespace-nowrap rounded-[14px] px-2.5 text-[14.5px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${
              active ? 'text-on-marker focus-visible:ring-on-marker' : 'text-ink-2'
            }`}
          >
            {active && <NavPill id="admin-pill" className="rounded-[14px]" />}
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

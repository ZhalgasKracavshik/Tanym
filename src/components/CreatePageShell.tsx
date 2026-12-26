'use client';

/**
 * Каркас страницы создания: возврат к списку, заголовок, форма.
 *
 * Общий на все разделы, чтобы путь назад везде был одинаковым. Роль
 * проверяется и здесь: на страницу можно прийти по прямой ссылке, минуя
 * кнопку. Настоящая защита стоит в политиках базы, а эта проверка нужна,
 * чтобы не показывать форму, отправка которой закончится отказом.
 */

import type { ReactNode } from 'react';
import type { Dict } from '@/lib/i18n';
import type { SchoolRole } from '@/lib/roles';
import { useSchoolAuth, type SchoolProfile } from '@/lib/supabase/useSchoolAuth';
import { usePathname } from '@/lib/navigation';
import { useStore } from './StoreProvider';
import { BackLink, ButtonLink, EmptyState, Skeleton } from './ui';
import { PageHeader } from './ui/PageHeader';

const TEXT: Dict<{ guestTitle: string; guestText: string; login: string; deniedTitle: string; deniedText: string }> = {
  ru: {
    guestTitle: 'Сначала вход',
    guestText: 'Публикации подписаны, поэтому нужен аккаунт. После входа откроется эта же страница.',
    login: 'Войти',
    deniedTitle: 'Здесь публикуют другие',
    deniedText: 'Добавлять сюда могут ученики, учителя и модераторы. Смотреть можно всем.',
  },
  kk: {
    guestTitle: 'Алдымен кіріңіз',
    guestText: 'Жарияланымдарға қол қойылады, сондықтан аккаунт керек. Кіргеннен кейін осы бет ашылады.',
    login: 'Кіру',
    deniedTitle: 'Мұнда басқалар жариялайды',
    deniedText: 'Мұнда оқушылар, мұғалімдер және модераторлар қоса алады. Қарау бәріне ашық.',
  },
  en: {
    guestTitle: 'Log in first',
    guestText: 'Posts are signed, so an account is needed. This page opens right after you log in.',
    login: 'Log in',
    deniedTitle: 'Others publish here',
    deniedText: 'Students, teachers and moderators can add to this section. Everyone can read it.',
  },
};

export function CreatePageShell({
  backHref,
  backLabel,
  title,
  description,
  requireRole,
  denied,
  wide = false,
  children,
}: {
  backHref: string;
  backLabel: string;
  title: string;
  description?: string;
  requireRole: SchoolRole | SchoolRole[];
  /** Кто добавляет в этот раздел, если это не «все, кроме гостей». */
  denied?: string;
  /** Рядом с формой есть вторая колонка: предпросмотр. */
  wide?: boolean;
  children: (profile: SchoolProfile) => ReactNode;
}) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const { profile, loading } = useSchoolAuth();
  const pathname = usePathname();
  const allowed = Array.isArray(requireRole) ? requireRole : [requireRole];

  return (
    <div className={`mx-auto px-4 pb-5 pt-2 sm:px-6 lg:pb-8 lg:pt-5 ${wide ? 'max-w-[1180px]' : 'max-w-3xl'}`}>
      <BackLink href={backHref}>{backLabel}</BackLink>
      <PageHeader title={title} text={description} className="aj-rise mt-3" />

      <div className="mt-6 sm:mt-8">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-72 w-full rounded-[28px]" />
            <Skeleton className="h-52 w-full rounded-[28px]" />
          </div>
        ) : !profile ? (
          <EmptyState icon="lock" title={t.guestTitle} description={t.guestText} action={<ButtonLink href={`/login?next=${encodeURIComponent(pathname)}`}>{t.login}</ButtonLink>} />
        ) : !allowed.includes(profile.role) ? (
          <EmptyState icon="pencil" title={t.deniedTitle} description={denied ?? t.deniedText} action={<ButtonLink href={backHref}>{backLabel}</ButtonLink>} />
        ) : (
          children(profile)
        )}
      </div>
    </div>
  );
}

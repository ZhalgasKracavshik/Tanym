'use client';

/**
 * Визитка своего профиля: имя, роль, «Редактировать» и что ещё не заполнено.
 *
 * Общая для страницы ученика и страницы взрослого. Пробелы («Фото», «О себе»)
 * подсказываем только ученику: у него от них зависят подборка и поиск команды.
 */

import { useState, type ReactNode } from 'react';
import { InviteSheet } from '@/components/friends/FriendParts';
import { Icon, type IconName } from '@/components/Icon';
import { useStore } from '@/components/StoreProvider';
import { Button, ButtonLink } from '@/components/ui';
import type { Dict } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { ROLE_LABELS } from '@/lib/roles';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import type { SchoolProfile } from '@/lib/supabase/useSchoolAuth';
import { HERO_GLASS, HERO_SOLID, HeroTag, ProfileHero } from './ProfileParts';

export type Gap = 'photo' | 'bio' | 'interests' | 'socials' | 'grade';

const TEXT: Dict<{
  edit: string;
  preview: string;
  settings: string;
  photo: string;
  share: string;
  filled: (percent: number) => string;
  gaps: Record<Gap, string>;
}> = {
  ru: {
    edit: 'Редактировать',
    preview: 'Как видят другие',
    settings: 'Настройки',
    photo: 'Сменить фото',
    share: 'Поделиться',
    filled: (percent) => `Профиль заполнен на ${percent}%`,
    gaps: { photo: 'Фото', bio: 'О себе', interests: 'Интересы', socials: 'Соцсети', grade: 'Класс' },
  },
  kk: {
    edit: 'Өңдеу',
    preview: 'Басқалар қалай көреді',
    settings: 'Баптаулар',
    photo: 'Фотоны ауыстыру',
    share: 'Бөлісу',
    filled: (percent) => `Профиль ${percent}% толтырылған`,
    gaps: { photo: 'Фото', bio: 'Өзім туралы', interests: 'Қызығушылықтар', socials: 'Әлеуметтік желілер', grade: 'Сынып' },
  },
  en: {
    edit: 'Edit profile',
    preview: 'How others see me',
    settings: 'Settings',
    photo: 'Change photo',
    share: 'Share',
    filled: (percent) => `Your profile is ${percent}% complete`,
    gaps: { photo: 'Photo', bio: 'About', interests: 'Interests', socials: 'Social links', grade: 'Grade' },
  },
};

/** Куда на странице правки ведёт каждый пробел. */
const ANCHORS: Record<Gap, string> = { photo: 'photo', grade: 'basics', bio: 'basics', interests: 'interests', socials: 'contacts' };

export function ProfileShell({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:py-8">{children}</div>;
}

export function OwnHero({ profile, details = [], gaps = [], total = 0, tags = [] }: { profile: SchoolProfile; details?: (string | null)[]; gaps?: Gap[]; total?: number; tags?: string[] }) {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const [inviting, setInviting] = useState(false);
  const isStudent = profile.role === 'student';
  const code = isStudent ? profile.friend_code : null;
  const photo = state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile.avatar_photo_path);
  const percent = total ? Math.round(((total - gaps.length) / total) * 100) : 100;

  return (
    <ProfileHero
      id={profile.id}
      name={profile.name}
      colorId={profile.avatar_color}
      photo={photo}
      subtitle={[ROLE_LABELS[profile.role]?.[lang], ...details].filter(Boolean).join(' · ')}
      overAvatar={
        <Link
          href="/profile/edit#photo"
          aria-label={t.photo}
          data-tip={t.photo}
          data-tip-align="start"
          data-press
          className="group absolute inset-0 rounded-full outline-none [--press:.95] focus-visible:ring-4 focus-visible:ring-white"
        >
          <span className="absolute -bottom-0.5 -right-0.5 grid h-8 w-8 place-items-center rounded-full bg-white text-[#0b2733] shadow-[0_2px_8px_rgb(3_24_38/.3)]">
            <Icon name="camera" size={17} />
          </span>
        </Link>
      }
      corner={
        // У взрослого настройки стоят строкой ниже, вторая кнопка туда же не нужна.
        isStudent && (
          <span className="flex gap-2">
            <CornerLink href={`/u/${profile.id}`} icon="eye" label={t.preview} />
            <CornerLink href="/settings" icon="settings" label={t.settings} />
          </span>
        )
      }
      actions={
        <>
          <ButtonLink href="/profile/edit" size="lg" className={`${HERO_SOLID} max-sm:flex-1 max-sm:px-4`}>
            <Icon name="pencil" size={19} />
            {t.edit}
          </ButtonLink>
          {code && (
            <Button size="lg" className={`${HERO_GLASS} max-sm:flex-1 max-sm:px-4`} onClick={() => setInviting(true)}>
              <Icon name="qr" size={20} />
              {t.share}
            </Button>
          )}
        </>
      }
    >
      {tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <HeroTag key={tag}>{tag}</HeroTag>
          ))}
        </div>
      )}
      {gaps.length > 0 && (
        <div className="mt-6">
          <p className="text-sm font-semibold text-white">{t.filled(percent)}</p>
          <div aria-hidden className="mt-2 h-2 max-w-md overflow-hidden rounded-full bg-white/25">
            <span className="block h-full rounded-full bg-gold transition-[width] duration-700 ease-(--ease-out-expo)" style={{ width: `${percent}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {gaps.slice(0, 3).map((gap) => (
              <Link
                key={gap}
                href={`/profile/edit#${ANCHORS[gap]}`}
                data-press
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/18 pl-3 pr-4 text-[15px] font-semibold text-white outline-none backdrop-blur-md hover:bg-white/28 focus-visible:ring-2 focus-visible:ring-white"
              >
                <Icon name="plus" size={18} />
                {t.gaps[gap]}
              </Link>
            ))}
          </div>
        </div>
      )}
      {code && <InviteSheet code={code} name={profile.name} open={inviting} onClose={() => setInviting(false)} />}
    </ProfileHero>
  );
}

function CornerLink({ href, icon, label }: { href: string; icon: IconName; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      data-tip={label}
      data-tip-align="end"
      data-press
      className={`grid h-11 w-11 place-items-center rounded-full outline-none [--press:.9] focus-visible:ring-2 focus-visible:ring-white ${HERO_GLASS}`}
    >
      <Icon name={icon} size={20} />
    </Link>
  );
}

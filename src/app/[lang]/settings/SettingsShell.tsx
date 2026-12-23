'use client';

/**
 * Каркас настроек.
 *
 * ПК: слева меню разделов, справа раздел, у каждого свой адрес. Меню живёт в
 * layout и не пересобирается: плашка едет к нажатому пункту, а меняется только
 * правая часть. Телефон: /settings показывает список, раздел открывается
 * отдельным экраном со стрелкой назад.
 */

import { useState, type ReactNode } from 'react';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { NavPill } from '@/components/NavPill';
import { useStore } from '@/components/StoreProvider';
import { useThemeChoice } from '@/components/Switches';
import { BackLink, Skeleton } from '@/components/ui';
import type { Dict } from '@/lib/i18n';
import Link, { usePathname } from '@/lib/navigation';
import { usePendingPath } from '@/lib/navPending';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { useFamily } from '@/lib/supabase/family';
import { useMySchool } from '@/lib/supabase/schools';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import type { ThemeChoice } from '@/lib/theme';
import { SECTION_GROUPS, SECTION_ICONS, SECTION_IDS, SECTION_TEXT, sectionAllowed, type SettingsSection } from './sections';
import { SectionBody } from './SettingsView';

const TEXT: Dict<{ title: string; menu: string; signOut: string; on: string; off: string; themes: Record<ThemeChoice, string>; language: string }> = {
  ru: {
    title: 'Настройки',
    menu: 'Разделы настроек',
    signOut: 'Выйти из аккаунта',
    on: 'Включены',
    off: 'Выключены',
    themes: { light: 'светлая', dark: 'тёмная', system: 'как в системе' },
    language: 'Русский',
  },
  kk: {
    title: 'Баптаулар',
    menu: 'Баптау бөлімдері',
    signOut: 'Аккаунттан шығу',
    on: 'Қосулы',
    off: 'Өшірулі',
    themes: { light: 'ашық', dark: 'қараңғы', system: 'жүйедегідей' },
    language: 'Қазақша',
  },
  en: {
    title: 'Settings',
    menu: 'Settings sections',
    signOut: 'Log out',
    on: 'On',
    off: 'Off',
    themes: { light: 'light', dark: 'dark', system: 'system theme' },
    language: 'English',
  },
};

const pageBox = 'mx-auto max-w-5xl px-4 pb-10 pt-5 sm:px-6 sm:pt-8';

/** Школа живёт на своей странице, остальные разделы внутри настроек. */
function sectionHref(id: SettingsSection): string {
  return id === 'school' ? '/school' : `/settings/${id}`;
}

function sectionOf(path: string): SettingsSection | null {
  const id = path.split('/')[2] as SettingsSection | undefined;
  return id && SECTION_IDS.includes(id) ? id : null;
}

export function SettingsShell({ children }: { children: ReactNode }) {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const { profile, loading } = useSchoolAuth();
  const pathname = usePathname();
  const pending = usePendingPath();

  if (loading || !profile) {
    return (
      <div className={pageBox}>
        <Skeleton className="h-9 w-52 sm:h-12" />
        <div className="mt-6 space-y-3 lg:ml-[272px]">
          <Skeleton className="h-60 w-full rounded-[var(--radius-card)]" />
          <Skeleton className="h-40 w-full rounded-[var(--radius-card)]" />
        </div>
      </div>
    );
  }

  const current = sectionOf(pathname);
  // Пункт загорается по нажатию, не дожидаясь страницы.
  const target = pending?.startsWith('/settings') ? pending : pathname;
  const active = sectionOf(target) ?? 'account';

  return (
    <div className={pageBox}>
      {current && (
        <BackLink href="/settings" className="lg:hidden">
          {t.title}
        </BackLink>
      )}
      <h1 className={`text-[36px] leading-none text-ink sm:text-[52px] ${current ? 'max-lg:hidden' : ''}`}>{t.title}</h1>

      <div className={`${current ? 'mt-1.5' : 'mt-6'} lg:mt-9 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start lg:gap-8`}>
        <nav aria-label={t.menu} className="sticky top-[92px] max-lg:hidden">
          {SECTION_GROUPS.map((group) => (
            <ul key={group[0]} className="mb-5 space-y-0.5">
              {group
                .filter((id) => sectionAllowed(id, profile.role))
                .map((id) => (
                  <li key={id}>
                    <Link
                      href={sectionHref(id)}
                      aria-current={current === id || (!current && id === 'account') ? 'page' : undefined}
                      data-press
                      className={`relative isolate flex min-h-11 items-center gap-3 rounded-full px-4 text-[15px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                        active === id ? 'text-on-marker' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'
                      }`}
                    >
                      {active === id && <NavPill id="settings-section" className="rounded-full" />}
                      <Icon name={SECTION_ICONS[id]} size={19} className="shrink-0" />
                      {SECTION_TEXT[lang][id].title}
                    </Link>
                  </li>
                ))}
            </ul>
          ))}
          <SignOut className="rounded-full px-4" />
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

/** /settings: на телефоне список, на ПК сразу первый раздел меню входа. */
export function SettingsHome() {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const { profile, email } = useSchoolAuth();
  const { members } = useFamily();
  const { school } = useMySchool();
  const [theme] = useThemeChoice();
  if (!profile) return null;

  const hints: Partial<Record<SettingsSection, string>> = {
    notifications: profile.notify_learning === false && profile.notify_digest === false ? t.off : t.on,
    look: `${t.language}, ${t.themes[theme]}`,
    family: members?.length ? String(members.length) : undefined,
    school: school?.name,
  };
  const row =
    'flex min-h-15 items-center gap-3.5 rounded-[18px] p-2 pr-3 outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand';

  return (
    <>
      <div className="max-lg:hidden">
        <SectionBody id="account" />
      </div>
      <div className="space-y-3 lg:hidden">
        <Link href="/profile" data-press className="aj-rise flex items-center gap-3.5 rounded-[var(--radius-card)] bg-surface p-4 outline-none [--press:.985] focus-visible:ring-2 focus-visible:ring-brand">
          <Avatar name={profile.name} colorId={profile.avatar_color} photoUrl={state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile.avatar_photo_path)} size={56} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[17px] font-bold text-ink">{profile.name}</span>
            <span className="block truncate text-sm text-ink-3">{email}</span>
          </span>
          <Icon name="chevron-right" size={20} className="shrink-0 text-ink-3" />
        </Link>
        {SECTION_GROUPS.map((group, index) => (
          <ul key={group[0]} className="aj-rise rounded-[var(--radius-card)] bg-surface p-2" style={{ '--i': index + 1 } as React.CSSProperties}>
            {group
              .filter((id) => sectionAllowed(id, profile.role))
              .map((id) => (
                <li key={id}>
                  <Link href={sectionHref(id)} data-press className={row}>
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-surface-2 text-ink">
                      <Icon name={SECTION_ICONS[id]} size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold leading-snug text-ink">{SECTION_TEXT[lang][id].title}</span>
                      {hints[id] && <span className="block truncate text-[13.5px] text-ink-3">{hints[id]}</span>}
                    </span>
                    <Icon name="chevron-right" size={18} className="shrink-0 text-ink-3" />
                  </Link>
                </li>
              ))}
          </ul>
        ))}
        <SignOut className="aj-rise rounded-[var(--radius-card)] bg-surface px-4" style={{ '--i': 3 } as React.CSSProperties} />
      </div>
    </>
  );
}

function SignOut({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  const t = TEXT[useStore().state.language];
  const { signOut } = useSchoolAuth();
  const [leaving, setLeaving] = useState(false);
  return (
    <button
      type="button"
      disabled={leaving}
      aria-busy={leaving || undefined}
      onClick={() => {
        setLeaving(true);
        void signOut();
      }}
      style={style}
      className={`flex min-h-12 w-full items-center gap-3 text-[15px] font-bold text-hot outline-none [--press:.985] hover:bg-hot-soft focus-visible:ring-2 focus-visible:ring-hot disabled:opacity-60 ${className}`}
    >
      <Icon name="logout" size={19} className="shrink-0" />
      {t.signOut}
    </button>
  );
}

'use client';

/**
 * Кнопка профиля в шапке и выпадающее меню.
 *
 * Структура меню — по компоненту «User Profile Dropdown Menu» с 21st.dev
 * (shadcnspace/dropdown-menu-01): карточка пользователя сверху, группы
 * ссылок через разделители, выход отдельно внизу. Примитив — Radix
 * DropdownMenu: фокус, стрелки, Escape и клик вне меню работают сами,
 * на телефоне меню открывается по касанию.
 *
 * Что добавлено от нас (по разбору olimpiada.ru, Unstop, Instagram):
 * - инициалы на цвете вместо серого силуэта;
 * - точка на аватаре, если у сохранённого события регистрация закрывается
 *   в ближайшие 3 дня, — единственный повод открыть меню прямо сейчас;
 * - строка «сохранено 3 · подано 1 · участие 2»: своя история в одну строку.
 */

import Link from '@/lib/navigation';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useStore } from './StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { usePublishedEvents, useSavedEvents } from '@/lib/supabase/events';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { daysLeftUntil } from '@/lib/events';
import { LANGUAGES } from '@/lib/i18n-shared';
import type { ThemeChoice } from '@/lib/theme';
import { pluralRu } from '@/lib/plural';
import type { Dict } from '@/lib/i18n';
import { Avatar } from './Avatar';
import { Icon, type IconName } from './Icon';
import { NavPill } from './NavPill';
import { NAV_TEXT } from './nav';
import { useThemeChoice } from './Switches';
import { canPropose } from '@/lib/roles';

const TEXT: Dict<{
  open: string;
  grade: (n: number) => string;
  saved: (n: number) => string;
  applied: (n: number) => string;
  participated: (n: number) => string;
  nothingSaved: string;
  urgent: (n: number) => string;
  profile: string;
  myPath: string;
  publish: string;
  settings: string;
  language: string;
  theme: string;
  themes: Record<ThemeChoice, string>;
  signOut: string;
}> = {
  ru: {
    open: 'Меню профиля',
    grade: (n) => `${n} класс`,
    saved: (n) => `сохранено ${n}`,
    applied: (n) => `подано ${n}`,
    participated: (n) => `участие ${n}`,
    nothingSaved: 'Пока ничего не сохранено',
    urgent: (n) =>
      n === 1
        ? 'Регистрация закрывается через 3 дня или раньше'
        : `${n} ${pluralRu(n, 'регистрация закрывается', 'регистрации закрываются', 'регистраций закрываются')} в ближайшие 3 дня`,
    profile: 'Профиль',
    myPath: 'Мой путь и мои события',
    publish: 'Опубликовать',
    settings: 'Настройки',
    language: 'Язык',
    theme: 'Тема',
    themes: { light: 'Светлая', dark: 'Тёмная', system: 'Как в системе' },
    signOut: 'Выйти',
  },
  kk: {
    open: 'Профиль мәзірі',
    grade: (n) => `${n}-сынып`,
    saved: (n) => `${n} сақталған`,
    applied: (n) => `${n} өтінім`,
    participated: (n) => `${n} қатысу`,
    nothingSaved: 'Әзірге ештеңе сақталмаған',
    urgent: (n) => `${n} тіркеу 3 күн ішінде жабылады`,
    profile: 'Профиль',
    myPath: 'Менің жолым',
    publish: 'Жариялау',
    settings: 'Баптаулар',
    language: 'Тіл',
    theme: 'Тақырып',
    themes: { light: 'Ашық', dark: 'Қараңғы', system: 'Жүйедегідей' },
    signOut: 'Шығу',
  },
  en: {
    open: 'Profile menu',
    grade: (n) => `Grade ${n}`,
    saved: (n) => `${n} saved`,
    applied: (n) => `${n} applied`,
    participated: (n) => `${n} attended`,
    nothingSaved: 'Nothing saved yet',
    urgent: (n) => (n === 1 ? 'A registration closes within 3 days' : `${n} registrations close within 3 days`),
    profile: 'Profile',
    myPath: 'My path & events',
    publish: 'Publish',
    settings: 'Settings',
    language: 'Language',
    theme: 'Theme',
    themes: { light: 'Light', dark: 'Dark', system: 'System' },
    signOut: 'Log out',
  },
};

const itemClass =
  'flex min-h-12 cursor-pointer select-none items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold text-ink outline-none data-[highlighted]:bg-surface-2';

/** Ряд вариантов внутри меню: язык и тема меняются, не закрывая его. */
function MenuSwitch<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; title: string; text?: string; icon?: IconName }[];
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1 pl-3 pr-1.5">
      <span className="text-sm font-semibold text-ink-2">{label}</span>
      <DropdownMenu.RadioGroup value={value} onValueChange={(next) => onChange(next as T)} aria-label={label} className="flex w-[156px] rounded-[16px] bg-surface-2 p-1">
        {options.map((option) => (
          <DropdownMenu.RadioItem
            key={option.value}
            value={option.value}
            aria-label={option.title}
            title={option.title}
            onSelect={(event) => event.preventDefault()}
            className={`relative isolate grid h-9 flex-1 cursor-pointer place-items-center rounded-[12px] text-[13.5px] font-bold outline-none transition-colors data-[highlighted]:text-ink pointer-coarse:h-10 ${
              option.value === value ? 'text-ink' : 'text-ink-3'
            }`}
          >
            {option.value === value && (
              <NavPill id={`menu-${label}`} className="rounded-[12px] !bg-thumb shadow-[0_1px_3px_rgb(3_24_38/.14)]" />
            )}
            {option.icon ? <Icon name={option.icon} size={17} /> : option.text}
          </DropdownMenu.RadioItem>
        ))}
      </DropdownMenu.RadioGroup>
    </div>
  );
}

/** Сколько сохранённых (ещё не поданных) событий закрываются через 0–3 дня. */
function useUrgentCount(ids: Set<string> | null, statuses: Map<string, string> | null): number {
  const events = usePublishedEvents();
  if (!events || !ids || !statuses) return 0;
  return events.filter((event) => {
    if (!ids.has(event.id) || (statuses.get(event.id) ?? 'saved') !== 'saved') return false;
    const left = daysLeftUntil(event.registrationDeadline);
    return left >= 0 && left <= 3;
  }).length;
}

export function ProfileMenu({ size = 36 }: { size?: number }) {
  const { state, setLanguage } = useStore();
  const { profile, email, signOut } = useSchoolAuth();
  const { ids, statuses } = useSavedEvents();
  const urgent = useUrgentCount(ids, statuses);
  const [theme, setTheme] = useThemeChoice();
  const t = TEXT[state.language];

  const name = profile?.name ?? state.profile?.name ?? '';
  const photo = state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile?.avatar_photo_path);
  const counts = { saved: 0, applied: 0, participated: 0 };
  for (const id of ids ?? []) counts[(statuses?.get(id) ?? 'saved') as keyof typeof counts] += 1;
  const role = profile?.role;
  const summary = [
    counts.saved && t.saved(counts.saved),
    counts.applied && t.applied(counts.applied),
    counts.participated && t.participated(counts.participated),
  ].filter(Boolean);
  const line = summary.join(' · ');
  const summaryLine = line.charAt(0).toLocaleUpperCase() + line.slice(1);

  const links: { href: string; label: string; icon: IconName }[] = [
    { href: '/profile', label: t.profile, icon: 'user' },
    ...(role === 'student' ? [{ href: '/dashboard', label: t.myPath, icon: 'compass' as const }] : []),
    ...(role === 'teacher' ? [{ href: '/school', label: NAV_TEXT[state.language].school, icon: 'school' as const }] : []),
    ...(canPropose(role) ? [{ href: '/publish', label: t.publish, icon: 'plus' as const }] : []),
    { href: '/settings', label: t.settings, icon: 'settings' },
  ];

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={urgent ? `${t.open}. ${t.urgent(urgent)}` : t.open}
        className="group flex shrink-0 items-center rounded-full p-[3px] outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
      >
        <span className="relative">
          <Avatar
            name={name}
            colorId={profile?.avatar_color}
            photoUrl={photo}
            size={size}
            className="ring-2 ring-surface-2 transition-shadow group-data-[state=open]:ring-brand"
          />
          {urgent > 0 && (
            <span
              aria-hidden
              className="absolute -right-0.5 -top-0.5 aj-pop flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-hot px-1 text-[12px] font-bold leading-none text-on-hot ring-2 ring-bg"
            >
              {urgent}
            </span>
          )}
        </span>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="aj-popover z-[70] w-[min(20rem,calc(100vw-24px))] origin-top-right rounded-[26px] bg-raised p-2"
        >
          {/* Кто я и что у меня в «Моих событиях». */}
          <div className="flex items-center gap-3 px-2 pb-3 pt-1.5">
            <Avatar name={name} colorId={profile?.avatar_color} photoUrl={photo} size={48} />
            <div className="min-w-0">
              <p className="truncate text-[17px] font-extrabold tracking-[-0.01em] text-ink">{name || email}</p>
              <p className="truncate text-sm text-ink-3">{profile?.grade ? t.grade(profile.grade) : email}</p>
            </div>
          </div>
          {(role === 'student' || role === 'teacher') && (
            <p className="mb-1 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-[13.5px] font-semibold text-ink-2">
              {summary.length ? summaryLine : t.nothingSaved}
            </p>
          )}
          {urgent > 0 && (
            <DropdownMenu.Item asChild className={`${itemClass} !text-hot data-[highlighted]:!bg-hot-soft`}>
              <Link href="/dashboard">
                <Icon name="clock" size={20} />
                <span className="text-sm leading-snug">{t.urgent(urgent)}</span>
              </Link>
            </DropdownMenu.Item>
          )}

          {links.map((link) => (
            <DropdownMenu.Item key={link.href} asChild className={itemClass}>
              <Link href={link.href}>
                <Icon name={link.icon} size={20} className="text-ink-3" />
                {link.label}
              </Link>
            </DropdownMenu.Item>
          ))}

          <DropdownMenu.Separator className="mx-3 my-1.5 h-px bg-line" />

          <MenuSwitch label={t.language} value={state.language} onChange={setLanguage} options={LANGUAGES.map((item) => ({ value: item.id, title: item.title, text: item.label }))} />
          <MenuSwitch<ThemeChoice>
            label={t.theme}
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'light', title: t.themes.light, icon: 'sun' },
              { value: 'dark', title: t.themes.dark, icon: 'moon' },
              { value: 'system', title: t.themes.system, icon: 'monitor' },
            ]}
          />

          <DropdownMenu.Separator className="mx-3 my-1.5 h-px bg-line" />

          <DropdownMenu.Item
            className={`${itemClass} !text-hot data-[highlighted]:!bg-hot-soft`}
            // signOut сам уводит на лендинг (useSchoolAuth).
            onSelect={() => void signOut()}
          >
            <Icon name="logout" size={20} />
            {t.signOut}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

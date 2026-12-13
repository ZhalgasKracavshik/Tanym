'use client';

/**
 * Профиль: витрина, а не форма.
 *
 * Без пустой обложки: сверху компактная шапка с аватаром, ролью и
 * действиями, под ней личные цифры, заполненность профиля, события по
 * статусам (переключатель), достижения и правая колонка с «О себе»,
 * интересами, соцсетями, связью с родителем и быстрыми ссылками.
 * Правка живёт на /profile/edit, настройки на /settings.
 *
 * Старые адреса (?tab=settings, ?tab=family) ведут в нужный раздел настроек:
 * на них ссылаются письма, которые уже ушли.
 */

import Link, { useRouter } from '@/lib/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CenterProfile } from '@/components/CenterProfile';
import { useStore } from '@/components/StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { usePublishedEvents, useSavedEvents, type SaveStatus } from '@/lib/supabase/events';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { ROLE_LABELS } from '@/lib/roles';
import { interestTitle, knowledgeLevelText } from '@/lib/profileFields';
import { parseSocialLinks, platformMeta, shortenUrl } from '@/lib/social';
import { LEVEL_TITLES, PLACE_TITLES } from '@/lib/portfolio';
import type { Dict } from '@/lib/i18n';
import type { SchoolEvent } from '@/lib/events';
import { Avatar } from '@/components/Avatar';
import { Icon, type IconName } from '@/components/Icon';
import { EventCard } from '@/components/EventCard';
import { ParentLinkCard } from '@/components/ParentLinkCard';
import { portfolioPoints, usePortfolio } from '@/components/Portfolio';
import { Skeleton } from '@/components/ui';

const T: Dict<{
  grade: (n: number) => string;
  edit: string;
  share: string;
  copied: string;
  steps: Record<SaveStatus, string>;
  achievements: string;
  points: string;
  myEvents: string;
  myPath: string;
  all: string;
  emptyEvents: string;
  emptyGroup: string;
  openAfisha: string;
  portfolio: string;
  addAchievement: string;
  emptyPortfolio: string;
  pending: string;
  about: string;
  interests: string;
  whereFind: string;
  change: string;
  noSocials: string;
  children: string;
  childrenHint: string;
  quick: string;
  settings: string;
  settingsHint: string;
  friends: string;
  notifications: string;
  publicProfile: string;
  completeness: string;
  completeHint: string;
  fill: Record<'photo' | 'bio' | 'interests' | 'socials' | 'grade' | 'level', string>;
  complete: string;
}> = {
  ru: {
    grade: (n) => `${n} класс`,
    edit: 'Редактировать',
    share: 'Ссылка на профиль',
    copied: 'Ссылка скопирована',
    steps: { saved: 'В планах', applied: 'Заявка подана', participated: 'Участие' },
    achievements: 'Достижения',
    points: 'баллов',
    myEvents: 'Мои события',
    myPath: 'Мой путь',
    all: 'Все',
    emptyEvents: 'Сохраняй олимпиады и конкурсы из афиши звёздочкой, они появятся здесь по статусам.',
    emptyGroup: 'В этом статусе пока пусто.',
    openAfisha: 'Открыть афишу',
    portfolio: 'Портфолио',
    addAchievement: 'Добавить',
    emptyPortfolio: 'Добавь диплом или грамоту: после проверки учителем они дадут баллы в рейтинге.',
    pending: 'на проверке',
    about: 'О себе',
    interests: 'Интересы',
    whereFind: 'Где найти',
    change: 'Изменить',
    noSocials: 'Добавь Telegram или Instagram, так проще собрать команду на хакатон.',
    children: 'Дети',
    childrenHint: 'Сохранённые события детей и сроки регистрации',
    quick: 'Быстрые ссылки',
    settings: 'Настройки',
    settingsHint: 'уведомления, тема, пароль',
    friends: 'Друзья',
    notifications: 'Уведомления',
    publicProfile: 'Как меня видят другие',
    completeness: 'Профиль заполнен',
    completeHint: 'Чем полнее профиль, тем точнее подборка событий.',
    fill: {
      photo: 'Фото',
      bio: 'О себе',
      interests: 'Интересы',
      socials: 'Соцсети',
      grade: 'Класс',
      level: 'Уровень подготовки',
    },
    complete: 'Профиль заполнен полностью.',
  },
  kk: {
    grade: (n) => `${n} сынып`,
    edit: 'Өңдеу',
    share: 'Профиль сілтемесі',
    copied: 'Сілтеме көшірілді',
    steps: { saved: 'Жоспарда', applied: 'Өтінім берілді', participated: 'Қатысу' },
    achievements: 'Жетістіктер',
    points: 'ұпай',
    myEvents: 'Менің іс-шараларым',
    myPath: 'Менің жолым',
    all: 'Барлығы',
    emptyEvents: 'Афишадан олимпиадалар мен байқауларды жұлдызшамен сақта, олар осында мәртебесі бойынша шығады.',
    emptyGroup: 'Бұл мәртебеде әзірге бос.',
    openAfisha: 'Афишаны ашу',
    portfolio: 'Портфолио',
    addAchievement: 'Қосу',
    emptyPortfolio: 'Диплом не мақтау қағазын қос: мұғалім тексергеннен кейін рейтингте ұпай береді.',
    pending: 'тексерілуде',
    about: 'Өзім туралы',
    interests: 'Қызығушылықтар',
    whereFind: 'Қайдан табуға болады',
    change: 'Өзгерту',
    noSocials: 'Telegram не Instagram қос, хакатонға команда жинау оңайырақ болады.',
    children: 'Балалар',
    childrenHint: 'Балалардың сақталған іс-шаралары мен тіркеу мерзімдері',
    quick: 'Жылдам сілтемелер',
    settings: 'Баптаулар',
    settingsHint: 'хабарламалар, тақырып, құпиясөз',
    friends: 'Достар',
    notifications: 'Хабарламалар',
    publicProfile: 'Мені басқалар қалай көреді',
    completeness: 'Профиль толтырылды',
    completeHint: 'Профиль толық болған сайын іс-шаралар іріктемесі дәлірек.',
    fill: {
      photo: 'Фото',
      bio: 'Өзім туралы',
      interests: 'Қызығушылықтар',
      socials: 'Әлеуметтік желілер',
      grade: 'Сынып',
      level: 'Дайындық деңгейі',
    },
    complete: 'Профиль толық толтырылған.',
  },
  en: {
    grade: (n) => `Grade ${n}`,
    edit: 'Edit profile',
    share: 'Profile link',
    copied: 'Link copied',
    steps: { saved: 'Planned', applied: 'Applied', participated: 'Took part' },
    achievements: 'Achievements',
    points: 'points',
    myEvents: 'My events',
    myPath: 'My path',
    all: 'All',
    emptyEvents: 'Star olympiads and contests in the listings and they will show up here by status.',
    emptyGroup: 'Nothing in this status yet.',
    openAfisha: 'Open listings',
    portfolio: 'Portfolio',
    addAchievement: 'Add',
    emptyPortfolio: 'Add a diploma or certificate: once a teacher checks it, it earns leaderboard points.',
    pending: 'in review',
    about: 'About me',
    interests: 'Interests',
    whereFind: 'Find me on',
    change: 'Edit',
    noSocials: 'Add Telegram or Instagram so it is easier to team up for a hackathon.',
    children: 'Children',
    childrenHint: 'Children’s saved events and sign-up deadlines',
    quick: 'Quick links',
    settings: 'Settings',
    settingsHint: 'notifications, theme, password',
    friends: 'Friends',
    notifications: 'Notifications',
    publicProfile: 'How others see me',
    completeness: 'Profile complete',
    completeHint: 'The fuller your profile, the better the event picks.',
    fill: {
      photo: 'Photo',
      bio: 'About me',
      interests: 'Interests',
      socials: 'Social links',
      grade: 'Grade',
      level: 'Skill level',
    },
    complete: 'Your profile is complete.',
  },
};

const STEPS: { id: SaveStatus; icon: IconName; tone: string }[] = [
  { id: 'saved', icon: 'star', tone: 'text-ink-900' },
  { id: 'applied', icon: 'check', tone: 'text-ok' },
  { id: 'participated', icon: 'trophy', tone: 'text-gold-ink' },
];

const box = 'rounded-[var(--radius-card)] border border-line bg-surface';

function ProfileView() {
  const router = useRouter();
  const tab = useSearchParams().get('tab');
  const { state } = useStore();
  const lang = state.language;
  const t = T[lang];
  const { profile, loading } = useSchoolAuth();
  const events = usePublishedEvents();
  const { ids: savedIds, statuses, toggle } = useSavedEvents();
  const portfolio = usePortfolio(profile?.role === 'student' ? profile.id : null);
  const [filter, setFilter] = useState<SaveStatus | 'all'>('all');
  const [copied, setCopied] = useState(false);

  // Старые ссылки из писем и закладок ведут в нужный раздел настроек.
  useEffect(() => {
    if (tab === 'settings') router.replace('/settings');
    else if (tab === 'family') router.replace('/settings/family');
  }, [tab, router]);

  if (loading || !profile) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (profile.role === 'center') return <CenterProfile />;

  const role = profile.role;
  const isParent = role === 'parent';
  const isStudent = role === 'student';
  const photo = state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile.avatar_photo_path);
  const level = knowledgeLevelText(profile.knowledge_level, lang);
  const subtitle = [ROLE_LABELS[role]?.[lang], isStudent && profile.grade ? t.grade(profile.grade) : null]
    .filter(Boolean)
    .join(' · ');
  const interests = (profile.interests ?? []).map((id) => interestTitle(id, lang)).filter(Boolean) as string[];
  const socials = parseSocialLinks(profile.social_links);

  const saved = (events ?? []).filter((event) => savedIds?.has(event.id));
  const statusOf = (event: SchoolEvent): SaveStatus => statuses?.get(event.id) ?? 'saved';
  const counts = Object.fromEntries(STEPS.map((step) => [step.id, saved.filter((e) => statusOf(e) === step.id).length])) as Record<
    SaveStatus,
    number
  >;
  const shown = saved
    .filter((event) => filter === 'all' || statusOf(event) === filter)
    .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline));

  const approved = (portfolio ?? []).filter((item) => item.status === 'approved');
  const points = portfolioPoints(portfolio);
  const recent = [...(portfolio ?? [])].sort((a, b) => b.happenedOn.localeCompare(a.happenedOn)).slice(0, 3);

  // Заполненность: только поля, которые реально влияют на подборку и поиск команды.
  const checks: { id: keyof (typeof t)['fill']; ok: boolean; href: string }[] = isParent
    ? [{ id: 'photo', ok: Boolean(photo), href: '/profile/edit#photo' }]
    : [
        { id: 'photo', ok: Boolean(photo), href: '/profile/edit#photo' },
        ...(isStudent ? [{ id: 'grade' as const, ok: Boolean(profile.grade), href: '/profile/edit#basics' }] : []),
        { id: 'interests', ok: (profile.interests ?? []).length > 0, href: '/profile/edit#interests' },
        { id: 'bio', ok: Boolean(profile.bio), href: '/profile/edit#basics' },
        ...(isStudent ? [{ id: 'level' as const, ok: Boolean(profile.knowledge_level), href: '/profile/edit#basics' }] : []),
        { id: 'socials', ok: socials.length > 0, href: '/profile/edit#contacts' },
      ];
  const done = checks.filter((item) => item.ok).length;
  const percent = Math.round((done / checks.length) * 100);
  const missing = checks.filter((item) => !item.ok);

  async function share() {
    const url = `${window.location.origin}/u/${profile!.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.open(url, '_blank', 'noopener');
    }
  }

  const stats: { label: string; value: string; icon: IconName; tone: string; href?: string }[] = isParent
    ? []
    : [
        ...STEPS.map((step) => ({
          label: t.steps[step.id],
          value: events === null ? '–' : String(counts[step.id]),
          icon: step.icon,
          tone: step.tone,
        })),
        ...(isStudent
          ? [
              {
                label: `${t.achievements} · ${points} ${t.points}`,
                value: portfolio === null ? '–' : String(approved.length),
                icon: 'medal' as IconName,
                tone: 'text-ink-900',
                href: '/achievements/my',
              },
            ]
          : []),
      ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
      {/* --- Шапка без обложки --- */}
      <section className={`${box} flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-6`}>
        <Avatar name={profile.name} colorId={profile.avatar_color} photoUrl={photo} size={80} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink-900 sm:text-[28px]">{profile.name}</h1>
          <p className="mt-0.5 text-sm text-ink-3">{subtitle}</p>
          {(level || interests.length > 0) && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {level && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-ink">
                  <Icon name="bolt" size={12} />
                  {level.title}
                </span>
              )}
              {interests.slice(0, 3).map((title) => (
                <span key={title} className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-2">
                  {title}
                </span>
              ))}
              {interests.length > 3 && <span className="px-1 py-1 text-xs text-ink-3">+{interests.length - 3}</span>}
            </div>
          )}
        </div>
        <div className="flex gap-2 sm:flex-col sm:items-stretch lg:flex-row">
          <Link
            href="/profile/edit"
            className="t-lift inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-marker px-4 text-sm font-semibold text-on-marker sm:flex-none"
          >
            <Icon name="pencil" size={15} />
            {t.edit}
          </Link>
          {!isParent && (
            <button
              type="button"
              onClick={() => void share()}
              className="t-lift inline-flex h-10 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-ink-900 shadow-[inset_0_0_0_1.5px_var(--line-2)] hover:bg-surface-2"
            >
              <Icon name={copied ? 'check' : 'link'} size={15} />
              <span className="hidden sm:inline">{copied ? t.copied : t.share}</span>
            </button>
          )}
        </div>
      </section>

      <div className="mt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-5">
        <div className="min-w-0 space-y-5">
          {stats.length > 0 && (
            <div className={`grid gap-2.5 ${stats.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
              {stats.map((item) => {
                const inner = (
                  <>
                    <div className="flex items-center justify-between">
                      <span className={`text-[26px] font-bold leading-none tabular-nums ${item.tone}`}>{item.value}</span>
                      <Icon name={item.icon} size={16} className="text-ink-3" />
                    </div>
                    <p className="mt-2 truncate text-xs text-ink-3 sm:text-[13px]">{item.label}</p>
                  </>
                );
                return item.href ? (
                  <Link key={item.label} href={item.href} className={`${box} t-lift block p-3.5 hover:border-ink-3/40 sm:p-4`}>
                    {inner}
                  </Link>
                ) : (
                  <div key={item.label} className={`${box} p-3.5 sm:p-4`}>
                    {inner}
                  </div>
                );
              })}
            </div>
          )}

          {!isParent && (
            <section className={`${box} p-4 sm:p-5`}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[17px] font-bold text-ink-900">{t.myEvents}</h2>
                <Link href="/dashboard" className="t-ul inline-flex items-center gap-1 text-sm font-semibold text-ink-900">
                  {t.myPath}
                  <Icon name="arrow-right" size={14} />
                </Link>
              </div>
              {saved.length > 0 && (
                <div role="tablist" className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1 pb-1">
                  {(['all', ...STEPS.map((s) => s.id)] as const).map((id) => {
                    const on = filter === id;
                    const n = id === 'all' ? saved.length : counts[id];
                    return (
                      <button
                        key={id}
                        role="tab"
                        aria-selected={on}
                        type="button"
                        onClick={() => setFilter(id)}
                        className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors ${
                          on ? 'bg-ink-900 text-bg' : 'bg-surface-2 text-ink-2 hover:text-ink-900'
                        }`}
                      >
                        {id === 'all' ? t.all : t.steps[id]}
                        <span className={`tabular-nums ${on ? 'opacity-70' : 'text-ink-3'}`}>{n}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {events === null ? (
                <Skeleton className="h-32 w-full" />
              ) : saved.length === 0 ? (
                <div className="rounded-xl bg-surface-2 px-4 py-5 text-sm text-ink-2">
                  {t.emptyEvents}{' '}
                  <Link href="/events" className="font-semibold text-ink-900 underline underline-offset-2">
                    {t.openAfisha}
                  </Link>
                </div>
              ) : shown.length === 0 ? (
                <p className="rounded-xl bg-surface-2 px-4 py-5 text-sm text-ink-3">{t.emptyGroup}</p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {shown.map((event) => (
                    <EventCard
                      key={event.id}
                      event={event}
                      lang={lang}
                      variant="row"
                      saved={savedIds ? savedIds.has(event.id) : null}
                      onToggleSave={() => void toggle(event.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {isStudent && (
            <section className={`${box} p-4 sm:p-5`}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-[17px] font-bold text-ink-900">{t.portfolio}</h2>
                <Link
                  href="/achievements/my"
                  className="t-lift inline-flex h-8 items-center gap-1 rounded-full bg-surface-2 px-3 text-[13px] font-semibold text-ink-900"
                >
                  <Icon name="plus" size={14} />
                  {t.addAchievement}
                </Link>
              </div>
              {portfolio === null ? (
                <Skeleton className="h-20 w-full" />
              ) : recent.length === 0 ? (
                <p className="rounded-xl bg-surface-2 px-4 py-5 text-sm text-ink-2">{t.emptyPortfolio}</p>
              ) : (
                <ul className="divide-y divide-line">
                  {recent.map((item) => (
                    <li key={item.id}>
                      <Link href={`/achievements/${item.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold-soft text-gold-ink">
                          <Icon name="medal" size={17} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink-900">{item.title}</span>
                          <span className="block truncate text-xs text-ink-3">
                            {LEVEL_TITLES[item.level][lang]} · {PLACE_TITLES[item.place][lang]}
                            {item.status === 'pending' ? ` · ${t.pending}` : ''}
                          </span>
                        </span>
                        {item.status === 'approved' && (
                          <span className="shrink-0 text-xs font-semibold tabular-nums text-ink-2">+{item.points}</span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {isParent && (
            <Link href="/family" className={`${box} t-lift flex items-center gap-3 p-4 hover:border-ink-3/40`}>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
                <Icon name="users" size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink-900">{t.children}</span>
                <span className="block text-sm text-ink-3">{t.childrenHint}</span>
              </span>
              <Icon name="chevron-right" size={18} className="text-ink-3" />
            </Link>
          )}
        </div>

        <aside className="mt-5 space-y-4 lg:mt-0">
          <section className={`${box} p-4`}>
            <div className="flex items-baseline justify-between">
              <h2 className="text-[15px] font-semibold text-ink-900">{t.completeness}</h2>
              <span className="text-sm font-bold tabular-nums text-ink-900">{percent}%</span>
            </div>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-marker transition-[width] duration-500" style={{ width: `${percent}%` }} />
            </div>
            {missing.length === 0 ? (
              <p className="mt-2.5 text-xs text-ink-3">{t.complete}</p>
            ) : (
              <>
                <p className="mt-2.5 text-xs text-ink-3">{t.completeHint}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {missing.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-2 px-2.5 py-1 text-xs font-medium text-ink-2 hover:border-ink-3 hover:text-ink-900"
                    >
                      <Icon name="plus" size={11} />
                      {t.fill[item.id]}
                    </Link>
                  ))}
                </div>
              </>
            )}
          </section>

          {profile.bio && !isParent && (
            <section className={`${box} p-4`}>
              <h2 className="text-[15px] font-semibold text-ink-900">{t.about}</h2>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-2 [overflow-wrap:anywhere]">{profile.bio}</p>
            </section>
          )}

          {interests.length > 0 && (
            <section className={`${box} p-4`}>
              <h2 className="text-[15px] font-semibold text-ink-900">{t.interests}</h2>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {interests.map((title) => (
                  <span key={title} className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-2">
                    {title}
                  </span>
                ))}
              </div>
            </section>
          )}

          {!isParent && (
            <section className={`${box} p-4`}>
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-ink-900">{t.whereFind}</h2>
                <Link href="/profile/edit#contacts" className="text-sm font-semibold text-ink-2 hover:text-ink-900">
                  {t.change}
                </Link>
              </div>
              {socials.length === 0 ? (
                <p className="mt-1.5 text-sm text-ink-3">{t.noSocials}</p>
              ) : (
                <ul className="mt-2.5 space-y-1">
                  {socials.map((link) => {
                    const meta = platformMeta(link.platform);
                    return (
                      <li key={link.platform}>
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="-mx-1.5 flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-surface-2"
                        >
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                            style={{ background: meta.color }}
                          >
                            <Icon name={meta.icon} size={16} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-ink-900">{meta.title}</span>
                            <span className="block truncate text-xs text-ink-3">{shortenUrl(link.url)}</span>
                          </span>
                          <Icon name="external" size={14} className="shrink-0 text-ink-3" />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {isStudent && <ParentLinkCard compact />}

          <nav aria-label={t.quick} className={`${box} p-1.5`}>
            {[
              ...(isStudent ? [{ href: `/u/${profile.id}`, icon: 'eye' as IconName, label: t.publicProfile }] : []),
              ...(!isParent ? [{ href: '/friends', icon: 'users' as IconName, label: t.friends }] : []),
              { href: '/settings/notifications', icon: 'bell' as IconName, label: t.notifications },
              { href: '/settings', icon: 'settings' as IconName, label: t.settings, hint: t.settingsHint },
            ].map((item) => (
              <Link key={item.href} href={item.href} className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-sm hover:bg-surface-2">
                <Icon name={item.icon} size={17} className="shrink-0 text-ink-3" />
                <span className="flex-1 font-semibold text-ink-900">{item.label}</span>
                {'hint' in item && item.hint && <span className="hidden truncate text-xs text-ink-3 xl:inline">{item.hint}</span>}
                <Icon name="chevron-right" size={15} className="shrink-0 text-ink-3" />
              </Link>
            ))}
          </nav>
        </aside>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6">
          <Skeleton className="h-32 w-full" />
        </div>
      }
    >
      <ProfileView />
    </Suspense>
  );
}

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
import { interestLabel, knowledgeLevelText } from '@/lib/profileFields';
import { parseSocialLinks, platformMeta, shortenUrl } from '@/lib/social';
import { LEVEL_TITLES, PLACE_TITLES } from '@/lib/portfolio';
import type { Dict } from '@/lib/i18n';
import { daysLeftUntil, deadlinesIcs, eventStatus, formatEventDate, kkUntil, type SchoolEvent } from '@/lib/events';
import { pluralEn, pluralRu } from '@/lib/plural';
import { Avatar } from '@/components/Avatar';
import { CityBackdrop } from '@/components/city/CityBackdrop';
import { Icon, type IconName } from '@/components/Icon';
import { NavPill } from '@/components/NavPill';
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
  rejected: string;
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
  nearest: string;
  nearestNone: string;
  days: (n: number) => string;
  until: (date: string) => string;
  calendarAll: string;
  goal: string;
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
    emptyEvents: 'Сохраняй олимпиады и конкурсы из афиши закладкой, они появятся здесь по статусам.',
    emptyGroup: 'В этом статусе пока пусто.',
    openAfisha: 'Открыть афишу',
    portfolio: 'Портфолио',
    addAchievement: 'Добавить',
    emptyPortfolio: 'Добавь грамоту, фото или ссылку на результат. После одобрения в твоём городе вырастет здание.',
    pending: 'на проверке',
    rejected: 'отклонено',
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
    nearest: 'Ближайший мой срок',
    nearestNone: 'Сохрани событие в афише, и здесь появится отсчёт до конца регистрации.',
    days: (n) => pluralRu(n, 'день', 'дня', 'дней'),
    until: (date) => `подать до ${date}`,
    calendarAll: 'Все сроки в календарь',
    goal: 'Цель',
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
    emptyEvents: 'Афишадан олимпиадалар мен байқауларды бетбелгімен сақта, олар осында мәртебесі бойынша шығады.',
    emptyGroup: 'Бұл мәртебеде әзірге бос.',
    openAfisha: 'Афишаны ашу',
    portfolio: 'Портфолио',
    addAchievement: 'Қосу',
    emptyPortfolio: 'Мақтау қағазын, фотосуретті немесе нәтижеге сілтемені тіркеңіз. Расталған соң қалаңызда ғимарат бой көтереді.',
    pending: 'тексерілуде',
    rejected: 'қабылданбады',
    about: 'Өзім туралы',
    interests: 'Қызығушылықтар',
    whereFind: 'Қайдан табуға болады',
    change: 'Өзгерту',
    noSocials: 'Telegram не Instagram қос, хакатонға команда жинау оңайырақ болады.',
    children: 'Балалар',
    childrenHint: 'Балалардың сақталған іс-шаралары мен тіркеу мерзімдері',
    quick: 'Жылдам сілтемелер',
    settings: 'Баптаулар',
    settingsHint: 'хабарламалар, тақырып, құпия сөз',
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
    nearest: 'Менің ең жақын мерзімім',
    nearestNone: 'Афишадан іс-шараны сақта, мұнда тіркеу аяқталғанға дейінгі кері санақ шығады.',
    days: () => 'күн',
    until: (date) => `${kkUntil(date)} тапсыру`,
    calendarAll: 'Барлық мерзімді күнтізбеге',
    goal: 'Мақсат',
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
    emptyEvents: 'Bookmark olympiads and contests in the listings and they will show up here by status.',
    emptyGroup: 'Nothing in this status yet.',
    openAfisha: 'Open listings',
    portfolio: 'Portfolio',
    addAchievement: 'Add',
    emptyPortfolio: 'Submit a certificate, photo or link to your results. A building in your city will grow after approval.',
    pending: 'in review',
    rejected: 'declined',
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
    nearest: 'My nearest deadline',
    nearestNone: 'Save an event in the listings and a countdown to its deadline appears here.',
    days: (n) => pluralEn(n, 'day', 'days'),
    until: (date) => `apply by ${date}`,
    calendarAll: 'All deadlines to calendar',
    goal: 'Goal',
  },
};

const STEPS: { id: SaveStatus; icon: IconName; tone: string }[] = [
  { id: 'saved', icon: 'bookmark', tone: 'text-ink-900' },
  { id: 'applied', icon: 'check', tone: 'text-ok' },
  { id: 'participated', icon: 'trophy', tone: 'text-gold-ink' },
];

/* Карточка — ступень поверхности, без рамки и тени (docs/design.md). */
const box = 'rounded-[var(--radius-card)] bg-surface';

function ProfileView() {
  const router = useRouter();
  const tab = useSearchParams().get('tab');
  const { state } = useStore();
  const lang = state.language;
  const t = T[lang];
  const { profile, loading, schoolClass } = useSchoolAuth();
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
      <div className="mx-auto max-w-[1360px] space-y-4 px-4 py-6 sm:px-6">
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
  const subtitle = [ROLE_LABELS[role]?.[lang], isStudent && profile.grade ? t.grade(profile.grade) : null, schoolClass?.name ?? null]
    .filter(Boolean)
    .join(' · ');
  const interests = (profile.interests ?? []).map((id) => interestLabel(id, lang));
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

  // Ближайший срок среди сохранённых, по которым ещё можно подать заявку.
  const upcoming = saved.filter((event) => {
    const status = eventStatus(event);
    return (status === 'open' || status === 'closing-soon') && statusOf(event) === 'saved';
  });
  const nearest = [...upcoming].sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline))[0] ?? null;
  const nearestDays = nearest ? Math.max(0, daysLeftUntil(nearest.registrationDeadline)) : 0;
  const goal = profile.target_label || profile.goal_custom || null;

  function downloadCalendar() {
    const ics = deadlinesIcs(upcoming, (id) => `${window.location.origin}/${lang === 'kk' ? 'kz' : lang}/events/${id}`);
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'altynjol-deadlines.ics';
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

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
                href: '/city',
              },
            ]
          : []),
      ];

  const chip = 'rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm';

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:py-10">
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* --- Карточка-визитка на фоне города --- */}
        <section className="relative isolate overflow-hidden rounded-[28px] p-6 text-white sm:p-8">
            <CityBackdrop />
          <div className="flex items-start gap-4">
            <Avatar name={profile.name} colorId={profile.avatar_color} photoUrl={photo} size={88} />
            <div className="ml-auto flex gap-2">
              {!isParent && (
                <button
                  type="button"
                  onClick={() => void share()}
                  aria-label={t.share}
                  className="t-lift inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-white/15 px-3 text-sm font-bold text-white backdrop-blur-sm hover:bg-white/25"
                >
                  <Icon name={copied ? 'check' : 'link'} size={15} />
                  <span className="hidden sm:inline">{copied ? t.copied : t.share}</span>
                </button>
              )}
              <Link
                href="/profile/edit"
                className="t-lift inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-white px-4 text-sm font-bold text-[#0b2733]"
              >
                <Icon name="pencil" size={15} />
                {t.edit}
              </Link>
            </div>
          </div>
          <h1 className="mt-5 break-words text-[34px] leading-none sm:text-[46px]">{profile.name}</h1>
          <p className="mt-2 text-[15px] font-medium text-white/85">{subtitle}</p>
          {(level || interests.length > 0 || goal) && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {goal && (
                <span className={chip}>
                  {t.goal}: {goal}
                </span>
              )}
              {level && <span className={chip}>{level.title}</span>}
              {interests.slice(0, 4).map((title) => (
                <span key={title} className={chip}>
                  {title}
                </span>
              ))}
              {interests.length > 4 && <span className="px-1 py-1 text-xs font-semibold text-white/80">+{interests.length - 4}</span>}
            </div>
          )}

          {/* Заполненность — прямо в визитке, а не отдельной карточкой */}
          <div className="mt-5">
            <div className="h-2 overflow-hidden rounded-full bg-white/25">
              <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${percent}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-white/85">
              <span className="font-semibold tabular-nums">
                {t.completeness} · {percent}%
              </span>
              {missing.map((item) => (
                <Link key={item.id} href={item.href} className="inline-flex items-center gap-1 font-semibold text-white underline-offset-2 hover:underline">
                  <Icon name="plus" size={12} />
                  {t.fill[item.id]}
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* --- Отсчёт до ближайшего своего срока --- */}
        {!isParent && (
          <section className={`rounded-[28px] bg-surface flex flex-col p-6 sm:p-8`}>
            <p className="text-[15px] font-bold text-ink-2">{t.nearest}</p>
            {events === null ? (
              <Skeleton className="mt-4 h-24 w-full" />
            ) : nearest ? (
              <>
                <p className="mt-2 flex items-baseline gap-2">
                  <span
                    className={`text-[88px] font-extrabold leading-none tracking-[-0.05em] tabular-nums ${
                      nearestDays <= 3 ? 'text-hot' : nearestDays <= 7 ? 'text-gold' : 'text-ink-900'
                    }`}
                  >
                    {nearestDays}
                  </span>
                  <span className="text-[20px] font-extrabold text-ink">{t.days(nearestDays)}</span>
                </p>
                <Link href={`/events/${nearest.id}`} className="mt-3 line-clamp-2 text-[20px] font-extrabold leading-[1.22] tracking-[-0.02em] text-ink-900 hover:underline">
                  {nearest.title}
                </Link>
                <p className="mt-1 text-sm text-ink-3">{t.until(formatEventDate(nearest.registrationDeadline, lang))}</p>
                <button
                  type="button"
                  onClick={downloadCalendar}
                  className="t-lift mt-auto inline-flex h-10 items-center justify-center gap-2 self-start rounded-[var(--radius-control)] bg-surface-2 px-4 text-sm font-bold text-ink-900 hover:bg-line-2 max-lg:mt-4"
                >
                  <Icon name="calendar" size={15} />
                  {t.calendarAll}
                </button>
              </>
            ) : (
              <>
                <p className="mt-3 text-sm leading-relaxed text-ink-2">{t.nearestNone}</p>
                <Link
                  href="/events"
                  className="t-lift mt-auto inline-flex h-10 items-center gap-2 self-start rounded-[var(--radius-control)] bg-marker px-4 text-sm font-bold text-on-marker max-lg:mt-4"
                >
                  {t.openAfisha}
                  <Icon name="arrow-right" size={15} />
                </Link>
              </>
            )}
          </section>
        )}
      </div>

      {stats.length > 0 && (
        <div className={`mt-4 grid gap-4 ${stats.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
          {stats.map((item) => {
            const inner = (
              <>
                <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-3">
                  <Icon name={item.icon} size={14} />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className={`mt-2 block text-[44px] font-extrabold leading-none tracking-[-0.03em] tabular-nums ${item.tone}`}>{item.value}</span>
              </>
            );
            return item.href ? (
              <Link key={item.label} href={item.href} prefetch={false} className={`${box} aj-card block p-5`}>
                {inner}
              </Link>
            ) : (
              <div key={item.label} className={`${box} p-5`}>
                {inner}
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-6">
        <div className="min-w-0 space-y-8">
          {/* События — прямо на холсте: карточки событий сами ступень поверхности. */}
          {!isParent && (
            <section className="pt-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 px-1">
                <h2 className="text-[24px] font-extrabold tracking-[-0.02em] text-ink">{t.myEvents}</h2>
                <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-2 hover:text-ink-900">
                  {t.myPath}
                  <Icon name="arrow-right" size={14} />
                </Link>
              </div>
              {saved.length > 0 && (
                <div role="tablist" className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
                  {(['all', ...STEPS.map((step) => step.id)] as const).map((id) => {
                    const on = filter === id;
                    const n = id === 'all' ? saved.length : counts[id];
                    return (
                      <button
                        key={id}
                        role="tab"
                        aria-selected={on}
                        type="button"
                        onClick={() => setFilter(id)}
                        className={`relative isolate inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-bold transition-colors ${
                          on ? 'text-on-marker' : 'bg-surface text-ink-2 hover:text-ink-900'
                        }`}
                      >
                        {on && <NavPill id="profile-filter" className="rounded-full" />}
                        {id === 'all' ? t.all : t.steps[id]}
                        <span className={`tabular-nums ${on ? 'opacity-60' : 'text-ink-3'}`}>{n}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {events === null ? (
                <Skeleton className="h-32 w-full" />
              ) : saved.length === 0 ? (
                <div className="rounded-[var(--radius-card)] bg-surface px-4 py-5 text-sm text-ink-2">
                  {t.emptyEvents}{' '}
                  <Link href="/events" className="font-semibold text-ink-900 underline underline-offset-2">
                    {t.openAfisha}
                  </Link>
                </div>
              ) : shown.length === 0 ? (
                <p className="rounded-[var(--radius-card)] bg-surface px-4 py-5 text-sm text-ink-3">{t.emptyGroup}</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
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
            <section className={`${box} p-5 sm:p-6`}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-ink">{t.portfolio}</h2>
                <Link
                  href="/city/submit"
                  prefetch={false}
                  className="t-lift inline-flex h-9 items-center gap-1 rounded-[var(--radius-control)] bg-surface-2 px-3 text-[13px] font-bold text-ink-900 hover:bg-line-2"
                >
                  <Icon name="plus" size={14} />
                  {t.addAchievement}
                </Link>
              </div>
              {portfolio === null ? (
                <Skeleton className="h-20 w-full" />
              ) : recent.length === 0 ? (
                <p className="rounded-[var(--radius-control)] bg-surface-2 px-4 py-5 text-sm text-ink-2">{t.emptyPortfolio}</p>
              ) : (
                <ul className="-mx-2">
                  {recent.map((item) => (
                    <li key={item.id}>
                      <Link href={`/city/submit#entry-${item.id}`} prefetch={false} className="flex items-center gap-3 rounded-[var(--radius-control)] p-2 hover:bg-surface-2">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-gold-soft text-gold-ink">
                          <Icon name="medal" size={18} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-ink-900">{item.title}</span>
                          <span className="block truncate text-xs text-ink-3">
                            {LEVEL_TITLES[item.level][lang]} · {PLACE_TITLES[item.place][lang]}
                            {item.status === 'pending' ? ` · ${t.pending}` : ''}
                            {item.status === 'rejected' ? ` · ${t.rejected}` : ''}
                          </span>
                        </span>
                        {item.status === 'approved' && (
                          <span className="shrink-0 text-xs font-bold tabular-nums text-ok">+{item.points}</span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {isParent && (
            <Link href="/family" className={`${box} t-lift flex items-center gap-3 p-4 hover:bg-surface-2`}>
              <span className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-surface-2 text-ink-900">
                <Icon name="users" size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-ink-900">{t.children}</span>
                <span className="block text-sm text-ink-3">{t.childrenHint}</span>
              </span>
              <Icon name="chevron-right" size={18} className="text-ink-3" />
            </Link>
          )}
        </div>

        <aside className="mt-3 space-y-3 lg:mt-0">
          {profile.bio && !isParent && (
            <section className={`${box} p-4`}>
              <h2 className="text-[13px] font-semibold text-ink-3">{t.about}</h2>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-900 [overflow-wrap:anywhere]">{profile.bio}</p>
            </section>
          )}

          {!isParent && (
            <section className={`${box} p-4`}>
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-ink-3">{t.whereFind}</h2>
                <Link href="/profile/edit#contacts" className="text-sm font-semibold text-ink-2 hover:text-ink-900">
                  {t.change}
                </Link>
              </div>
              {socials.length === 0 ? (
                <p className="mt-1.5 text-sm text-ink-2">{t.noSocials}</p>
              ) : (
                <ul className="mt-2 space-y-0.5">
                  {socials.map((link) => {
                    const meta = platformMeta(link.platform);
                    return (
                      <li key={link.platform}>
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="-mx-1.5 flex items-center gap-2.5 rounded-[var(--radius-control)] p-1.5 hover:bg-surface-2"
                        >
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[14px] text-white"
                            style={{ background: meta.color }}
                          >
                            <Icon name={meta.icon} size={16} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-ink-900">{meta.title}</span>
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
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2.5 text-sm hover:bg-surface-2"
              >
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
        <div className="mx-auto max-w-[1360px] space-y-4 px-4 py-6 sm:px-6">
          <Skeleton className="h-32 w-full" />
        </div>
      }
    >
      <ProfileView />
    </Suspense>
  );
}

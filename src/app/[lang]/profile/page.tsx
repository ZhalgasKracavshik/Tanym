'use client';

/**
 * Свой профиль: визитка, ближайший срок, события по статусам, портфолио.
 *
 * Правка живёт на /profile/edit, настройки на /settings: до обеих одно
 * нажатие из визитки. Старые адреса (?tab=settings, ?tab=family) ведут в
 * нужный раздел настроек, на них ссылаются уже отправленные письма.
 */

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { Avatar } from '@/components/Avatar';
import { CenterProfile } from '@/components/CenterProfile';
import { InviteSheet } from '@/components/friends/FriendParts';
import { Icon, type IconName } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { ParentLinkCard } from '@/components/ParentLinkCard';
import { portfolioPoints, usePortfolioState } from '@/components/Portfolio';
import { AboutCard, EventsByStatus, HERO_GLASS, HERO_SOLID, HeroTag, InterestsCard, ProfileCard, ProfileHero, SocialsCard } from '@/components/profile/ProfileParts';
import { useStore } from '@/components/StoreProvider';
import { Button, ButtonLink, EmptyState, MoreLink, Skeleton } from '@/components/ui';
import { toast } from '@/components/ui/Toast';
import { daysLeftUntil, deadlinesIcs, eventStatus, formatEventDate, kkUntil, type SchoolEvent } from '@/lib/events';
import type { Dict } from '@/lib/i18n';
import Link, { useLocale, useRouter } from '@/lib/navigation';
import { pluralEn, pluralRu } from '@/lib/plural';
import { LEVEL_TITLES, PLACE_TITLES, type PortfolioAchievement } from '@/lib/portfolio';
import { knowledgeLevelText } from '@/lib/profileFields';
import { ROLE_LABELS } from '@/lib/roles';
import { parseSocialLinks } from '@/lib/social';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { usePublishedEventsState, useSavedEvents } from '@/lib/supabase/events';
import { useFamily } from '@/lib/supabase/family';
import { useMySchool } from '@/lib/supabase/schools';
import { useSchoolAuth, type SchoolProfile } from '@/lib/supabase/useSchoolAuth';

type Gap = 'photo' | 'bio' | 'interests' | 'socials' | 'grade';

const TEXT: Dict<{
  title: string;
  grade: (n: number) => string;
  edit: string;
  preview: string;
  settings: string;
  notifications: string;
  photo: string;
  goal: string;
  level: (title: string) => string;
  share: string;
  filled: (percent: number) => string;
  gaps: Record<Gap, string>;
  nearest: string;
  nearestNone: string;
  days: (n: number) => string;
  today: string;
  until: (date: string) => string;
  calendar: (n: number) => string;
  calendarDone: string;
  events: string;
  path: string;
  eventsEmpty: string;
  eventsFail: string;
  portfolioFail: string;
  eventsEmptyText: string;
  toEvents: string;
  portfolio: string;
  points: (n: number) => string;
  addAward: string;
  portfolioEmpty: string;
  pending: string;
  rejected: string;
  city: string;
  about: string;
  aboutEmpty: string;
  change: string;
  socialsEmpty: string;
  children: string;
  childrenEmpty: string;
}> = {
  ru: {
    title: 'Профиль',
    grade: (n) => `${n} класс`,
    edit: 'Редактировать',
    preview: 'Как видят другие',
    settings: 'Настройки',
    notifications: 'Уведомления',
    photo: 'Сменить фото',
    goal: 'Цель',
    level: (title) => `Уровень: ${title.toLowerCase()}`,
    share: 'Поделиться',
    filled: (percent) => `Профиль заполнен на ${percent}%`,
    gaps: { photo: 'Фото', bio: 'О себе', interests: 'Интересы', socials: 'Соцсети', grade: 'Класс' },
    nearest: 'Ближайший срок',
    nearestNone: 'Сохранённое событие появится здесь с отсчётом до конца регистрации.',
    days: (n) => pluralRu(n, 'день', 'дня', 'дней'),
    today: 'сегодня',
    until: (date) => `Подать заявку до ${date}`,
    calendar: (n) => (n === 1 ? 'В календарь' : 'Все сроки в календарь'),
    calendarDone: 'Файл календаря готов, открой его',
    events: 'Мои события',
    path: 'Мой путь',
    eventsEmpty: 'Пока ничего не сохранено',
    eventsFail: 'Мои события не загрузились',
    portfolioFail: 'Достижения не загрузились',
    eventsEmptyText: 'Нажми на закладку у олимпиады или конкурса, и событие появится здесь вместе со сроком.',
    toEvents: 'Открыть афишу',
    portfolio: 'Портфолио',
    points: (n) => `${n} ${pluralRu(n, 'балл', 'балла', 'баллов')}`,
    addAward: 'Добавить достижение',
    portfolioEmpty: 'Грамота, фото или ссылка на результат. После проверки в твоём городе вырастет здание.',
    pending: 'на проверке',
    rejected: 'нужно исправить',
    city: 'Мой город',
    about: 'О себе',
    aboutEmpty: 'Пара слов о том, чем занимаешься: по ним проще найти команду.',
    change: 'Изменить',
    socialsEmpty: 'Telegram или Instagram, чтобы друзья могли написать.',
    children: 'Дети',
    childrenEmpty: 'Добавьте ребёнка по коду из его профиля, и здесь появятся его события и сроки.',
  },
  kk: {
    title: 'Профиль',
    grade: (n) => `${n}-сынып`,
    edit: 'Өңдеу',
    preview: 'Басқалар қалай көреді',
    settings: 'Баптаулар',
    notifications: 'Хабарламалар',
    photo: 'Фотоны ауыстыру',
    goal: 'Мақсат',
    level: (title) => `Деңгей: ${title.toLowerCase()}`,
    share: 'Бөлісу',
    filled: (percent) => `Профиль ${percent}% толтырылған`,
    gaps: { photo: 'Фото', bio: 'Өзім туралы', interests: 'Қызығушылықтар', socials: 'Әлеуметтік желілер', grade: 'Сынып' },
    nearest: 'Ең жақын мерзім',
    nearestNone: 'Сақталған іс-шара тіркеу аяқталғанша кері санақпен осында шығады.',
    days: () => 'күн',
    today: 'бүгін',
    until: (date) => `${kkUntil(date)} өтінім беру керек`,
    calendar: (n) => (n === 1 ? 'Күнтізбеге' : 'Барлық мерзімді күнтізбеге'),
    calendarDone: 'Күнтізбе файлы дайын, оны аш',
    events: 'Іс-шараларым',
    path: 'Менің жолым',
    eventsEmpty: 'Әзірге ештеңе сақталмаған',
    eventsFail: 'Іс-шараларым жүктелмеді',
    portfolioFail: 'Жетістіктер жүктелмеді',
    eventsEmptyText: 'Олимпиаданың не байқаудың жанындағы бетбелгіні бас, сонда ол мерзімімен бірге осында шығады.',
    toEvents: 'Афишаны ашу',
    portfolio: 'Портфолио',
    points: (n) => `${n} балл`,
    addAward: 'Жетістік қосу',
    portfolioEmpty: 'Мақтау қағазы, фото немесе нәтижеге сілтеме. Тексерілген соң қалаңда ғимарат бой көтереді.',
    pending: 'тексерілуде',
    rejected: 'түзету керек',
    city: 'Менің қалам',
    about: 'Өзім туралы',
    aboutEmpty: 'Немен айналысатының туралы бір-екі сөз: команда табу оңайырақ болады.',
    change: 'Өзгерту',
    socialsEmpty: 'Достарың жаза алуы үшін Telegram не Instagram.',
    children: 'Балалар',
    childrenEmpty: 'Баланы оның профиліндегі код арқылы қосыңыз, сонда іс-шаралары мен мерзімдері осында шығады.',
  },
  en: {
    title: 'Profile',
    grade: (n) => `Grade ${n}`,
    edit: 'Edit profile',
    preview: 'How others see me',
    settings: 'Settings',
    notifications: 'Notifications',
    photo: 'Change photo',
    goal: 'Goal',
    level: (title) => `Level: ${title.toLowerCase()}`,
    share: 'Share',
    filled: (percent) => `Your profile is ${percent}% complete`,
    gaps: { photo: 'Photo', bio: 'About', interests: 'Interests', socials: 'Social links', grade: 'Grade' },
    nearest: 'Nearest deadline',
    nearestNone: 'A saved event shows up here with a countdown to the end of registration.',
    days: (n) => pluralEn(n, 'day', 'days'),
    today: 'today',
    until: (date) => `Apply by ${date}`,
    calendar: (n) => (n === 1 ? 'Add to calendar' : 'All deadlines to calendar'),
    calendarDone: 'The calendar file is ready, open it',
    events: 'My events',
    path: 'My path',
    eventsEmpty: 'Nothing saved yet',
    eventsFail: 'My events did not load',
    portfolioFail: 'Achievements did not load',
    eventsEmptyText: 'Tap the bookmark on an olympiad or a contest and it appears here with its deadline.',
    toEvents: 'Open events',
    portfolio: 'Portfolio',
    points: (n) => `${n} ${pluralEn(n, 'point', 'points')}`,
    addAward: 'Add an achievement',
    portfolioEmpty: 'A certificate, a photo or a link to the result. Once checked, a building rises in your city.',
    pending: 'under review',
    rejected: 'needs a fix',
    city: 'My city',
    about: 'About me',
    aboutEmpty: 'A few words about what you do make it easier to find a team.',
    change: 'Edit',
    socialsEmpty: 'Telegram or Instagram so that friends can write to you.',
    children: 'Children',
    childrenEmpty: 'Add your child with the code from their profile to see their events and deadlines here.',
  },
};

export default function ProfilePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Profile />
    </Suspense>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:py-8">{children}</div>;
}

function Loading() {
  return (
    <Shell>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Skeleton className="h-[340px] rounded-[28px]" />
        <Skeleton className="h-[240px] rounded-[28px] lg:h-full" />
      </div>
      <Skeleton className="mt-6 h-64 rounded-[var(--radius-card)]" />
    </Shell>
  );
}

function Profile() {
  const router = useRouter();
  const tab = useSearchParams().get('tab');
  const { profile, loading } = useSchoolAuth();

  useEffect(() => {
    if (tab === 'settings') router.replace('/settings');
    else if (tab === 'family') router.replace('/settings/family');
  }, [tab, router]);

  if (loading || !profile) return <Loading />;
  if (profile.role === 'center') return <CenterProfile />;
  return profile.role === 'parent' ? <ParentProfile profile={profile} /> : <OwnProfile profile={profile} />;
}

/* ------------------------------------------------------------------ */
/*  Визитка                                                            */
/* ------------------------------------------------------------------ */

function OwnHero({ profile, details, gaps = [], total = 0, tags = [] }: { profile: SchoolProfile; details: (string | null)[]; gaps?: Gap[]; total?: number; tags?: string[] }) {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const [inviting, setInviting] = useState(false);
  const isStudent = profile.role === 'student';
  const code = isStudent ? profile.friend_code : null;
  const photo = state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile.avatar_photo_path);
  const percent = total ? Math.round(((total - gaps.length) / total) * 100) : 100;
  const anchors: Record<Gap, string> = { photo: 'photo', grade: 'basics', bio: 'basics', interests: 'interests', socials: 'contacts' };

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
        <span className="flex gap-2">
          {isStudent && <CornerLink href={`/u/${profile.id}`} icon="eye" label={t.preview} />}
          <CornerLink href="/settings" icon="settings" label={t.settings} />
        </span>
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
                href={`/profile/edit#${anchors[gap]}`}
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

/* ------------------------------------------------------------------ */
/*  Ученик, учитель, модератор                                         */
/* ------------------------------------------------------------------ */

function OwnProfile({ profile }: { profile: SchoolProfile }) {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const isStudent = profile.role === 'student';
  const { school } = useMySchool();
  const { events, error: eventsFailed, retry: retryEvents } = usePublishedEventsState();
  const { ids: savedIds, statuses, toggle, error: savesFailed, retry: retrySaves } = useSavedEvents();
  const failed = eventsFailed || savesFailed;

  const socials = parseSocialLinks(profile.social_links);
  const interests = profile.interests ?? [];
  const saved = (events ?? []).flatMap((event) => (savedIds?.has(event.id) ? [{ event, status: statuses?.get(event.id) ?? ('saved' as const) }] : []));
  const loadingEvents = events === null || savedIds === null;
  const upcoming = saved
    .filter(({ event, status }) => status === 'saved' && ['open', 'closing-soon'].includes(eventStatus(event)))
    .map(({ event }) => event)
    .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline));

  // Только поля, от которых зависят подборка событий и поиск команды.
  const fields: [Gap, boolean][] = [
    ['photo', Boolean(state.profile?.avatarPhotoUrl || profile.avatar_photo_path)],
    ...(isStudent ? ([['grade', Boolean(profile.grade)]] as [Gap, boolean][]) : []),
    ['interests', interests.length > 0],
    ['bio', Boolean(profile.bio)],
    ['socials', socials.length > 0],
  ];
  const goal = isStudent ? profile.target_label || profile.goal_custom : null;
  const level = isStudent ? knowledgeLevelText(profile.knowledge_level, lang) : null;
  const edit = (anchor: string) => (
    <MoreLink href={`/profile/edit#${anchor}`} className="-my-2">
      {t.change}
    </MoreLink>
  );

  return (
    <Shell>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <OwnHero
          profile={profile}
          details={[isStudent && profile.grade ? t.grade(profile.grade) : null, school?.name ?? null]}
          gaps={fields.flatMap(([gap, ok]) => (ok ? [] : [gap]))}
          total={fields.length}
          tags={[goal && `${t.goal}: ${goal}`, level && t.level(level.title)].filter((tag): tag is string => Boolean(tag))}
        />
        {failed ? (
          <LoadFailed
            title={t.eventsFail}
            onRetry={() => {
              if (eventsFailed) retryEvents();
              if (savesFailed) retrySaves();
            }}
          />
        ) : (
          <NearestCard loading={loadingEvents} upcoming={upcoming} />
        )}
      </div>

      <div className="mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8">
        <div className="min-w-0 space-y-8">
          {/* Не загрузилось: об этом уже сказано вверху, второй раз не повторяем. */}
          {!failed && (
            <section>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[26px]">{t.events}</h2>
                <MoreLink href="/dashboard">{t.path}</MoreLink>
              </div>
              {loadingEvents ? (
                <Skeleton className="h-32 rounded-[var(--radius-card)]" />
              ) : saved.length === 0 ? (
                <EmptyState icon="bookmark" title={t.eventsEmpty} description={t.eventsEmptyText} action={<ButtonLink href="/events">{t.toEvents}</ButtonLink>} />
              ) : (
                <EventsByStatus items={saved} mySaved={savedIds} onToggle={(id) => void toggle(id)} />
              )}
            </section>
          )}
          {isStudent && <PortfolioCard studentId={profile.id} />}
        </div>

        <aside className="mt-8 space-y-4 lg:mt-0">
          {profile.bio || (isStudent && profile.availability) ? (
            <AboutCard title={t.about} bio={profile.bio} teamTime={isStudent ? profile.availability : null} aside={edit('basics')} />
          ) : (
            <ProfileCard title={t.about} aside={edit('basics')}>
              <p className="mt-2 text-pretty text-[15px] leading-snug text-ink-2">{t.aboutEmpty}</p>
            </ProfileCard>
          )}
          {interests.length > 0 && <InterestsCard ids={interests} aside={edit('interests')} />}
          <SocialsCard links={socials} aside={edit('contacts')} empty={t.socialsEmpty} />
          {isStudent && <ParentLinkCard compact />}
        </aside>
      </div>
    </Shell>
  );
}

/** Отсчёт до своего ближайшего срока: самое важное после имени. */
function NearestCard({ loading, upcoming }: { loading: boolean; upcoming: SchoolEvent[] }) {
  const lang = useStore().state.language;
  const locale = useLocale();
  const t = TEXT[lang];
  const event = upcoming[0];
  const days = event ? Math.max(0, daysLeftUntil(event.registrationDeadline)) : 0;
  const tone = days <= 3 ? 'text-hot' : 'text-ink';

  function toCalendar() {
    const ics = deadlinesIcs(upcoming, (id) => `${window.location.origin}/${locale}/events/${id}`, lang);
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'altynjol.ics';
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(t.calendarDone, { icon: 'calendar' });
  }

  return (
    <section className="flex flex-col rounded-[28px] bg-surface p-5 sm:p-8">
      <h2 className="text-[17px] font-extrabold tracking-[-0.01em] text-ink">{t.nearest}</h2>
      {loading ? (
        <Skeleton className="mt-4 h-32 rounded-[18px]" />
      ) : event ? (
        <>
          <p className={`mt-3 flex items-baseline gap-2.5 font-extrabold ${tone}`}>
            <span className={`leading-[.9] tracking-[-0.05em] ${days === 0 ? 'text-[56px]' : 'text-[88px]'}`}>{days === 0 ? t.today : days}</span>
            {days > 0 && <span className="text-[22px] tracking-[-0.02em]">{t.days(days)}</span>}
          </p>
          <Link
            href={`/events/${event.id}`}
            className="tap mt-4 self-start rounded-lg text-[20px] font-extrabold leading-[1.22] tracking-[-0.02em] text-ink outline-none hover:text-brand-ink focus-visible:ring-2 focus-visible:ring-brand"
          >
            <span className="line-clamp-3 text-pretty">{event.title}</span>
          </Link>
          <p className="mt-1.5 text-[15px] text-ink-2">{t.until(formatEventDate(event.registrationDeadline, lang))}</p>
          {/* На телефоне те же события идут сразу под карточкой, второй раз их не показываем. */}
          {upcoming.length > 1 && (
            <ul className="-mx-2 mt-5 hidden lg:block">
              {upcoming.slice(1, 3).map((next) => {
                const left = Math.max(0, daysLeftUntil(next.registrationDeadline));
                return (
                  <li key={next.id}>
                    <Link
                      href={`/events/${next.id}`}
                      data-press
                      className="flex min-h-11 items-center gap-3 rounded-[14px] px-2 text-[15px] outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
                    >
                      <span className="w-20 shrink-0 font-extrabold text-ink">{left === 0 ? t.today : `${left} ${t.days(left)}`}</span>
                      <span className="min-w-0 flex-1 truncate font-medium text-ink-2">{next.title}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-auto pt-5">
            <Button variant="secondary" className="max-sm:w-full" onClick={toCalendar}>
              <Icon name="calendar" size={18} />
              {t.calendar(upcoming.length)}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-pretty text-[15px] leading-snug text-ink-2">{t.nearestNone}</p>
          <div className="mt-auto pt-5">
            <ButtonLink href="/events" variant="soft" className="max-sm:w-full">
              <Icon name="calendar" size={18} />
              {t.toEvents}
            </ButtonLink>
          </div>
        </>
      )}
    </section>
  );
}

const AWARD_LOOK: Record<PortfolioAchievement['status'], { icon: IconName; tile: string }> = {
  approved: { icon: 'medal', tile: 'bg-gold-soft text-gold-ink' },
  pending: { icon: 'clock', tile: 'bg-surface-2 text-ink-2' },
  rejected: { icon: 'alert', tile: 'bg-hot-soft text-hot' },
};

function PortfolioCard({ studentId }: { studentId: string }) {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const { items, failed, retry } = usePortfolioState(studentId);
  const points = portfolioPoints(items);
  // Сначала то, что просит внимания, потом свежие.
  const recent = [...(items ?? [])]
    .sort((a, b) => Number(b.status === 'rejected') - Number(a.status === 'rejected') || b.happenedOn.localeCompare(a.happenedOn))
    .slice(0, 4);
  const add = (
    <ButtonLink href="/city/submit" variant="soft">
      <Icon name="plus" size={18} />
      {t.addAward}
    </ButtonLink>
  );

  if (failed) return <LoadFailed title={t.portfolioFail} onRetry={retry} />;
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[26px]">
          {t.portfolio}
          {points > 0 && <span className="ml-2.5 text-[17px] font-bold tracking-normal text-gold-ink">{t.points(points)}</span>}
        </h2>
        <MoreLink href="/city">{t.city}</MoreLink>
      </div>
      {items === null ? (
        <Skeleton className="h-40 rounded-[var(--radius-card)]" />
      ) : recent.length === 0 ? (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-[var(--radius-card)] bg-surface p-5">
          <p className="min-w-0 flex-1 basis-64 text-pretty text-[15px] leading-snug text-ink-2">{t.portfolioEmpty}</p>
          {add}
        </div>
      ) : (
        <div className="rounded-[var(--radius-card)] bg-surface p-3">
          <ul>
            {recent.map((item) => {
              const look = AWARD_LOOK[item.status];
              const state = item.status === 'pending' ? t.pending : item.status === 'rejected' ? t.rejected : null;
              return (
                <li key={item.id}>
                  <Link
                    href={`/city/submit?view=history#entry-${item.id}`}
                    prefetch={false}
                    data-press
                    className="flex items-center gap-3.5 rounded-[18px] p-2 outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
                  >
                    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-[16px] ${look.tile}`}>
                      <Icon name={look.icon} size={22} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[15px] font-bold leading-snug text-ink">{item.title}</span>
                      <span className="mt-0.5 block truncate text-[13.5px] text-ink-3">
                        {[state, LEVEL_TITLES[item.level][lang], PLACE_TITLES[item.place][lang]].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {item.status === 'approved' && <span className="shrink-0 pr-1 text-[17px] font-extrabold text-gold-ink">+{item.points}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="p-2 pt-3">{add}</div>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Родитель                                                           */
/* ------------------------------------------------------------------ */

function ParentProfile({ profile }: { profile: SchoolProfile }) {
  const t = TEXT[useStore().state.language];
  const { members } = useFamily();
  const row = 'flex min-h-15 items-center gap-3.5 rounded-[18px] p-2 pr-3 outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand';
  const links: { href: string; icon: IconName; label: string }[] = [
    { href: '/settings/notifications', icon: 'bell', label: t.notifications },
    { href: '/settings', icon: 'settings', label: t.settings },
  ];
  return (
    <Shell>
      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <OwnHero profile={profile} details={[]} />
        <div className="space-y-4">
          <ProfileCard title={t.children}>
            {members === null ? (
              <Skeleton className="mt-3 h-16 rounded-[18px]" />
            ) : members.length === 0 ? (
              <>
                <p className="mt-2 text-pretty text-[15px] leading-snug text-ink-2">{t.childrenEmpty}</p>
                <ButtonLink href="/family?add=1" variant="soft" className="mt-4">
                  <Icon name="key" size={18} />
                  {t.children}
                </ButtonLink>
              </>
            ) : (
              <ul className="-mx-2 -mb-2 mt-2">
                {members.map((child) => (
                  <li key={child.id}>
                    <Link href="/family" data-press className={row}>
                      <Avatar name={child.name} colorId={child.avatarColor} size={48} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold text-ink">{child.name}</span>
                        {child.grade && <span className="block text-[13.5px] text-ink-3">{t.grade(child.grade)}</span>}
                      </span>
                      <Icon name="chevron-right" size={18} className="shrink-0 text-ink-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </ProfileCard>
          <nav aria-label={t.settings} className="rounded-[var(--radius-card)] bg-surface p-3">
            {links.map((link) => (
              <Link key={link.href} href={link.href} data-press className={row}>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-surface-2 text-ink">
                  <Icon name={link.icon} size={20} />
                </span>
                <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-ink">{link.label}</span>
                <Icon name="chevron-right" size={18} className="shrink-0 text-ink-3" />
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </Shell>
  );
}

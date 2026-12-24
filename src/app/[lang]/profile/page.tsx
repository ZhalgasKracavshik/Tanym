'use client';

/**
 * Свой профиль ученика: визитка, ближайший срок, события по статусам,
 * портфолио. У взрослых другие вопросы, поэтому и страница другая
 * (components/profile/AdultProfile).
 *
 * Правка живёт на /profile/edit, настройки на /settings: до обеих одно
 * нажатие из визитки. Старые адреса (?tab=settings, ?tab=family) ведут в
 * нужный раздел настроек, на них ссылаются уже отправленные письма.
 */

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { CenterProfile } from '@/components/CenterProfile';
import { Icon, type IconName } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { ParentLinkCard } from '@/components/ParentLinkCard';
import { portfolioPoints, usePortfolioState } from '@/components/Portfolio';
import { AdultProfile } from '@/components/profile/AdultProfile';
import { OwnHero, ProfileShell, type Gap } from '@/components/profile/OwnHero';
import { AboutCard, EventsByStatus, InterestsCard, ProfileCard, SocialsCard } from '@/components/profile/ProfileParts';
import { useStore } from '@/components/StoreProvider';
import { Button, ButtonLink, EmptyState, MoreLink, Skeleton } from '@/components/ui';
import { toast } from '@/components/ui/Toast';
import { daysLeftUntil, deadlinesIcs, eventStatus, formatEventDate, kkUntil, type SchoolEvent } from '@/lib/events';
import type { Dict } from '@/lib/i18n';
import Link, { useLocale, useRouter } from '@/lib/navigation';
import { pluralEn, pluralRu } from '@/lib/plural';
import { LEVEL_TITLES, PLACE_TITLES, type PortfolioAchievement } from '@/lib/portfolio';
import { knowledgeLevelText } from '@/lib/profileFields';
import { parseSocialLinks } from '@/lib/social';
import { usePublishedEventsState, useSavedEvents } from '@/lib/supabase/events';
import { useMySchool } from '@/lib/supabase/schools';
import { useSchoolAuth, type SchoolProfile } from '@/lib/supabase/useSchoolAuth';

const TEXT: Dict<{
  grade: (n: number) => string;
  goal: string;
  level: (title: string) => string;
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
}> = {
  ru: {
    grade: (n) => `${n} класс`,
    goal: 'Цель',
    level: (title) => `Уровень: ${title.toLowerCase()}`,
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
  },
  kk: {
    grade: (n) => `${n}-сынып`,
    goal: 'Мақсат',
    level: (title) => `Деңгей: ${title.toLowerCase()}`,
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
  },
  en: {
    grade: (n) => `Grade ${n}`,
    goal: 'Goal',
    level: (title) => `Level: ${title.toLowerCase()}`,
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
  },
};

export default function ProfilePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Profile />
    </Suspense>
  );
}

function Loading() {
  return (
    <ProfileShell>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Skeleton className="h-[340px] rounded-[28px]" />
        <Skeleton className="h-[240px] rounded-[28px] lg:h-full" />
      </div>
      <Skeleton className="mt-6 h-64 rounded-[var(--radius-card)]" />
    </ProfileShell>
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
  return profile.role === 'student' ? <StudentProfile profile={profile} /> : <AdultProfile profile={profile} />;
}

function StudentProfile({ profile }: { profile: SchoolProfile }) {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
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
    ['grade', Boolean(profile.grade)],
    ['interests', interests.length > 0],
    ['bio', Boolean(profile.bio)],
    ['socials', socials.length > 0],
  ];
  const goal = profile.target_label || profile.goal_custom;
  const level = knowledgeLevelText(profile.knowledge_level, lang);
  const edit = (anchor: string) => (
    <MoreLink href={`/profile/edit#${anchor}`} className="-my-2">
      {t.change}
    </MoreLink>
  );

  return (
    <ProfileShell>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <OwnHero
          profile={profile}
          details={[profile.grade ? t.grade(profile.grade) : null, school?.name ?? null]}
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
          <PortfolioCard studentId={profile.id} />
        </div>

        <aside className="mt-8 space-y-4 lg:mt-0">
          {profile.bio || profile.availability ? (
            <AboutCard title={t.about} bio={profile.bio} teamTime={profile.availability} aside={edit('basics')} />
          ) : (
            <ProfileCard title={t.about} aside={edit('basics')}>
              <p className="mt-2 text-pretty text-[15px] leading-snug text-ink-2">{t.aboutEmpty}</p>
            </ProfileCard>
          )}
          {interests.length > 0 && <InterestsCard ids={interests} aside={edit('interests')} />}
          <SocialsCard links={socials} aside={edit('contacts')} empty={t.socialsEmpty} />
          <ParentLinkCard compact />
        </aside>
      </div>
    </ProfileShell>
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

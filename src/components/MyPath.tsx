'use client';

/**
 * «Мой путь» — домашний экран ученика. У учителя своя главная, TeacherHome.
 *
 * Отвечает на один вопрос: «куда мне успеть?». Главный факт, ближайший
 * срок, стоит первым: картинка события, крупное число дней и одно действие.
 * Рядом живой 3D-город ученика, ниже мои события по статусам, подборка «для
 * тебя» и новое в афише. Справа неделя, календарь месяца и лента сроков.
 *
 * Защита от случайного нажатия: «Уже подано» стоит тихой кнопкой рядом с
 * «Подать заявку на сайте». По ней вопрос с понятными ответами, а после
 * «Да» ещё 8 секунд на «Отменить».
 */

import { dateFormat } from '@/lib/dateFormat';
import { SchoolPrompt } from '@/components/school/SchoolPrompt';
import { ConsentPrompt } from '@/components/school/ConsentPrompt';
import { TeacherNote, TeacherPicks, useTeacherPicks, type TeacherPick } from '@/components/school/TeacherPicks';
import Link from '@/lib/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { almatyDateIso } from '@/lib/date';
import {
  byKeyDate,
  daysLeftUntil,
  gradesLabel,
  isRunning,
  keyDate,
  type KeyDate,
  type SchoolEvent,
} from '@/lib/events';
import type { Dict, Language } from '@/lib/i18n';
import { pluralRu } from '@/lib/plural';
import type { AchievementStatus } from '@/lib/portfolio';
import { fitsGrade, rankEvents } from '@/lib/matching';
import { interestLabel } from '@/lib/profileFields';
import { normalizeSocialUrl } from '@/lib/social';
import { usePublishedEventsState, useSavedEvents, type SaveStatus } from '@/lib/supabase/events';
import { useMyCity } from '@/lib/supabase/myCity';
import { usePlans } from '@/lib/supabase/plans';
import { useEventResults } from '@/lib/supabase/results';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useLeaveToApply } from './AskApplied';
import { AskTookPart } from './AskTookPart';
import { DeadlineCalendar } from './DeadlineCalendar';
import { EventCard } from './EventCard';
import { EventCover } from './EventCover';
import { EventMini } from './EventMini';
import { BigDays, DaysCaption, HomeHeader, QuickTiles, SectionHead } from './HomeParts';
import { CityArt } from './city/CityArt';
import { TodayStep } from './EventPlan';
import { Icon, type IconName } from './Icon';
import { LoadFailed } from './LoadFailed';
import { MyCityCard } from './MyCityCard';
import { ResultReturned } from './ResultReturned';
import { Reveal, SuccessCheck } from './motion';
import { AnimatePresence, motion } from 'framer-motion';
import { ENTER } from '@/lib/motion-config';
import { celebrate } from '@/lib/celebrate';
import { glue } from '@/lib/typo';
import { useStore } from './StoreProvider';
import { Button, ButtonLink, EmptyState, Skeleton } from './ui';
import { Segmented } from './ui/Segmented';

const TEXT: Dict<{
  hello: (name: string) => string;
  nearest: string;
  nearestOpen: string;
  apply: string;
  save: string;
  already: string;
  confirmTitle: string;
  confirmText: string;
  yes: string;
  notYet: string;
  appliedTitle: (title: string) => string;
  appliedText: string;
  undo: (seconds: number) => string;
  next: (title: string, days: number) => string;
  noDeadlineTitle: string;
  noDeadlineText: string;
  openEvents: string;
  openEvent: string;
  weekTitle: string;
  week: (n: number) => string;
  /** Среди дат недели есть день самого события, а не только сроки. */
  weekDates: (n: number) => string;
  eventDay: string;
  weekEmpty: string;
  weekLater: (n: number) => string;
  myEvents: string;
  all: () => string;
  steps: Record<SaveStatus, string>;
  /** Короткие подписи: три вкладки с числами в ширину телефона. */
  tabs: Record<SaveStatus, string>;
  emptyColumn: Record<SaveStatus, string>;
  myEmptyTitle: string;
  myEmpty: string;
  /** Строка под списком: что будет дальше с событиями этой вкладки. */
  hints: Record<SaveStatus, string>;
  addResult: string;
  result: { pending: string; rejected: string };
  forYou: string;
  forYouSub: (grade: number | null, interests: string) => string;
  more: (n: number) => string;
  forYouEmpty: string;
  fresh: string;
  freshSub: (n: number) => string;
  quick: { events: string; archive: string; propose: string; parent: string };
  reminders: string;
  setup: string;
}> = {
  ru: {
    hello: (name) => `Сәлем, ${name}`,
    nearest: 'Ближайший срок',
    nearestOpen: 'Ближайший срок в афише',
    apply: 'Подать заявку на сайте',
    save: 'Сохранить себе',
    already: 'Уже подано',
    confirmTitle: 'Заявка уже отправлена организатору?',
    confirmText: 'Отметим «Заявка подана» и выключим напоминания по этому событию. Если это ошибка, всё можно отменить.',
    yes: 'Да, подана',
    notYet: 'Ещё нет',
    appliedTitle: (title) => `${title} теперь в разделе «Подана»`,
    appliedText: 'Напоминания по этому событию выключены',
    undo: (n) => `Отменить · ${n} с`,
    next: (title, days) => `Следующий срок ${days === 0 ? 'сегодня' : `через ${days} ${pluralRu(days, 'день', 'дня', 'дней')}`}: ${title}`,
    noDeadlineTitle: 'Сейчас нет открытых регистраций',
    noDeadlineText: 'Новые олимпиады и конкурсы появятся в афише. Сохраняй их, и сроки будут здесь.',
    openEvents: 'Открыть афишу',
    openEvent: 'Открыть событие',
    weekTitle: 'Эта неделя',
    week: (n) => `${pluralRu(n, 'регистрация закрывается', 'регистрации закрываются', 'регистраций закрываются')} на этой неделе`,
    weekDates: (n) => `${pluralRu(n, 'дата', 'даты', 'дат')} на этой неделе`,
    eventDay: 'день события',
    weekEmpty: 'Сроков нет, можно спокойно готовиться.',
    weekLater: (n) => `Ещё ${n} позже`,
    myEvents: 'Мои события',
    all: () => 'Вся афиша',
    steps: { saved: 'Сохранено', applied: 'Заявка подана', participated: 'Участие' },
    tabs: { saved: 'Сохранено', applied: 'Подана', participated: 'Участие' },
    emptyColumn: {
      saved: 'Сохраняй события из афиши закладкой',
      applied: 'Сюда попадёт событие, когда отметишь заявку',
      participated: 'Отмечай участие на странице события, так собирается портфолио',
    },
    myEmptyTitle: 'Здесь будут твои сроки',
    myEmpty: 'Сохрани олимпиаду или конкурс из афиши, и мы напомним о заявке за неделю и за день.',
    hints: {
      saved: 'Заявка подана? Отметь это, и напоминания по событию прекратятся.',
      applied: 'На следующий день после события спросим, было ли участие.',
      participated: 'Подтверждённый результат становится зданием в твоём городе.',
    },
    addResult: 'Добавить результат',
    result: { pending: 'Результат на проверке', rejected: 'Исправить результат' },
    forYou: 'Для тебя',
    forYouSub: (grade, interests) => [grade ? `${grade} класс` : null, interests].filter(Boolean).join(' · '),
    more: (n) => `Ещё ${n}`,
    forYouEmpty: 'Всё подходящее уже у тебя в списке.',
    fresh: 'Новое в афише',
    freshSub: (n) => `за неделю · ${n}`,
    quick: { events: 'Афиша', archive: 'Архив заданий', propose: 'Предложить событие', parent: 'Код для родителя' },
    reminders: 'Напоминания приходят на почту за неделю и за день до конца регистрации.',
    setup: 'Настроить',
  },
  kk: {
    hello: (name) => `Сәлем, ${name}`,
    nearest: 'Ең жақын мерзім',
    nearestOpen: 'Афишадағы ең жақын мерзім',
    apply: 'Сайтта өтінім беру',
    save: 'Өзіме сақтау',
    already: 'Өтінім бердім',
    confirmTitle: 'Өтінім ұйымдастырушыға жіберілді ме?',
    confirmText: '«Өтінім берілді» деп белгілеп, еске салғыштарды өшіреміз. Қателессең, болдырмауға болады.',
    yes: 'Иә, бердім',
    notYet: 'Әлі жоқ',
    appliedTitle: (title) => `${title} енді «Берілді» бөлімінде`,
    appliedText: 'Бұл іс-шара бойынша еске салғыштар өшірілді',
    undo: (n) => `Болдырмау · ${n} с`,
    next: (title, days) => `Келесі мерзім ${days === 0 ? 'бүгін' : `${days} күннен кейін`}: ${title}`,
    noDeadlineTitle: 'Қазір ашық тіркеу жоқ',
    noDeadlineText: 'Жаңа олимпиадалар мен байқаулар афишада пайда болады. Сақтап қой, мерзімдері осында болады.',
    openEvents: 'Афишаны ашу',
    openEvent: 'Іс-шараны ашу',
    weekTitle: 'Осы апта',
    week: () => 'тіркеу осы аптада жабылады',
    weekDates: () => 'маңызды күн осы аптада',
    eventDay: 'іс-шара күні',
    weekEmpty: 'Мерзім жоқ, асықпай дайындалуға болады.',
    weekLater: (n) => `Тағы ${n} кейінірек`,
    myEvents: 'Менің іс-шараларым',
    all: () => 'Бүкіл афиша',
    steps: { saved: 'Сақталды', applied: 'Өтінім берілді', participated: 'Қатысу' },
    tabs: { saved: 'Сақталды', applied: 'Берілді', participated: 'Қатысу' },
    emptyColumn: {
      saved: 'Афишадағы іс-шараларды бетбелгімен сақта',
      applied: 'Өтінімді белгілегенде іс-шара осында түседі',
      participated: 'Іс-шара бетінде қатысқаныңды белгіле, портфолио осылай жиналады',
    },
    myEmptyTitle: 'Мерзімдерің осында болады',
    myEmpty: 'Афишадан олимпиада не байқауды сақта, өтінім туралы бір апта және бір күн бұрын еске саламыз.',
    hints: {
      saved: 'Өтінім бердің бе? Белгіле, сонда еске салғыштар тоқтайды.',
      applied: 'Іс-шарадан кейінгі күні қатысқаныңды сұраймыз.',
      participated: 'Расталған нәтиже қалаңда ғимаратқа айналады.',
    },
    addResult: 'Нәтиже қосу',
    result: { pending: 'Нәтиже тексерілуде', rejected: 'Нәтижені түзету' },
    forYou: 'Саған',
    forYouSub: (grade, interests) => [grade ? `${grade}-сынып` : null, interests].filter(Boolean).join(' · '),
    more: (n) => `Тағы ${n}`,
    forYouEmpty: 'Саған сайдың бәрі тізімде.',
    fresh: 'Афишада жаңа',
    freshSub: (n) => `бір аптада · ${n}`,
    quick: { events: 'Афиша', archive: 'Тапсырмалар мұрағаты', propose: 'Іс-шара ұсыну', parent: 'Ата-анаға код' },
    reminders: 'Еске салулар поштаға тіркеу аяқталуына 7 күн және 1 күн қалғанда келеді.',
    setup: 'Баптау',
  },
  en: {
    hello: (name) => `Hi, ${name}`,
    nearest: 'Nearest deadline',
    nearestOpen: 'Nearest deadline in events',
    apply: 'Apply on the website',
    save: 'Save it',
    already: 'Already applied',
    confirmTitle: 'Have you already sent the application?',
    confirmText: 'We’ll mark it “Applied” and stop reminders for this event. Made a mistake? You can undo.',
    yes: 'Yes, applied',
    notYet: 'Not yet',
    appliedTitle: (title) => `${title} moved to “Applied”`,
    appliedText: 'Reminders for this event are off',
    undo: (n) => `Undo · ${n}s`,
    next: (title, days) => `Next deadline ${days === 0 ? 'today' : `in ${days} ${days === 1 ? 'day' : 'days'}`}: ${title}`,
    noDeadlineTitle: 'No open registrations right now',
    noDeadlineText: 'New olympiads and contests will show up in events. Save them and their deadlines will appear here.',
    openEvents: 'Open events',
    openEvent: 'Open the event',
    weekTitle: 'This week',
    week: (n) => `${n === 1 ? 'registration closes' : 'registrations close'} this week`,
    weekDates: (n) => `${n === 1 ? 'date' : 'dates'} this week`,
    eventDay: 'event day',
    weekEmpty: 'No deadlines, so there is time to prepare.',
    weekLater: (n) => `${n} more later`,
    myEvents: 'My events',
    all: () => 'All events',
    steps: { saved: 'Saved', applied: 'Applied', participated: 'Took part' },
    tabs: { saved: 'Saved', applied: 'Applied', participated: 'Took part' },
    emptyColumn: {
      saved: 'Save events from the list with the bookmark',
      applied: 'Events land here once you mark the application',
      participated: 'Events you took part in will be here',
    },
    myEmptyTitle: 'Your deadlines will live here',
    myEmpty: 'Save an olympiad or a contest and we will remind you about the application a week and a day before.',
    hints: {
      saved: 'Applied? Mark it and reminders for that event stop.',
      applied: 'The day after the event we’ll ask if you took part.',
      participated: 'A confirmed result becomes a building in your city.',
    },
    addResult: 'Add my result',
    result: { pending: 'Result under review', rejected: 'Fix my result' },
    forYou: 'For you',
    forYouSub: (grade, interests) => [grade ? `Grade ${grade}` : null, interests].filter(Boolean).join(' · '),
    more: (n) => `${n} more`,
    forYouEmpty: 'Everything that fits is already on your list.',
    fresh: 'New in events',
    freshSub: (n) => `this week · ${n}`,
    quick: { events: 'Events', archive: 'Task archive', propose: 'Suggest an event', parent: 'Code for a parent' },
    reminders: 'Reminders come by email a week and a day before registration closes.',
    setup: 'Settings',
  },
};

type T = (typeof TEXT)['ru'];

/** ГГГГ-ММ-ДД ± n дней, без часовых поясов. */
function shiftIso(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function MyPath() {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const { profile } = useSchoolAuth();
  const student = profile?.role === 'student';
  const { events, error: eventsFailed, retry: retryEvents } = usePublishedEventsState();
  const { ids: savedIds, statuses, toggle, setStatus, error: savesFailed, retry: retrySaves } = useSavedEvents();
  const plans = usePlans();
  const picks = useTeacherPicks(events);
  const { city, returned, settled: cityKnown, markSeen } = useMyCity();
  const today = almatyDateIso();

  /*
    Просьбы о школе и согласии стоят над главной карточкой. Пока не известно,
    нужны ли они, страница держит заглушку: иначе карточка уезжала вниз из-под
    пальца. Дольше полутора секунд их не ждём.
  */
  const [schoolKnown, setSchoolKnown] = useState(false);
  const [consentNeeded, setConsentNeeded] = useState<boolean | null>(null);
  const [waited, setWaited] = useState(false);
  const knowSchool = useCallback(() => setSchoolKnown(true), []);
  useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), 1500);
    return () => window.clearTimeout(timer);
  }, []);
  const failed = eventsFailed || savesFailed;
  const ready = events !== null && savedIds !== null && ((schoolKnown && consentNeeded !== null && picks !== null && cityKnown) || waited);

  const firstName = (profile?.name ?? '').split(' ')[0] || '';
  const grade = profile?.role === 'student' ? profile.grade : null;
  const interests = (profile?.interests ?? [])
    .map((id) => interestLabel(id, lang))
    .slice(0, 3)
    .join(', ')
    .toLocaleLowerCase();

  const all = useMemo(() => events ?? [], [events]);
  /*
    Событие, по которому только что нажали «Я подал заявку». Пока идут
    восемь секунд на «Отменить», плашка держится на нём: иначе статус
    applied сразу выбирал новым ближайшим следующее событие, плашка
    пересоздавалась и шаг с отменой никто не видел.
  */
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const saved = all.filter((event) => savedIds?.has(event.id));
  const statusOf = (event: SchoolEvent): SaveStatus => statuses?.get(event.id) ?? 'saved';
  const dateOf = (event: SchoolEvent) => keyDate(event, statusOf(event) !== 'saved');

  // Ближайший — среди сохранённых, по которым заявка ещё не подана; иначе — среди советов учителя; иначе — в афише.
  const pending = saved.filter((event) => isRunning(event) && statusOf(event) === 'saved').sort(byDeadline);
  const openAll = all.filter(isRunning).sort(byDeadline);
  const pinned = pinnedId ? all.find((event) => event.id === pinnedId) ?? null : null;
  const advised = (picks ?? []).map((pick) => pick.event).filter((event) => isRunning(event) && !savedIds?.has(event.id)).sort(byDeadline);
  const hero = pinned ?? pending[0] ?? advised[0] ?? openAll.find((event) => !savedIds?.has(event.id) && fitsGrade(event, grade)) ?? null;
  const heroPick = picks?.find((pick) => pick.eventId === hero?.id) ?? null;
  const heroSaved = !!hero && (hero.id === pinnedId || pending[0]?.id === hero.id);
  const heroNext = pending.find((event) => event.id !== hero?.id) ?? null;

  // Чего ждать: сроки неподанных заявок и дни событий, на которые заявка уже подана.
  const weekEnd = shiftIso(today, 6);
  const dates: OwnDate[] = saved
    .map((event) => ({ event, key: dateOf(event) }))
    .filter(({ key }) => key.ahead)
    .sort((a, b) => byKeyDate(a.key, b.key));
  const thisWeek = dates.filter(({ key }) => key.date <= weekEnd);

  // Сначала по интересам, потом общие, потом остальные: на первом входе обещали именно это.
  const forYou = rankEvents(all, grade, profile?.interests ?? []).filter(
    (event) => !savedIds?.has(event.id) && !picks?.some((pick) => pick.eventId === event.id),
  );
  const weekAgo = shiftIso(today, -7);
  const fresh = openAll
    .filter((event) => (event.createdAt ?? '').slice(0, 10) >= weekAgo)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));

  /*
    Над главной карточкой стоит не больше одной просьбы: согласие родителя, потом
    результат, который вернули, потом «Участие было?». Остальное ждёт под ней.
    Выросшее здание — новость, а не просьба: на телефоне оно встаёт первым.
  */
  const grown = Boolean(city?.grown.length);
  const ask = (
    <>
      <ResultReturned result={returned} onSeen={markSeen} className="mt-5" />
      {!returned && <AskTookPart events={saved} statusOf={statusOf} onYes={(id) => void setStatus(id, 'participated')} className="mt-5" />}
    </>
  );
  const askBelow = Boolean(consentNeeded) || grown;

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:py-10">
      <HomeHeader title={t.hello(firstName)} lang={lang} />

      <div hidden={!ready && !failed}>
        <SchoolPrompt onSettled={knowSchool} />
        <ConsentPrompt onSettled={setConsentNeeded} />
      </div>

      {failed ? (
        // Пустой список при сбое сети выглядел бы как «ничего не сохранено».
        <div className="mt-6">
          <LoadFailed
            onRetry={() => {
              if (eventsFailed) retryEvents();
              if (savesFailed) retrySaves();
            }}
          />
        </div>
      ) : !ready ? (
        <div className="mt-6 grid gap-5 lg:grid-cols-[1.55fr_1fr]">
          <Skeleton className="h-80 w-full !rounded-[28px]" />
          <Skeleton className="h-80 w-full !rounded-[28px]" />
        </div>
      ) : (
        <>
          {!askBelow && ask}
          <div className={`mt-6 grid grid-cols-1 gap-4 sm:gap-5 ${student ? 'lg:grid-cols-[1.55fr_1fr]' : ''}`}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={hero?.id ?? 'none'}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12, transition: { duration: 0.18 } }}
                transition={ENTER}
                className="min-w-0"
              >
                <DeadlineHero
                  event={hero}
                  saved={heroSaved}
                  pick={heroPick}
                  next={heroNext}
                  lang={lang}
                  t={t}
                  onSave={() => hero && void toggle(hero.id)}
                  onApplied={(id) => {
                    setPinnedId(id);
                    setStatus(id, 'applied');
                  }}
                  onUndo={(id) => {
                    setPinnedId(null);
                    setStatus(id, 'saved');
                  }}
                  onSettled={() => setPinnedId(null)}
                />
              </motion.div>
            </AnimatePresence>
            {/* Совет учителя важнее города, поэтому на телефоне он выше. На компьютере стоит под обеими карточками. */}
            <TeacherPicks
              picks={picks?.filter((pick) => pick !== heroPick) ?? null}
              lang={lang}
              className="max-lg:mb-5 max-lg:mt-6 lg:order-last lg:col-span-2 lg:mt-5"
            />
            {student && <MyCityCard lang={lang} city={city} settled={cityKnown} onSeen={markSeen} className={grown ? 'max-lg:order-first' : ''} />}
          </div>
          {askBelow && ask}

          {student && (
            <div className="mt-4 empty:hidden sm:mt-5">
              <TodayStep saved={saved} statusOf={statusOf} setStatus={setStatus} plans={plans} lang={lang} />
            </div>
          )}

          <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8">
            <div className="min-w-0 space-y-12">
              <MyEvents saved={saved} statusOf={statusOf} lang={lang} t={t} />

              <section>
                <SectionHead
                  title={t.forYou}
                  sub={t.forYouSub(grade, interests)}
                  link={
                    forYou.length > 3
                      ? {
                          href: '/events',
                          label: (
                            <>
                              <span className="sm:max-xl:hidden">{t.more(forYou.length - 3)}</span>
                              <span className="hidden sm:max-xl:inline">{forYou.length > 4 ? t.more(forYou.length - 4) : t.quick.events}</span>
                            </>
                          ),
                        }
                      : undefined
                  }
                />
                {forYou.length === 0 ? (
                  <p className="text-[15px] text-ink-3">{t.forYouEmpty}</p>
                ) : (
                  <div className="aj-rail -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 xl:grid-cols-3">
                    {/* Четвёртая карточка закрывает пустое место, когда они стоят по две в ряд. */}
                    {forYou.slice(0, 4).map((event, index) => (
                      <Reveal
                        key={event.id}
                        index={index}
                        className={`w-[270px] shrink-0 snap-start sm:w-auto ${index === 3 ? 'hidden sm:max-xl:block' : ''}`}
                      >
                        <EventCard
                          event={event}
                          lang={lang}
                          variant="card"
                          morph
                          saved={savedIds ? savedIds.has(event.id) : null}
                          onToggleSave={() => void toggle(event.id)}
                        />
                      </Reveal>
                    ))}
                  </div>
                )}
              </section>

              {fresh.length > 0 && (
                <section>
                  <SectionHead title={t.fresh} sub={t.freshSub(fresh.length)} link={{ href: '/events', label: t.quick.events }} />
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {fresh.slice(0, 4).map((event, index) => (
                      <Reveal key={event.id} index={index % 2}>
                        <EventMini event={event} lang={lang} />
                      </Reveal>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <aside className="space-y-4 lg:sticky lg:top-[92px]">
              <WeekCard dates={thisWeek} later={dates.length - thisWeek.length} lang={lang} t={t} today={today} />
              <div className="hidden lg:block">
                <DeadlineCalendar events={dates.map(({ event }) => event)} dateOf={dateOf} />
              </div>
              <QuickTiles
                items={[
                  { href: '/events', label: t.quick.events, icon: 'calendar' },
                  { href: '/archive', label: t.quick.archive, icon: 'folder' },
                  { href: '/events/new', label: t.quick.propose, icon: 'plus' },
                  { href: '/settings/family', label: t.quick.parent, icon: 'key' },
                ]}
              />
              <p className="flex gap-2.5 px-2 text-[13px] leading-relaxed text-ink-3">
                <Icon name="bell" size={16} className="mt-0.5 shrink-0" />
                <span>
                  {t.reminders}{' '}
                  <Link href="/settings/notifications" className="tap inline-block font-semibold text-brand-ink hover:underline">
                    {t.setup}
                  </Link>
                </span>
              </p>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

/** Дата, которую ученику важно помнить: срок заявки или день события. */
interface OwnDate {
  event: SchoolEvent;
  key: KeyDate;
}

function byDeadline(a: SchoolEvent, b: SchoolEvent) {
  return a.registrationDeadline.localeCompare(b.registrationDeadline);
}

/* ------------------------------------------------------------------ */
/*  Ближайший дедлайн                                                  */
/* ------------------------------------------------------------------ */

function DeadlineHero({
  event,
  saved,
  pick,
  next,
  lang,
  t,
  onSave,
  onApplied,
  onUndo,
  onSettled,
}: {
  event: SchoolEvent | null;
  saved: boolean;
  /** Это событие советует учитель. */
  pick: TeacherPick | null;
  next: SchoolEvent | null;
  lang: Language;
  t: T;
  onSave: () => void;
  onApplied: (id: string) => void;
  onUndo: (id: string) => void;
  /** Время на отмену вышло — плашка может перейти к следующему сроку. */
  onSettled: () => void;
}) {
  const [step, setStep] = useState<'idle' | 'confirm' | 'done'>('idle');
  const [left, setLeft] = useState(8);
  const leave = useLeaveToApply();
  // Через ref: новая стрелка onSettled на каждом рендере родителя не должна сбрасывать отсчёт.
  const settledRef = useRef(onSettled);
  useEffect(() => {
    settledRef.current = onSettled;
  });

  // Восемь секунд на «Отменить», потом плашка уступает место следующему сроку.
  useEffect(() => {
    if (step !== 'done') return;
    const timer = setTimeout(() => {
      if (left <= 1) {
        setStep('idle');
        settledRef.current();
      } else setLeft(left - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [step, left]);

  const shell = 'h-full overflow-hidden rounded-[28px] bg-surface';

  if (!event) {
    return (
      <section className={`${shell} grid sm:grid-cols-[1fr_44%]`}>
        <div className="flex flex-col items-start justify-center p-6 sm:p-8">
          <h2 className="font-display text-[26px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink">{t.noDeadlineTitle}</h2>
          <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink-2">{t.noDeadlineText}</p>
          <ButtonLink href="/events" className="mt-6">
            {t.openEvents}
            <Icon name="arrow-right" size={17} />
          </ButtonLink>
        </div>
        <CityArt shot="d02" className="order-first h-44 sm:order-none sm:h-full" />
      </section>
    );
  }

  const url = event.registrationUrl ? normalizeSocialUrl(event.registrationUrl) : null;
  const meta = [event.organizer, event.online ? null : event.location, gradesLabel(event.grades, lang === 'en' ? 'gr.' : lang === 'kk' ? 'сын' : 'кл')]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className={`${shell} grid sm:grid-cols-[1fr_42%]`}>
      <div className="flex min-w-0 flex-col p-5 sm:p-8">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14, transition: { duration: 0.14 } }}
            transition={ENTER}
            className="flex flex-1 flex-col"
          >
            {step === 'done' ? (
              <>
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-ok-soft text-ok">
                  <SuccessCheck size={28} />
                </span>
                <h2 className="mt-5 text-[22px] font-extrabold leading-[1.2] tracking-[-0.02em] text-ink sm:text-[26px]">{t.appliedTitle(event.title)}</h2>
                <p className="mt-2 text-[15px] text-ink-2">{t.appliedText}</p>
                <div className="mt-6">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      onUndo(event.id);
                      setStep('idle');
                    }}
                  >
                    <Icon name="undo" size={16} />
                    {t.undo(left)}
                  </Button>
                </div>
                {next && <p className="mt-auto pt-5 text-sm text-ink-3">{t.next(next.title, daysLeftUntil(next.registrationDeadline))}</p>}
              </>
            ) : step === 'confirm' ? (
              <>
                <h2 className="text-[22px] font-extrabold leading-[1.2] tracking-[-0.02em] text-ink sm:text-[26px]">{t.confirmTitle}</h2>
                <p className="mt-2 text-[15px] font-semibold text-ink-2">{event.title}</p>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{t.confirmText}</p>
                <div className="mt-6 flex flex-wrap gap-2.5 max-sm:*:grow">
                  <Button
                    size="lg"
                    onClick={(click) => {
                      void celebrate(click.currentTarget);
                      onApplied(event.id);
                      setLeft(8);
                      setStep('done');
                    }}
                  >
                    <Icon name="check" size={18} />
                    {t.yes}
                  </Button>
                  <Button size="lg" variant="secondary" onClick={() => setStep('idle')}>
                    {t.notYet}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <DaysCaption deadline={event.registrationDeadline}>{saved || pick ? t.nearest : t.nearestOpen}</DaysCaption>
                <BigDays deadline={event.registrationDeadline} lang={lang} />
                <h2 className="mt-6">
                  <Link href={`/events/${event.id}`} className="block rounded-[10px] text-[20px] font-extrabold leading-[1.22] tracking-[-0.02em] text-ink outline-none hover:text-brand-ink focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-4 focus-visible:ring-offset-surface sm:text-[22px]">
                    {glue(event.title)}
                  </Link>
                </h2>
                {meta && <p className="mt-1.5 text-[15px] text-ink-2">{meta}</p>}
                {pick && <TeacherNote pick={pick} lang={lang} className="mt-3 text-[15px]" />}

                <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-6 max-sm:*:grow">
                  <ButtonLink href={url ?? `/events/${event.id}`} external={Boolean(url)} onClick={url ? () => leave(event) : undefined} size="lg">
                    {url ? t.apply : t.openEvent}
                    <Icon name={url ? 'external' : 'arrow-right'} size={17} />
                  </ButtonLink>
                  {saved ? (
                    <Button size="lg" variant="ghost" onClick={() => setStep('confirm')} className="!px-4">
                      <Icon name="check" size={17} />
                      {t.already}
                    </Button>
                  ) : (
                    <Button size="lg" variant="secondary" onClick={onSave}>
                      <Icon name="bookmark" size={17} />
                      {t.save}
                    </Button>
                  )}
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <Link href={`/events/${event.id}`} tabIndex={-1} aria-hidden className="aj-card order-first block p-2.5 pb-0 hover:!translate-y-0 hover:!shadow-none sm:order-none sm:p-3 sm:pl-0">
        <EventCover event={event} className="h-44 rounded-[20px] sm:h-full" />
      </Link>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Неделя                                                             */
/* ------------------------------------------------------------------ */

function WeekCard({ dates, later, lang, t, today }: { dates: OwnDate[]; later: number; lang: Language; t: T; today: string }) {
  const days = Array.from({ length: 7 }, (_, i) => shiftIso(today, i));
  const fmtDay = dateFormat(lang, { weekday: 'short', timeZone: 'UTC' });
  const weekday = (iso: string) => fmtDay.format(new Date(`${iso}T00:00:00Z`)).replace('.', '');
  return (
    <section className="flex flex-col rounded-[var(--radius-card)] bg-surface p-5">
      {dates.length > 0 ? (
        <div className="flex items-center gap-3">
          <span className="font-display text-[44px] font-extrabold leading-none tracking-[-0.04em] text-ink">{dates.length}</span>
          <h2 className="text-[15px] font-semibold leading-snug text-ink-2">{(dates.some(({ key }) => key.kind === 'start') ? t.weekDates : t.week)(dates.length)}</h2>
        </div>
      ) : (
        <div>
          <h2 className="text-[17px] font-bold text-ink">{t.weekTitle}</h2>
          <p className="mt-0.5 text-[15px] text-ink-3">{t.weekEmpty}</p>
        </div>
      )}

      {/* Полоска из 7 дней: цвет дня — срочность срока, бирюзовый — день события, сегодня обведено. */}
      <div className="mt-4 grid grid-cols-7 gap-1">
        {days.map((day, index) => {
          const own = dates.filter(({ key }) => key.date === day);
          const has = own.length > 0;
          const due = own.some(({ key }) => key.kind === 'deadline');
          const tone = due ? (index <= 3 ? 'bg-hot-soft text-hot' : 'bg-gold-soft text-gold-ink') : has ? 'bg-brand-soft text-brand-ink' : index === 0 ? 'bg-surface-2 text-ink' : 'text-ink-3';
          return (
            <div key={day} className={`flex flex-col items-center rounded-[14px] pb-1.5 pt-2 ${tone}`}>
              <span className="text-[12px] capitalize">{weekday(day)}</span>
              <span className={`text-[15px] ${has || index === 0 ? 'font-bold' : 'font-medium'}`}>{Number(day.slice(8))}</span>
              <span className={`mt-1 h-1 w-1 rounded-full ${has ? 'bg-current' : 'bg-transparent'}`} />
            </div>
          );
        })}
      </div>

      {dates.length > 0 && (
        <ul className="-mx-2 mt-3">
          {dates.slice(0, 4).map(({ event, key: { kind, date } }) => (
            <li key={event.id}>
              <Link
                href={`/events/${event.id}`}
                data-press
                className="flex min-h-11 items-center gap-2.5 rounded-[14px] px-2 text-[15px] outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand"
              >
                <span className={`w-12 shrink-0 text-[14px] font-bold capitalize ${kind === 'start' ? 'text-brand-ink' : days.indexOf(date) <= 3 ? 'text-hot' : 'text-gold-ink'}`}>
                  {weekday(date)}, {Number(date.slice(8))}
                </span>
                <span className="min-w-0 flex-1 py-1.5">
                  <span className="block truncate font-medium leading-snug text-ink">{event.title}</span>
                  {kind === 'start' && <span className="block text-[13px] leading-snug text-ink-3">{t.eventDay}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {later > 0 && <p className="mt-3 text-[14px] text-ink-3">{t.weekLater(later)}</p>}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Мои события: колонки на ПК, вкладки на телефоне                    */
/* ------------------------------------------------------------------ */

const STEPS: { id: SaveStatus; icon: IconName; tone: string }[] = [
  { id: 'saved', icon: 'bookmark', tone: 'text-brand-ink' },
  { id: 'applied', icon: 'check', tone: 'text-ok' },
  { id: 'participated', icon: 'trophy', tone: 'text-gold-ink' },
];

function MyEvents({
  saved,
  statusOf,
  lang,
  t,
}: {
  saved: SchoolEvent[];
  statusOf: (event: SchoolEvent) => SaveStatus;
  lang: Language;
  t: T;
}) {
  const [tab, setTab] = useState<SaveStatus>('saved');
  const columns = STEPS.map((step) => ({
    ...step,
    list: saved.filter((event) => statusOf(event) === step.id).sort((a, b) => byKeyDate(keyDate(a, step.id !== 'saved'), keyDate(b, step.id !== 'saved'))),
  }));
  const finished = (event: SchoolEvent) => statusOf(event) === 'participated' && keyDate(event, true).days < 0;
  const resultOf = useEventResults(saved.some(finished));

  if (saved.length === 0) {
    return (
      <section>
        <SectionHead title={t.myEvents} />
        <EmptyState
          icon="bookmark"
          title={t.myEmptyTitle}
          description={t.myEmpty}
          action={
            <ButtonLink href="/events">
              {t.openEvents}
              <Icon name="arrow-right" size={18} />
            </ButtonLink>
          }
        />
      </section>
    );
  }

  return (
    <section className="@container">
      <SectionHead title={t.myEvents} link={{ href: '/events', label: t.all() }} />
      <Segmented
        tabs
        fill
        size="sm"
        label={t.myEvents}
        value={tab}
        onChange={setTab}
        options={columns.map((column) => ({ value: column.id, label: t.tabs[column.id], count: column.list.length }))}
        className="mb-3 @min-[820px]:hidden"
      />
      <div className="grid grid-cols-1 gap-4 @min-[820px]:grid-cols-3">
        {columns.map((column) => (
          <div key={column.id} className={`min-w-0 rounded-[var(--radius-card)] bg-surface p-3 @min-[820px]:block ${tab === column.id ? 'aj-rise block' : 'hidden'}`}>
            <p className={`hidden items-center gap-1.5 px-2 pb-3 pt-1.5 text-[15px] font-bold @min-[820px]:flex ${column.tone}`}>
              <Icon name={column.icon} size={17} />
              {t.steps[column.id]}
              <span className="font-semibold text-ink-3">{column.list.length}</span>
            </p>
            {column.list.length === 0 ? (
              <p className="px-2 py-2 text-[14px] leading-relaxed text-ink-3 @min-[820px]:pt-0">{t.emptyColumn[column.id]}</p>
            ) : (
              <ul className="grid grid-cols-1 gap-1 @min-[560px]:grid-cols-2 @min-[820px]:grid-cols-1">
                {column.list.map((event) => (
                  <motion.li key={event.id} layout="position" transition={ENTER} className="min-w-0">
                    <EventMini event={event} lang={lang} status={column.id} flat />
                    {resultOf && finished(event) && <ResultLink event={event} result={resultOf(event)} t={t} />}
                  </motion.li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      {/* На телефоне подсказка про открытую вкладку, в три колонки хватает первой. Под пустым списком свой текст. */}
      {columns.map(({ id, list }) => (
        <p
          key={id}
          className={`mt-3 gap-2 text-[14px] leading-snug text-ink-3 ${tab === id && list.length > 0 ? 'flex' : 'hidden'} ${id === 'saved' && list.length > 0 ? '@min-[820px]:flex' : '@min-[820px]:hidden'}`}
        >
          <Icon name="info" size={17} className="mt-px shrink-0" />
          {t.hints[id]}
        </p>
      ))}
    </section>
  );
}

/** Следующий шаг после участия. Подтверждённый результат уже стоит в городе, напоминать о нём незачем. */
function ResultLink({ event, result, t }: { event: SchoolEvent; result: { id: string; status: AchievementStatus } | null; t: T }) {
  if (result?.status === 'approved') return null;
  return (
    <Link
      href={!result ? `/city/submit?event=${event.id}` : result.status === 'rejected' ? `/city/submit?fix=${result.id}` : `/city/submit?view=history#entry-${result.id}`}
      data-press
      className="-mt-1.5 ml-[88px] inline-flex min-h-10 items-center gap-1.5 rounded-[12px] text-[14px] font-bold text-brand-ink outline-none focus-visible:ring-2 focus-visible:ring-brand pointer-coarse:min-h-11"
    >
      <Icon name={!result ? 'trophy' : result.status === 'pending' ? 'clock' : 'edit'} size={17} />
      {result ? t.result[result.status] : t.addResult}
    </Link>
  );
}

'use client';

/**
 * «Мой путь» — домашний экран ученика (и учителя) на пилоте.
 *
 * Отвечает на один вопрос: «куда мне успеть?». Главный факт, ближайший
 * срок, стоит первым: картинка события, крупное число дней и одно действие.
 * Рядом живой 3D-город ученика, ниже мои события по статусам, подборка «для
 * тебя» и новое в афише. Справа неделя, календарь месяца и лента сроков.
 *
 * Защита от случайного нажатия: «Я подал(а)» — не большая кнопка рядом с
 * «Подать заявку», а тихая ссылка «Уже подала? Отметить». По ней — вопрос
 * с понятными ответами, а после «Да» ещё 8 секунд на «Отменить».
 */

import { dateFormat } from '@/lib/dateFormat';
import { SchoolPrompt } from '@/components/school/SchoolPrompt';
import { ConsentPrompt } from '@/components/school/ConsentPrompt';
import { TeacherPicks } from '@/components/school/TeacherPicks';
import Link from '@/lib/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { almatyDateIso } from '@/lib/date';
import {
  EVENT_KIND,
  daysLeftUntil,
  eventStatus,
  formatEventDate,
  formatShortDate,
  gradesLabel,
  kkUntil,
  type SchoolEvent,
} from '@/lib/events';
import type { Dict, Language } from '@/lib/i18n';
import { pluralRu } from '@/lib/plural';
import { INTERESTS } from '@/lib/profileFields';
import { normalizeSocialUrl } from '@/lib/social';
import { usePublishedEvents, useSavedEvents, type SaveStatus } from '@/lib/supabase/events';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { canPropose } from '@/lib/roles';
import { DaysChip, EventCard } from './EventCard';
import { EventCover } from './EventCover';
import { CityArt } from './city/CityArt';
import { Icon, type IconName } from './Icon';
import { MyCityCard } from './MyCityCard';
import { Reveal, SuccessCheck } from './motion';
import { AnimatePresence, motion } from 'framer-motion';
import { ENTER } from '@/lib/motion-config';
import { celebrate } from '@/lib/celebrate';
import { useStore } from './StoreProvider';
import { Button, ButtonLink, EmptyState, IconButton, MoreLink, Skeleton } from './ui';
import { Segmented } from './ui/Segmented';

const TEXT: Dict<{
  hello: (name: string) => string;
  nearest: string;
  nearestOpen: string;
  until: (date: string) => string;
  daysWord: (n: number) => string;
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
  weekTitle: string;
  week: (n: number) => string;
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
  hint: string;
  forYou: string;
  forYouSub: (grade: number | null, interests: string) => string;
  more: (n: number) => string;
  forYouEmpty: string;
  fresh: string;
  freshSub: (n: number) => string;
  calendar: string;
  timeline: string;
  timelineEmpty: string;
  quick: { events: string; archive: string; propose: string; parent: string };
  reminders: string;
  setup: string;
  prev: string;
  nextMonth: string;
  weekdays: string[];
}> = {
  ru: {
    hello: (name) => `Сәлем, ${name}`,
    nearest: 'Ближайший дедлайн',
    nearestOpen: 'Ближайший дедлайн в афише',
    until: (date) => `до ${date}`,
    daysWord: (n) => pluralRu(n, 'день', 'дня', 'дней'),
    apply: 'Подать заявку на сайте',
    save: 'Сохранить себе',
    already: 'Уже подано',
    confirmTitle: 'Заявка уже отправлена организатору?',
    confirmText: 'Отметим «Заявка подана» и выключим напоминания по этому событию. Если ошибка — можно отменить.',
    yes: 'Да, подана',
    notYet: 'Ещё нет',
    appliedTitle: (title) => `${title} — в разделе «Подана»`,
    appliedText: 'Напоминания по этому событию выключены',
    undo: (n) => `Отменить · ${n} с`,
    next: (title, days) => `Следующий: ${title} — через ${days} ${pluralRu(days, 'день', 'дня', 'дней')}`,
    noDeadlineTitle: 'Сейчас нет открытых регистраций',
    noDeadlineText: 'Новые олимпиады и конкурсы появятся в афише — сохраняй их, и сроки будут здесь.',
    openEvents: 'Открыть афишу',
    weekTitle: 'Эта неделя',
    week: (n) => `${pluralRu(n, 'регистрация закрывается', 'регистрации закрываются', 'регистраций закрываются')} на этой неделе`,
    weekEmpty: 'Сроков нет, можно спокойно готовиться.',
    weekLater: (n) => `Ещё ${n} — позже`,
    myEvents: 'Мои события',
    all: () => 'Вся афиша',
    steps: { saved: 'Сохранено', applied: 'Заявка подана', participated: 'Участие' },
    tabs: { saved: 'Сохранено', applied: 'Подана', participated: 'Участие' },
    emptyColumn: {
      saved: 'Сохраняй события из афиши закладкой',
      applied: 'Сюда попадёт событие, когда отметишь заявку',
      participated: 'Отмечай участие на странице события — так собирается портфолио',
    },
    myEmptyTitle: 'Здесь будут твои сроки',
    myEmpty: 'Сохрани олимпиаду или конкурс из афиши, и мы напомним о заявке за неделю и за день.',
    hint: 'Заявка подана? Отметь — и напоминания по событию прекратятся.',
    forYou: 'Для тебя',
    forYouSub: (grade, interests) => [grade ? `${grade} класс` : null, interests].filter(Boolean).join(' · '),
    more: (n) => `Ещё ${n}`,
    forYouEmpty: 'Всё подходящее уже у тебя в списке.',
    fresh: 'Новое в афише',
    freshSub: (n) => `за неделю · ${n}`,
    calendar: 'Календарь сроков',
    timeline: 'По порядку',
    timelineEmpty: 'Сохранённых сроков пока нет.',
    quick: { events: 'Афиша', archive: 'Архив заданий', propose: 'Предложить событие', parent: 'Код для родителя' },
    reminders: 'Напоминания на почту — за 7 дней и за 1 день до конца регистрации.',
    setup: 'Настроить',
    prev: 'Предыдущий месяц',
    nextMonth: 'Следующий месяц',
    weekdays: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  },
  kk: {
    hello: (name) => `Сәлем, ${name}`,
    nearest: 'Ең жақын мерзім',
    nearestOpen: 'Афишадағы ең жақын мерзім',
    until: (date) => kkUntil(date),
    daysWord: () => 'күн',
    apply: 'Сайтта өтінім беру',
    save: 'Өзіме сақтау',
    already: 'Өтінім бердім',
    confirmTitle: 'Өтінім ұйымдастырушыға жіберілді ме?',
    confirmText: '«Өтінім берілді» деп белгілеп, еске салғыштарды өшіреміз. Қателессеңіз — болдырмауға болады.',
    yes: 'Иә, бердім',
    notYet: 'Әлі жоқ',
    appliedTitle: (title) => `${title} — «Берілді» бөлімінде`,
    appliedText: 'Бұл іс-шара бойынша еске салғыштар өшірілді',
    undo: (n) => `Болдырмау · ${n} с`,
    next: (title, days) => `Келесі: ${title} — ${days} күннен кейін`,
    noDeadlineTitle: 'Қазір ашық тіркеу жоқ',
    noDeadlineText: 'Жаңа олимпиадалар афишада пайда болады — сақтаңыз, мерзімдері осында болады.',
    openEvents: 'Афишаны ашу',
    weekTitle: 'Осы апта',
    week: () => 'тіркеу осы аптада жабылады',
    weekEmpty: 'Мерзім жоқ, асықпай дайындалуға болады.',
    weekLater: (n) => `Тағы ${n} — кейінірек`,
    myEvents: 'Менің іс-шараларым',
    all: () => 'Бүкіл афиша',
    steps: { saved: 'Сақталды', applied: 'Өтінім берілді', participated: 'Қатысу' },
    tabs: { saved: 'Сақталды', applied: 'Берілді', participated: 'Қатысу' },
    emptyColumn: {
      saved: 'Афишадан бетбелгімен сақтаңыз',
      applied: 'Өтінімді белгілегенде іс-шара осында түседі',
      participated: 'Қатысқан іс-шараларыңыз осында болады',
    },
    myEmptyTitle: 'Мерзімдерің осында болады',
    myEmpty: 'Афишадан олимпиада не байқауды сақта, өтінім туралы бір апта және бір күн бұрын еске саламыз.',
    hint: 'Өтінім бердіңіз бе? Белгілеңіз — еске салғыштар тоқтайды.',
    forYou: 'Саған',
    forYouSub: (grade, interests) => [grade ? `${grade}-сынып` : null, interests].filter(Boolean).join(' · '),
    more: (n) => `Тағы ${n}`,
    forYouEmpty: 'Саған сайдың бәрі тізімде.',
    fresh: 'Афишада жаңа',
    freshSub: (n) => `бір аптада · ${n}`,
    calendar: 'Мерзімдер күнтізбесі',
    timeline: 'Ретімен',
    timelineEmpty: 'Сақталған мерзімдер әзірге жоқ.',
    quick: { events: 'Афиша', archive: 'Тапсырмалар мұрағаты', propose: 'Іс-шара ұсыну', parent: 'Ата-анаға код' },
    reminders: 'Поштаға еске салу — тіркеу аяқталуына 7 күн және 1 күн қалғанда.',
    setup: 'Баптау',
    prev: 'Алдыңғы ай',
    nextMonth: 'Келесі ай',
    weekdays: ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сн', 'Жс'],
  },
  en: {
    hello: (name) => `Hi, ${name}`,
    nearest: 'Nearest deadline',
    nearestOpen: 'Nearest deadline in events',
    until: (date) => `by ${date}`,
    daysWord: (n) => (n === 1 ? 'day' : 'days'),
    apply: 'Apply on the website',
    save: 'Save it',
    already: 'Already applied',
    confirmTitle: 'Have you already sent the application?',
    confirmText: 'We’ll mark it “Applied” and stop reminders for this event. Made a mistake? You can undo.',
    yes: 'Yes, applied',
    notYet: 'Not yet',
    appliedTitle: (title) => `${title} — moved to “Applied”`,
    appliedText: 'Reminders for this event are off',
    undo: (n) => `Undo · ${n}s`,
    next: (title, days) => `Next: ${title} — in ${days} ${days === 1 ? 'day' : 'days'}`,
    noDeadlineTitle: 'No open registrations right now',
    noDeadlineText: 'New olympiads and contests will show up in events — save them and their deadlines will appear here.',
    openEvents: 'Open events',
    weekTitle: 'This week',
    week: (n) => `${n === 1 ? 'registration closes' : 'registrations close'} this week`,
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
    hint: 'Applied? Mark it and reminders for that event stop.',
    forYou: 'For you',
    forYouSub: (grade, interests) => [grade ? `Grade ${grade}` : null, interests].filter(Boolean).join(' · '),
    more: (n) => `${n} more`,
    forYouEmpty: 'Everything that fits is already on your list.',
    fresh: 'New in events',
    freshSub: (n) => `this week · ${n}`,
    calendar: 'Deadline calendar',
    timeline: 'In order',
    timelineEmpty: 'No saved deadlines yet.',
    quick: { events: 'Events', archive: 'Task archive', propose: 'Suggest an event', parent: 'Code for a parent' },
    reminders: 'Email reminders — 7 days and 1 day before registration closes.',
    setup: 'Settings',
    prev: 'Previous month',
    nextMonth: 'Next month',
    weekdays: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  },
};

type T = (typeof TEXT)['ru'];

const running = (event: SchoolEvent) => {
  const status = eventStatus(event);
  return status === 'open' || status === 'closing-soon';
};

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
  const events = usePublishedEvents();
  const { ids: savedIds, statuses, toggle, setStatus } = useSavedEvents();
  const today = almatyDateIso();

  const firstName = (profile?.name ?? '').split(' ')[0] || '';
  const grade = profile?.role === 'student' ? profile.grade : null;
  const interests = (profile?.interests ?? [])
    .map((id) => INTERESTS.find((item) => item.id === id)?.title)
    .filter(Boolean)
    .slice(0, 3)
    .join(', ')
    .toLocaleLowerCase();

  const dateLine = dateFormat(lang, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Almaty',
  }).format(new Date());

  const student = profile?.role === 'student';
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

  // Ближайший — среди сохранённых, по которым заявка ещё не подана; иначе — в афише.
  const pending = saved.filter((event) => running(event) && statusOf(event) === 'saved').sort(byDeadline);
  const openAll = all.filter(running).sort(byDeadline);
  const pinned = pinnedId ? all.find((event) => event.id === pinnedId) ?? null : null;
  const hero = pinned ?? pending[0] ?? openAll.find((event) => !savedIds?.has(event.id)) ?? null;
  const heroSaved = !!hero && (hero.id === pinnedId || pending[0]?.id === hero.id);
  const heroNext = pending.find((event) => event.id !== hero?.id) ?? null;

  // Неделя: сохранённые сроки на 7 дней вперёд.
  const weekEnd = shiftIso(today, 6);
  const mineRunning = saved.filter(running).sort(byDeadline);
  const thisWeek = mineRunning.filter((event) => event.registrationDeadline <= weekEnd);

  const fitsGrade = (event: SchoolEvent) =>
    !grade || event.grades.length === 0 || event.grades.includes(grade as SchoolEvent['grades'][number]);
  const forYou = openAll.filter((event) => !savedIds?.has(event.id) && fitsGrade(event));
  const weekAgo = shiftIso(today, -7);
  const fresh = openAll
    .filter((event) => (event.createdAt ?? '').slice(0, 10) >= weekAgo)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:py-10">
      <header>
        <h1 className="text-[36px] leading-none text-ink sm:text-[52px]">{t.hello(firstName)}</h1>
        <p className="mt-2.5 text-[15px] text-ink-3 first-letter:uppercase">{dateLine}</p>
      </header>

      <SchoolPrompt />
      <ConsentPrompt />

      {events === null ? (
        <div className="mt-6 grid gap-5 lg:grid-cols-[1.55fr_1fr]">
          <Skeleton className="h-80 w-full !rounded-[28px]" />
          <Skeleton className="h-80 w-full !rounded-[28px]" />
        </div>
      ) : (
        <>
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
            {student && <MyCityCard lang={lang} />}
          </div>

          <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8">
            <div className="min-w-0 space-y-12">
              <TeacherPicks events={all} lang={lang} />

              <MyEvents saved={saved} statusOf={statusOf} lang={lang} t={t} />

              <section>
                <SectionHead
                  title={t.forYou}
                  sub={t.forYouSub(grade, interests)}
                  link={forYou.length > 3 ? { href: '/events', label: t.more(forYou.length - 3) } : undefined}
                />
                {forYou.length === 0 ? (
                  <p className="text-[15px] text-ink-3">{t.forYouEmpty}</p>
                ) : (
                  <div className="aj-rail -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 xl:grid-cols-3">
                    {forYou.slice(0, 3).map((event, index) => (
                      <Reveal key={event.id} index={index} className="w-[270px] shrink-0 snap-start sm:w-auto">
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
                        <MiniRow event={event} lang={lang} />
                      </Reveal>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <aside className="space-y-4 lg:sticky lg:top-[92px]">
              <WeekCard events={thisWeek} later={mineRunning.length - thisWeek.length} lang={lang} t={t} today={today} statusOf={statusOf} />
              <div className="hidden lg:block">
                <MonthCalendar events={mineRunning} lang={lang} t={t} today={today} />
              </div>
              <QuickActions t={t} role={profile?.role} />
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

function byDeadline(a: SchoolEvent, b: SchoolEvent) {
  return a.registrationDeadline.localeCompare(b.registrationDeadline);
}

function SectionHead({ title, sub, link }: { title: string; sub?: string; link?: { href: string; label: string } }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="min-w-0 text-[22px] font-extrabold tracking-[-0.02em] text-ink sm:text-[26px]">
        {title}
        {sub && <span className="mt-1 block text-[15px] font-medium tracking-normal text-ink-3 sm:ml-2.5 sm:mt-0 sm:inline">{sub}</span>}
      </h2>
      {link && <MoreLink href={link.href}>{link.label}</MoreLink>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Ближайший дедлайн                                                  */
/* ------------------------------------------------------------------ */

function DeadlineHero({
  event,
  saved,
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

  const days = daysLeftUntil(event.registrationDeadline);
  const url = event.registrationUrl ? normalizeSocialUrl(event.registrationUrl) : null;
  const meta = [event.organizer, event.online ? null : event.location, gradesLabel(event.grades, lang === 'en' ? 'gr.' : 'кл')]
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
                <div className="mt-6 flex flex-wrap gap-2.5">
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
                <p className="flex items-center gap-2.5 text-[15px] font-bold text-ink-2">
                  <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${days <= 3 ? 't-live-dot bg-hot' : 'bg-gold'}`} />
                  {saved ? t.nearest : t.nearestOpen}
                </p>
                <div className="mt-4 flex items-end gap-3">
                  <span className={`font-display text-[88px] font-extrabold leading-[0.8] tracking-[-0.05em] sm:text-[112px] ${days <= 3 ? 'text-hot' : 'text-ink'}`}>{days}</span>
                  <span className="pb-0.5">
                    <span className="block text-[20px] font-extrabold leading-tight text-ink">{t.daysWord(days)}</span>
                    <span className="block text-[15px] text-ink-3">{t.until(formatEventDate(event.registrationDeadline, lang))}</span>
                  </span>
                </div>
                <Link href={`/events/${event.id}`} className="mt-6 block text-[20px] font-extrabold leading-[1.22] tracking-[-0.02em] text-ink outline-none hover:text-brand-ink focus-visible:underline sm:text-[22px]">
                  {event.title}
                </Link>
                {meta && <p className="mt-1.5 text-[15px] text-ink-2">{meta}</p>}

                <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-6">
                  <ButtonLink href={url ?? `/events/${event.id}`} external={Boolean(url)} size="lg">
                    {url ? t.apply : t.openEvents}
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

function WeekCard({
  events,
  later,
  lang,
  t,
  today,
  statusOf,
}: {
  events: SchoolEvent[];
  later: number;
  lang: Language;
  t: T;
  today: string;
  statusOf: (event: SchoolEvent) => SaveStatus;
}) {
  const days = Array.from({ length: 7 }, (_, i) => shiftIso(today, i));
  const fmtDay = dateFormat(lang, { weekday: 'short', timeZone: 'UTC' });
  const weekday = (iso: string) => fmtDay.format(new Date(`${iso}T00:00:00Z`)).replace('.', '');
  return (
    <section className="flex flex-col rounded-[var(--radius-card)] bg-surface p-5">
      {events.length > 0 ? (
        <div className="flex items-center gap-3">
          <span className="font-display text-[44px] font-extrabold leading-none tracking-[-0.04em] text-ink">{events.length}</span>
          <h2 className="text-[15px] font-semibold leading-snug text-ink-2">{t.week(events.length)}</h2>
        </div>
      ) : (
        <div>
          <h2 className="text-[17px] font-bold text-ink">{t.weekTitle}</h2>
          <p className="mt-0.5 text-[15px] text-ink-3">{t.weekEmpty}</p>
        </div>
      )}

      {/* Полоска из 7 дней: цвет дня — срочность, сегодня обведено. */}
      <div className="mt-4 grid grid-cols-7 gap-1">
        {days.map((day, index) => {
          const has = events.filter((event) => event.registrationDeadline === day).length;
          const tone = has ? (index <= 3 ? 'bg-hot-soft text-hot' : 'bg-gold-soft text-gold-ink') : index === 0 ? 'bg-surface-2 text-ink' : 'text-ink-3';
          return (
            <div key={day} className={`flex flex-col items-center rounded-[14px] pb-1.5 pt-2 ${tone}`}>
              <span className="text-[12px] capitalize">{weekday(day)}</span>
              <span className={`text-[15px] tabular-nums ${has || index === 0 ? 'font-bold' : 'font-medium'}`}>{Number(day.slice(8))}</span>
              <span className={`mt-1 h-1 w-1 rounded-full ${has ? 'bg-current' : 'bg-transparent'}`} />
            </div>
          );
        })}
      </div>

      {events.length > 0 && (
        <ul className="-mx-2 mt-3">
          {events.slice(0, 4).map((event) => (
            <li key={event.id}>
              <Link
                href={`/events/${event.id}`}
                data-press
                className="flex min-h-11 items-center gap-2.5 rounded-[14px] px-2 text-[15px] outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand"
              >
                <span className="w-12 shrink-0 text-[14px] font-bold capitalize text-hot">
                  {weekday(event.registrationDeadline)}, {Number(event.registrationDeadline.slice(8))}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-ink">{event.title}</span>
                {statusOf(event) === 'applied' && <Icon name="check" size={18} strokeWidth={2.4} className="shrink-0 text-ok" aria-label={t.steps.applied} />}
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
    list: saved.filter((event) => statusOf(event) === step.id).sort(byDeadline),
  }));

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
    <section>
      <SectionHead title={t.myEvents} link={{ href: '/events', label: t.all() }} />
      <Segmented
        tabs
        fill
        size="sm"
        label={t.myEvents}
        value={tab}
        onChange={setTab}
        options={columns.map((column) => ({ value: column.id, label: t.tabs[column.id], count: column.list.length }))}
        className="mb-3 sm:hidden"
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {columns.map((column) => (
          <div key={column.id} className={`rounded-[var(--radius-card)] bg-surface p-3 sm:block ${tab === column.id ? 'aj-rise block' : 'hidden'}`}>
            <p className={`hidden items-center gap-1.5 px-2 pb-3 pt-1.5 text-[15px] font-bold sm:flex ${column.tone}`}>
              <Icon name={column.icon} size={17} />
              {t.steps[column.id]}
              <span className="font-semibold tabular-nums text-ink-3">{column.list.length}</span>
            </p>
            {column.list.length === 0 ? (
              <p className="px-2 py-2 text-[14px] leading-relaxed text-ink-3 sm:pt-0">{t.emptyColumn[column.id]}</p>
            ) : (
              <ul className="space-y-1">
                {column.list.map((event) => (
                  <motion.li key={event.id} layout="position" transition={ENTER}>
                    <MiniRow event={event} lang={lang} flat />
                  </motion.li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      <p className="mt-3 flex gap-2 text-[14px] leading-snug text-ink-3">
        <Icon name="info" size={17} className="mt-px shrink-0" />
        {t.hint}
      </p>
    </section>
  );
}

function MiniRow({ event, lang, flat = false }: { event: SchoolEvent; lang: Language; flat?: boolean }) {
  const status = eventStatus(event);
  const isRunning = status === 'open' || status === 'closing-soon';
  return (
    <Link
      href={`/events/${event.id}`}
      data-press
      className={`group flex items-center gap-3 rounded-[18px] p-2 outline-none focus-visible:ring-2 focus-visible:ring-brand ${flat ? 'hover:bg-surface-2' : 'bg-surface pr-3 hover:bg-brand-soft'}`}
    >
      <EventCover event={event} className="h-14 w-[68px] shrink-0 rounded-[14px]" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[15px] font-bold leading-[1.25] text-ink">{event.title}</span>
        <span className="mt-1 flex items-center gap-2 text-[13px] text-ink-3">
          <span className="sr-only">{EVENT_KIND[event.type][lang]}</span>
          {lang === 'kk'
            ? kkUntil(formatShortDate(event.registrationDeadline, lang))
            : `${lang === 'en' ? 'by' : 'до'} ${formatShortDate(event.registrationDeadline, lang)}`}
          {isRunning && <DaysChip days={daysLeftUntil(event.registrationDeadline)} lang={lang} />}
        </span>
      </span>
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/*  Календарь месяца и лента сроков (ПК)                               */
/* ------------------------------------------------------------------ */

function MonthCalendar({ events, lang, t, today }: { events: SchoolEvent[]; lang: Language; t: T; today: string }) {
  const [offset, setOffset] = useState(0);
  const [turn, setTurn] = useState(0);
  // Нажали на день со сроком — лента ниже показывает только его.
  const [picked, setPicked] = useState<string | null>(null);
  const base = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  base.setUTCMonth(base.getUTCMonth() + offset);
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth();
  const title = dateFormat(lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(base);
  const lead = (base.getUTCDay() + 6) % 7; // понедельник — первый
  const cells = Array.from({ length: 42 }, (_, i) => new Date(Date.UTC(year, month, 1 - lead + i)).toISOString().slice(0, 10));
  const rows = cells.slice(35).every((day) => Number(day.slice(5, 7)) !== month + 1) ? cells.slice(0, 35) : cells;
  const byDay = new Map<string, SchoolEvent[]>();
  for (const event of events) byDay.set(event.registrationDeadline, [...(byDay.get(event.registrationDeadline) ?? []), event]);
  const listed = picked ? (byDay.get(picked) ?? []) : events.slice(0, 5);
  const fmtLong = dateFormat(lang, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const go = (step: number) => {
    setOffset((value) => value + step);
    setTurn(step);
    setPicked(null);
  };

  return (
    <section className="rounded-[var(--radius-card)] bg-surface p-5">
      <div className="-mr-2 flex items-center justify-between">
        <h2 className="text-[17px] font-bold text-ink first-letter:uppercase">{title}</h2>
        <div className="flex">
          <IconButton icon="chevron-left" label={t.prev} size={40} onClick={() => go(-1)} />
          <IconButton icon="chevron-right" label={t.nextMonth} size={40} data-tip-align="end" onClick={() => go(1)} />
        </div>
      </div>
      <div className="mt-2 grid grid-cols-7 text-center text-[12px] font-semibold text-ink-3">
        {t.weekdays.map((day) => (
          <span key={day} className="pb-1">
            {day}
          </span>
        ))}
      </div>
      <div key={offset} className={`grid grid-cols-7 gap-y-1 text-center text-[14px] ${turn ? 'aj-slide' : ''}`} style={{ ['--from' as string]: turn > 0 ? '24px' : '-24px' }}>
        {rows.map((day) => {
          const inMonth = Number(day.slice(5, 7)) === month + 1;
          const list = byDay.get(day) ?? [];
          const number = Number(day.slice(8));
          if (!list.length) {
            return (
              <span
                key={day}
                className={`mx-auto grid h-9 w-9 place-items-center rounded-full tabular-nums ${
                  day === today ? 'bg-brand-soft font-bold text-brand-ink' : inMonth ? 'text-ink-2' : 'text-ink-3/50'
                }`}
              >
                {number}
              </span>
            );
          }
          const hot = daysLeftUntil(day, today) <= 3;
          return (
            <button
              key={day}
              type="button"
              aria-pressed={picked === day}
              aria-label={`${fmtLong.format(new Date(`${day}T00:00:00Z`))}: ${list.map((event) => event.title).join(', ')}`}
              onClick={() => setPicked(picked === day ? null : day)}
              className={`mx-auto grid h-9 w-9 place-items-center rounded-full font-bold tabular-nums outline-none [--press:.86] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                hot ? 'bg-hot text-on-hot' : 'bg-gold text-[#3a2500]'
              } ${picked && picked !== day ? 'opacity-45' : ''}`}
            >
              {number}
            </button>
          );
        })}
      </div>

      <h3 className="mt-5 text-[15px] font-bold text-ink">{picked ? fmtLong.format(new Date(`${picked}T00:00:00Z`)) : t.timeline}</h3>
      {listed.length === 0 ? (
        <p className="mt-1.5 text-[14px] text-ink-3">{t.timelineEmpty}</p>
      ) : (
        <ol key={picked ?? 'all'} className="-mx-2 mt-1">
          {listed.map((event, index) => {
            const days = daysLeftUntil(event.registrationDeadline, today);
            return (
              <li key={event.id} className="aj-rise" style={{ ['--i' as string]: index }}>
                <Link href={`/events/${event.id}`} data-press className="flex items-start gap-2.5 rounded-[14px] px-2 py-2 outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand">
                  <span aria-hidden className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${days <= 3 ? 'bg-hot' : days <= 14 ? 'bg-gold' : 'bg-line-2'}`} />
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold text-ink">{event.title}</span>
                    {!picked && <span className="block text-[13px] text-ink-3">{fmtLong.format(new Date(`${event.registrationDeadline}T00:00:00Z`))}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function QuickActions({ t, role, className = '' }: { t: T; role: string | undefined; className?: string }) {
  const items: { href: string; label: string; icon: IconName }[] = [
    { href: '/events', label: t.quick.events, icon: 'calendar' },
    { href: '/archive', label: t.quick.archive, icon: 'folder' },
    ...(canPropose(role) ? [{ href: '/events/new', label: t.quick.propose, icon: 'plus' as IconName }] : []),
    ...(role === 'student' ? [{ href: '/settings/family', label: t.quick.parent, icon: 'key' as IconName }] : []),
  ];
  return (
    <div className={`grid grid-cols-2 gap-2 ${className}`}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="aj-card flex min-h-[104px] flex-col justify-between gap-3 rounded-[var(--radius-card)] bg-surface p-4 text-[15px] font-bold leading-[1.2] text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Icon name={item.icon} size={22} className="text-brand-ink" />
          {item.label}
        </Link>
      ))}
    </div>
  );
}

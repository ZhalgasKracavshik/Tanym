'use client';

/**
 * «Мой путь» — домашний экран ученика (и учителя) на пилоте.
 *
 * Отвечает на один вопрос: «куда мне успеть?». Главный факт —
 * ближайший дедлайн: единственная тёмная плашка экрана, число дней набрано
 * золотом. Рядом сводка недели, ниже — мои события по статусам, подборка
 * «для тебя» и новое в афише. На ПК справа календарь месяца и лента сроков.
 *
 * Защита от случайного нажатия: «Я подал(а)» — не большая кнопка рядом с
 * «Подать заявку», а тихая ссылка «Уже подала? Отметить». По ней — вопрос
 * с понятными ответами, а после «Да» ещё 8 секунд на «Отменить».
 */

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
import { Icon, type IconName } from './Icon';
import { useStore } from './StoreProvider';
import { Skeleton } from './ui';

const TEXT: Dict<{
  hello: (name: string) => string;
  search: string;
  nearest: string;
  nearestOpen: string;
  until: (date: string) => string;
  daysWord: (n: number) => string;
  apply: string;
  save: string;
  already: string;
  mark: string;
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
  week: (n: number) => string;
  weekEmpty: string;
  weekLater: (n: number) => string;
  myEvents: string;
  all: (n: number) => string;
  steps: Record<SaveStatus, string>;
  emptyColumn: Record<SaveStatus, string>;
  myEmpty: string;
  hint: string;
  forYou: string;
  forYouSub: (grade: number | null, interests: string) => string;
  more: (n: number) => string;
  forYouEmpty: string;
  fresh: string;
  freshSub: (n: number) => string;
  freshEmpty: string;
  calendar: string;
  timeline: string;
  timelineEmpty: string;
  quick: { city: string; events: string; archive: string; propose: string; parent: string };
  reminders: string;
  setup: string;
  prev: string;
  nextMonth: string;
  weekdays: string[];
}> = {
  ru: {
    hello: (name) => `Сәлем, ${name}`,
    search: 'Олимпиада, конкурс, организатор',
    nearest: 'Ближайший дедлайн',
    nearestOpen: 'Ближайший дедлайн в афише',
    until: (date) => `до ${date}`,
    daysWord: (n) => pluralRu(n, 'день', 'дня', 'дней'),
    apply: 'Подать заявку на сайте',
    save: 'Сохранить себе',
    already: 'Заявка уже подана?',
    mark: 'Отметить',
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
    week: (n) => `${pluralRu(n, 'регистрация закрывается', 'регистрации закрываются', 'регистраций закрываются')} на этой неделе`,
    weekEmpty: 'На этой неделе сроков нет — можно спокойно готовиться.',
    weekLater: (n) => `Ещё ${n} — позже`,
    myEvents: 'Мои события',
    all: (n) => `Все ${n}`,
    steps: { saved: 'Сохранено', applied: 'Заявка подана', participated: 'Участие' },
    emptyColumn: {
      saved: 'Сохраняй события из афиши звёздочкой',
      applied: 'Сюда попадёт событие, когда отметишь заявку',
      participated: 'Отмечай участие на странице события — так собирается портфолио',
    },
    myEmpty: 'Сохраняй олимпиады и конкурсы из афиши — здесь будут их сроки, чтобы ничего не пропустить.',
    hint: 'Заявка подана? Отметь — и напоминания по событию прекратятся.',
    forYou: 'Для тебя',
    forYouSub: (grade, interests) => [grade ? `${grade} класс` : null, interests].filter(Boolean).join(' · '),
    more: (n) => `Ещё ${n}`,
    forYouEmpty: 'Всё подходящее уже у тебя в списке.',
    fresh: 'Новое в афише',
    freshSub: (n) => `за неделю · ${n}`,
    freshEmpty: 'За неделю новых событий не было.',
    calendar: 'Календарь сроков',
    timeline: 'По порядку',
    timelineEmpty: 'Сохранённых сроков пока нет.',
    quick: { city: 'Мой город в 3D', events: 'Афиша', archive: 'Архив заданий', propose: 'Предложить событие', parent: 'Код для родителя' },
    reminders: 'Напоминания на почту — за 7 дней и за 1 день до конца регистрации.',
    setup: 'Настроить',
    prev: 'Предыдущий месяц',
    nextMonth: 'Следующий месяц',
    weekdays: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  },
  kk: {
    hello: (name) => `Сәлем, ${name}`,
    search: 'Олимпиада, байқау, ұйымдастырушы',
    nearest: 'Ең жақын мерзім',
    nearestOpen: 'Афишадағы ең жақын мерзім',
    until: (date) => `${date} дейін`,
    daysWord: () => 'күн',
    apply: 'Сайтта өтінім беру',
    save: 'Өзіме сақтау',
    already: 'Өтінім бердіңіз бе?',
    mark: 'Белгілеу',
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
    week: () => 'тіркеу осы аптада жабылады',
    weekEmpty: 'Осы аптада мерзім жоқ — асықпай дайындалуға болады.',
    weekLater: (n) => `Тағы ${n} — кейінірек`,
    myEvents: 'Менің іс-шараларым',
    all: (n) => `Барлығы ${n}`,
    steps: { saved: 'Сақталды', applied: 'Өтінім берілді', participated: 'Қатысу' },
    emptyColumn: {
      saved: 'Афишадан жұлдызшамен сақтаңыз',
      applied: 'Өтінімді белгілегенде іс-шара осында түседі',
      participated: 'Қатысқан іс-шараларыңыз осында болады',
    },
    myEmpty: 'Афишадан олимпиадалар мен байқауларды сақтаңыз — мерзімдері осында болады.',
    hint: 'Өтінім бердіңіз бе? Белгілеңіз — еске салғыштар тоқтайды.',
    forYou: 'Саған',
    forYouSub: (grade, interests) => [grade ? `${grade}-сынып` : null, interests].filter(Boolean).join(' · '),
    more: (n) => `Тағы ${n}`,
    forYouEmpty: 'Саған сайдың бәрі тізімде.',
    fresh: 'Афишада жаңа',
    freshSub: (n) => `бір аптада · ${n}`,
    freshEmpty: 'Бір аптада жаңа іс-шара болмады.',
    calendar: 'Мерзімдер күнтізбесі',
    timeline: 'Ретімен',
    timelineEmpty: 'Сақталған мерзімдер әзірге жоқ.',
    quick: { city: 'Менің 3D қалам', events: 'Афиша', archive: 'Тапсырмалар мұрағаты', propose: 'Іс-шара ұсыну', parent: 'Ата-анаға код' },
    reminders: 'Поштаға еске салу — тіркеу аяқталуына 7 күн және 1 күн қалғанда.',
    setup: 'Баптау',
    prev: 'Алдыңғы ай',
    nextMonth: 'Келесі ай',
    weekdays: ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сн', 'Жс'],
  },
  en: {
    hello: (name) => `Hi, ${name}`,
    search: 'Olympiad, contest, organiser',
    nearest: 'Nearest deadline',
    nearestOpen: 'Nearest deadline in events',
    until: (date) => `by ${date}`,
    daysWord: (n) => (n === 1 ? 'day' : 'days'),
    apply: 'Apply on the website',
    save: 'Save it',
    already: 'Already applied?',
    mark: 'Mark it',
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
    week: (n) => `${n === 1 ? 'registration closes' : 'registrations close'} this week`,
    weekEmpty: 'No deadlines this week — time to prepare.',
    weekLater: (n) => `${n} more later`,
    myEvents: 'My events',
    all: (n) => `All ${n}`,
    steps: { saved: 'Saved', applied: 'Applied', participated: 'Took part' },
    emptyColumn: {
      saved: 'Save events from the list with the star',
      applied: 'Events land here once you mark the application',
      participated: 'Events you took part in will be here',
    },
    myEmpty: 'Save olympiads and contests from events — their deadlines will show up here.',
    hint: 'Applied? Mark it and reminders for that event stop.',
    forYou: 'For you',
    forYouSub: (grade, interests) => [grade ? `Grade ${grade}` : null, interests].filter(Boolean).join(' · '),
    more: (n) => `${n} more`,
    forYouEmpty: 'Everything that fits is already on your list.',
    fresh: 'New in events',
    freshSub: (n) => `this week · ${n}`,
    freshEmpty: 'No new events this week.',
    calendar: 'Deadline calendar',
    timeline: 'In order',
    timelineEmpty: 'No saved deadlines yet.',
    quick: { city: 'My 3D city', events: 'Events', archive: 'Task archive', propose: 'Suggest an event', parent: 'Code for a parent' },
    reminders: 'Email reminders — 7 days and 1 day before registration closes.',
    setup: 'Settings',
    prev: 'Previous month',
    nextMonth: 'Next month',
    weekdays: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  },
};

type T = (typeof TEXT)['ru'];

const locale = (lang: Language) => (lang === 'kk' ? 'kk-KZ' : lang === 'en' ? 'en-GB' : 'ru-RU');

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

  const dateLine = new Intl.DateTimeFormat(locale(lang), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Almaty',
  }).format(new Date());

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
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-ink-3 first-letter:uppercase">{dateLine}</p>
          <h1 className="mt-0.5 text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink-900 sm:text-[30px]">
            {t.hello(firstName)}
          </h1>
        </div>
        <Link
          href="/events?focus=search"
          className="hidden h-10 w-72 items-center gap-2 rounded-[var(--radius-control)] bg-surface-2 px-3 text-sm text-ink-3 transition-colors lg:flex hover:bg-line"
        >
          <Icon name="search" size={16} />
          {t.search}
        </Link>
      </header>

      <SchoolPrompt />
      <ConsentPrompt />

      {events === null ? (
        <div className="mt-5 space-y-4">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="mt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_288px] lg:items-start lg:gap-5">
          <div className="min-w-0 space-y-7">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
              <DeadlineHero
                key={hero?.id ?? 'none'}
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
              <WeekCard events={thisWeek} later={mineRunning.length - thisWeek.length} lang={lang} t={t} today={today} statusOf={statusOf} />
            </div>

            <TeacherPicks events={all} lang={lang} />

            <MyEvents saved={saved} statusOf={statusOf} lang={lang} t={t} />

            <section>
              <SectionHead
                title={t.forYou}
                sub={t.forYouSub(grade, interests)}
                link={forYou.length > 3 ? { href: '/events', label: t.more(forYou.length - 3) } : undefined}
              />
              {forYou.length === 0 ? (
                <p className="text-sm text-ink-3">{t.forYouEmpty}</p>
              ) : (
                <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-3 [&::-webkit-scrollbar]:hidden">
                  {forYou.slice(0, 3).map((event) => (
                    <div key={event.id} className="w-[244px] shrink-0 snap-start sm:w-auto">
                      <EventCard
                        event={event}
                        lang={lang}
                        variant="card"
                        saved={savedIds ? savedIds.has(event.id) : null}
                        onToggleSave={() => void toggle(event.id)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <SectionHead title={t.fresh} sub={t.freshSub(fresh.length)} link={{ href: '/events', label: t.quick.events }} />
              {fresh.length === 0 ? (
                <p className="text-sm text-ink-3">{t.freshEmpty}</p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {fresh.slice(0, 4).map((event) => (
                    <MiniRow key={event.id} event={event} lang={lang} t={t} />
                  ))}
                </div>
              )}
            </section>

            <QuickActions t={t} role={profile?.role} className="lg:hidden" />
          </div>

          <aside className="mt-7 hidden space-y-4 lg:sticky lg:top-6 lg:mt-0 lg:block">
            <MonthCalendar events={mineRunning} lang={lang} t={t} today={today} />
            <QuickActions t={t} role={profile?.role} />
            <p className="flex gap-2 rounded-[var(--radius-card)] bg-surface p-3 text-xs leading-relaxed text-ink-3">
              <Icon name="bell" size={15} className="mt-px shrink-0" />
              <span>
                {t.reminders}{' '}
                <Link href="/settings" className="font-semibold text-brand-ink hover:underline">
                  {t.setup}
                </Link>
              </span>
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}

function byDeadline(a: SchoolEvent, b: SchoolEvent) {
  return a.registrationDeadline.localeCompare(b.registrationDeadline);
}

function SectionHead({ title, sub, link }: { title: string; sub?: string; link?: { href: string; label: string } }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="min-w-0 text-lg font-semibold text-ink-900">
        {title}
        {sub && <span className="ml-2 text-sm font-normal text-ink-3">{sub}</span>}
      </h2>
      {link && (
        <Link href={link.href} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
          {link.label}
          <Icon name="arrow-right" size={14} />
        </Link>
      )}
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

  const shell =
    'relative isolate overflow-hidden rounded-[var(--radius-card)] bg-hero p-5 text-hero-ink shadow-[var(--shadow-2)] sm:p-6';

  if (!event) {
    return (
      <section className={shell}>
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-gold">{t.nearest}</p>
        <h2 className="mt-3 text-xl font-semibold">{t.noDeadlineTitle}</h2>
        <p className="mt-1.5 max-w-md text-sm text-hero-ink-2">{t.noDeadlineText}</p>
        <Link
          href="/events"
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-[var(--radius-control)] bg-white px-4 text-sm font-semibold text-[#1e1b16]"
        >
          {t.openEvents}
          <Icon name="arrow-right" size={16} />
        </Link>
      </section>
    );
  }

  const days = daysLeftUntil(event.registrationDeadline);
  const url = event.registrationUrl ? normalizeSocialUrl(event.registrationUrl) : null;
  const meta = [event.organizer, event.online ? null : event.location, gradesLabel(event.grades, lang === 'en' ? 'gr.' : 'кл')]
    .filter(Boolean)
    .join(' · ');

  if (step === 'done') {
    return (
      <section className={shell}>
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#4ccfa0]">
          <Icon name="check" size={14} />
          {t.steps.applied}
        </p>
        <div className="mt-3 flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#4ccfa0]/15 text-[#4ccfa0]">
            <Icon name="check" size={22} />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold leading-snug">{t.appliedTitle(event.title)}</h2>
            <p className="mt-0.5 text-sm text-hero-ink-2">{t.appliedText}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onUndo(event.id);
            setStep('idle');
          }}
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-white/20 px-3.5 text-sm font-semibold hover:bg-white/10"
        >
          <Icon name="undo" size={15} />
          {t.undo(left)}
        </button>
        {next && (
          <p className="mt-4 border-t border-white/10 pt-3 text-xs text-hero-ink-2">
            {t.next(next.title, daysLeftUntil(next.registrationDeadline))}
          </p>
        )}
      </section>
    );
  }

  return (
    <section className={shell}>
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-gold">
        <Icon name="flame" size={14} />
        {saved ? t.nearest : t.nearestOpen}
      </p>

      {step === 'confirm' ? (
        <>
          <h2 className="mt-3 text-lg font-semibold leading-snug">{event.title}</h2>
          <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.06] p-4">
            <div className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold/20 text-gold">
                <Icon name="info" size={16} />
              </span>
              <div>
                <p className="font-semibold">{t.confirmTitle}</p>
                <p className="mt-1 text-sm text-hero-ink-2">{t.confirmText}</p>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onApplied(event.id);
                  setLeft(8);
                  setStep('done');
                }}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-gold text-sm font-semibold text-[#2a1e04]"
              >
                <Icon name="check" size={16} />
                {t.yes}
              </button>
              <button
                type="button"
                onClick={() => setStep('idle')}
                className="inline-flex h-10 flex-1 items-center justify-center rounded-[var(--radius-control)] border border-white/20 text-sm font-semibold hover:bg-white/10"
              >
                {t.notYet}
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="mt-2 flex items-end gap-2">
            <span className="font-display text-[64px] font-semibold leading-[0.9] tabular-nums text-gold">{days}</span>
            <span className="pb-1 text-xl font-semibold">{t.daysWord(days)}</span>
            <span className="pb-1.5 text-sm text-hero-ink-2">{t.until(formatEventDate(event.registrationDeadline, lang))}</span>
          </div>
          <Link href={`/events/${event.id}`} className="mt-3 block text-lg font-semibold leading-snug hover:underline">
            {event.title}
          </Link>
          {meta && <p className="mt-1 text-sm text-hero-ink-2">{meta}</p>}

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
            {url ? (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-control)] bg-white px-4 text-sm font-semibold text-[#1e1b16] transition-opacity hover:opacity-90"
              >
                {t.apply}
                <Icon name="external" size={15} />
              </a>
            ) : (
              <Link
                href={`/events/${event.id}`}
                className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-control)] bg-white px-4 text-sm font-semibold text-[#1e1b16]"
              >
                {t.openEvents}
              </Link>
            )}
            {!saved && (
              <button
                type="button"
                onClick={onSave}
                className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-control)] border border-white/20 px-4 text-sm font-semibold hover:bg-white/10"
              >
                <Icon name="star" size={15} />
                {t.save}
              </button>
            )}
          </div>
          {saved && (
            <p className="mt-4 flex items-center gap-1.5 border-t border-white/10 pt-3 text-sm text-hero-ink-2">
              <Icon name="check" size={14} />
              {t.already}{' '}
              <button type="button" onClick={() => setStep('confirm')} className="font-semibold text-hero-ink underline underline-offset-2">
                {t.mark}
              </button>
            </p>
          )}
        </>
      )}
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
  const fmtDay = new Intl.DateTimeFormat(locale(lang), { weekday: 'short', timeZone: 'UTC' });
  return (
    <section className="flex flex-col rounded-[var(--radius-card)] bg-surface p-4">
      <div className="flex items-center gap-3">
        <span className="font-display text-[34px] font-semibold leading-none text-ink-900">{events.length}</span>
        <p className="text-sm leading-snug text-ink-2">{t.week(events.length)}</p>
      </div>

      {/* Полоска из 7 дней: цвет дня — срочность. */}
      <div className="mt-3 grid grid-cols-7 gap-1">
        {days.map((day, index) => {
          const has = events.filter((event) => event.registrationDeadline === day);
          const tone = has.length ? (index <= 3 ? 'bg-hot-soft text-hot' : 'bg-gold-soft text-gold-ink') : 'text-ink-2';
          return (
            <div key={day} className={`flex flex-col items-center rounded-lg py-1.5 ${tone}`}>
              <span className="text-[10px] capitalize opacity-80">{fmtDay.format(new Date(`${day}T00:00:00Z`)).replace('.', '')}</span>
              <span className="text-sm font-semibold tabular-nums">{Number(day.slice(8))}</span>
              <span className={`mt-0.5 h-1 w-1 rounded-full ${has.length ? 'bg-current' : 'bg-transparent'}`} />
            </div>
          );
        })}
      </div>

      {events.length === 0 ? (
        <p className="mt-3 text-sm text-ink-3">{t.weekEmpty}</p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {events.slice(0, 4).map((event) => (
            <li key={event.id}>
              <Link href={`/events/${event.id}`} className="flex items-center gap-2 rounded-lg py-1 text-sm hover:bg-surface-2">
                <span className="w-14 shrink-0 text-xs font-semibold capitalize text-hot">
                  {fmtDay.format(new Date(`${event.registrationDeadline}T00:00:00Z`)).replace('.', '')},{' '}
                  {Number(event.registrationDeadline.slice(8))}
                </span>
                <span className="min-w-0 flex-1 truncate text-ink-900">{event.title}</span>
                {statusOf(event) === 'applied' && (
                  <span className="shrink-0 rounded-full bg-ok-soft px-1.5 py-0.5 text-[10px] font-semibold text-ok">{t.steps.applied}</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {later > 0 && <p className="mt-auto pt-3 text-xs text-ink-3">{t.weekLater(later)}</p>}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Мои события: колонки на ПК, вкладки на телефоне                    */
/* ------------------------------------------------------------------ */

const STEPS: { id: SaveStatus; icon: IconName; tone: string }[] = [
  { id: 'saved', icon: 'star', tone: 'text-brand-ink' },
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

  return (
    <section>
      <SectionHead title={t.myEvents} link={saved.length ? { href: '/events', label: t.all(saved.length) } : undefined} />
      {saved.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-line-2 px-5 py-6">
          <p className="text-sm text-ink-3">{t.myEmpty}</p>
          <Link href="/events" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
            {t.openEvents}
            <Icon name="arrow-right" size={14} />
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-3 flex rounded-[10px] bg-surface-2 p-0.5 sm:hidden" role="tablist">
            {columns.map((column) => (
              <button
                key={column.id}
                type="button"
                role="tab"
                aria-selected={tab === column.id}
                onClick={() => setTab(column.id)}
                className={`h-9 flex-1 rounded-[8px] text-xs font-semibold ${
                  tab === column.id ? 'bg-raised text-ink-900 shadow-[var(--shadow-1)]' : 'text-ink-3'
                }`}
              >
                {t.steps[column.id]} {column.list.length}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {columns.map((column) => (
              <div
                key={column.id}
                className={`rounded-[var(--radius-card)] bg-surface-2/70 p-2 sm:block ${tab === column.id ? 'block' : 'hidden'}`}
              >
                <p className={`hidden items-center gap-1.5 px-1.5 pb-2 pt-1 text-xs font-semibold sm:flex ${column.tone}`}>
                  <Icon name={column.icon} size={13} />
                  {t.steps[column.id]}
                  <span className="text-ink-3">{column.list.length}</span>
                </p>
                {column.list.length === 0 ? (
                  <p className="px-2 py-3 text-xs text-ink-3">{t.emptyColumn[column.id]}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {column.list.map((event) => (
                      <li key={event.id}>
                        <MiniRow event={event} lang={lang} t={t} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-3">
            <Icon name="info" size={13} />
            {t.hint}
          </p>
        </>
      )}
    </section>
  );
}

function MiniRow({ event, lang }: { event: SchoolEvent; lang: Language; t: T }) {
  const status = eventStatus(event);
  const isRunning = status === 'open' || status === 'closing-soon';
  return (
    <Link
      href={`/events/${event.id}`}
      className="flex items-center gap-2.5 rounded-xl bg-surface-2 p-2 outline-none transition-shadow hover:shadow-[var(--shadow-1)] focus-visible:ring-2 focus-visible:ring-brand-500 hover:bg-line"
    >
      <EventCover type={event.type} photo={event.coverUrls?.[0]} iconSize={16} className="h-9 w-9 shrink-0 rounded-[10px]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold text-ink-900">{event.title}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-3">
          <span className="sr-only">{EVENT_KIND[event.type][lang]}</span>
          {lang === 'kk'
            ? `${formatShortDate(event.registrationDeadline, lang)} дейін`
            : `${lang === 'en' ? 'by' : 'до'} ${formatShortDate(event.registrationDeadline, lang)}`}
          {isRunning && <DaysChip days={daysLeftUntil(event.registrationDeadline)} lang={lang} className="!px-1.5 !py-0 !text-[10px]" />}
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
  const base = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  base.setUTCMonth(base.getUTCMonth() + offset);
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth();
  const title = new Intl.DateTimeFormat(locale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(base);
  const lead = (base.getUTCDay() + 6) % 7; // понедельник — первый
  const cells = Array.from({ length: 42 }, (_, i) => {
    const date = new Date(Date.UTC(year, month, 1 - lead + i));
    return date.toISOString().slice(0, 10);
  });
  const byDay = new Map<string, SchoolEvent[]>();
  for (const event of events) byDay.set(event.registrationDeadline, [...(byDay.get(event.registrationDeadline) ?? []), event]);
  const rows = cells.slice(35).every((day) => Number(day.slice(5, 7)) !== month + 1) ? cells.slice(0, 35) : cells;

  return (
    <section className="rounded-[var(--radius-card)] bg-surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold capitalize text-ink-900">{title}</h2>
        <div className="flex gap-1">
          <button type="button" aria-label={t.prev} onClick={() => setOffset((v) => v - 1)} className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-3 hover:bg-surface-2">
            <Icon name="chevron-left" size={15} />
          </button>
          <button type="button" aria-label={t.nextMonth} onClick={() => setOffset((v) => v + 1)} className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-3 hover:bg-surface-2">
            <Icon name="chevron-right" size={15} />
          </button>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-y-1 text-center text-xs">
        {t.weekdays.map((day) => (
          <span key={day} className="pb-1 text-[10px] font-semibold text-ink-3">
            {day}
          </span>
        ))}
        {rows.map((day) => {
          const inMonth = Number(day.slice(5, 7)) === month + 1;
          const list = byDay.get(day) ?? [];
          const days = daysLeftUntil(day, today);
          const tone = list.length
            ? days <= 3
              ? 'bg-hot text-bg font-bold'
              : 'bg-gold-soft text-gold-ink font-bold'
            : day === today
              ? 'ring-1 ring-inset ring-brand text-brand-ink font-semibold'
              : inMonth
                ? 'text-ink-2'
                : 'text-ink-3/50';
          return (
            <span key={day} className="flex justify-center" title={list.map((event) => event.title).join('\n') || undefined}>
              <span className={`flex h-7 w-7 items-center justify-center rounded-full tabular-nums ${tone}`}>{Number(day.slice(8))}</span>
            </span>
          );
        })}
      </div>

      <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-3">{t.timeline}</p>
      {events.length === 0 ? (
        <p className="mt-2 text-xs text-ink-3">{t.timelineEmpty}</p>
      ) : (
        <ol className="mt-2 space-y-2.5 border-l border-line pl-3">
          {events.slice(0, 5).map((event) => {
            const days = daysLeftUntil(event.registrationDeadline, today);
            return (
              <li key={event.id} className="relative">
                <span
                  aria-hidden
                  className={`absolute -left-[17px] top-1 h-2 w-2 rounded-full ${days <= 3 ? 'bg-hot' : days <= 14 ? 'bg-gold' : 'bg-line-2'}`}
                />
                <Link href={`/events/${event.id}`} className="block hover:underline">
                  <span className="block text-[11px] text-ink-3">
                    {new Intl.DateTimeFormat(locale(lang), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
                      new Date(`${event.registrationDeadline}T00:00:00Z`),
                    )}
                  </span>
                  <span className="block truncate text-[13px] font-semibold text-ink-900">{event.title}</span>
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
      {role === 'student' && (
        <Link
          href="/city"
          prefetch={false}
          className="t-lift col-span-2 flex items-center gap-3 rounded-[var(--radius-card)] bg-brand px-4 py-3.5 text-sm font-bold text-on-brand outline-none hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Icon name="building" size={21} className="text-accent" />
          {t.quick.city}
          <Icon name="arrow-right" size={17} className="ml-auto" />
        </Link>
      )}
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="flex min-h-[76px] flex-col justify-between gap-2 rounded-[var(--radius-card)] bg-surface p-3 text-sm font-semibold leading-snug text-ink-900 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Icon name={item.icon} size={18} className="text-brand-ink" />
          {item.label}
        </Link>
      ))}
    </div>
  );
}

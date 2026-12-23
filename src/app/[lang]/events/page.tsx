'use client';

/**
 * Афиша: олимпиады, конкурсы, школьные события и курсы.
 *
 * Главное на экране — срок. Ученик из области чаще проигрывает не в
 * знаниях, а в том, что узнал об олимпиаде после закрытия регистрации.
 * Поэтому лента делится на «Закрываются на этой неделе» и «Дальше по
 * сроку», а у каждой карточки срок и число дней — самый заметный факт.
 *
 * Раскладка как в макете:
 *  - ПК: поиск, сортировка и вид сверху; плитки категорий со счётчиками;
 *    слева фильтры (класс, предмет, формат, переключатели), справа лента;
 *  - телефон: поиск, чипы категорий, кнопка «Фильтры» открывает шторку,
 *    карточки строками — в экран входит 4–5 событий.
 */

import { dateFormat } from '@/lib/dateFormat';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from '@/lib/navigation';
import { canPropose, isStaff } from '@/lib/roles';
import {
  EVENT_SUBJECTS,
  EVENT_TYPES,
  daysLeftUntil,
  eventStatus,
  type EventType,
  type SchoolEvent,
} from '@/lib/events';
import type { Dict, Language } from '@/lib/i18n';
import { pluralRu } from '@/lib/plural';
import { useStore } from '@/components/StoreProvider';
import { Icon, type IconName } from '@/components/Icon';
import { EmptyState, Skeleton } from '@/components/ui';
import { EventCard } from '@/components/EventCard';
import { NavPill } from '@/components/NavPill';
import { AnimatePresence, motion } from 'framer-motion';
import { ENTER } from '@/lib/motion-config';
import { usePublishedEvents, useSavedEvents } from '@/lib/supabase/events';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

const GRADES = [7, 8, 9, 10, 11] as const;
const PAGE = 12;

type Format = 'any' | 'online' | 'offline';
type Sort = 'deadline' | 'new';
type View = 'card' | 'row';

const TEXT: Dict<{
  title: string;
  summary: (events: number, organizers: number) => string;
  propose: string;
  add: string;
  search: string;
  sortDeadline: string;
  sortNew: string;
  sortLabel: string;
  cards: string;
  list: string;
  all: string;
  filters: string;
  reset: string;
  grade: string;
  gradeChip: (n: number) => string;
  subject: string;
  moreSubjects: (n: number) => string;
  lessSubjects: string;
  format: string;
  formats: Record<Format, string>;
  onlyFree: string;
  onlyVerified: string;
  onlyMine: string;
  found: (n: number) => string;
  thisWeek: string;
  closingWeek: string;
  myGrade: (n: number) => string;
  quick: string;
  types: string;
  showMore: (n: number) => string;
  past: string;
  showPast: (n: number) => string;
  hidePast: string;
  empty: string;
  emptyFiltered: string;
  resetAll: string;
  apply: (n: number) => string;
  close: string;
}> = {
  ru: {
    title: 'Афиша',
    summary: (e, o) =>
      `${e} ${pluralRu(e, 'открытое событие', 'открытых события', 'открытых событий')} от ${o} ${pluralRu(o, 'организатора', 'организаторов', 'организаторов')} · сроки сверяет модератор`,
    propose: 'Предложить событие',
    add: 'Добавить событие',
    search: 'Олимпиада, конкурс, организатор или предмет',
    sortDeadline: 'скоро закрываются',
    sortNew: 'новые',
    sortLabel: 'Сначала',
    cards: 'Карточки',
    list: 'Список',
    all: 'Все',
    filters: 'Фильтры',
    reset: 'Сбросить',
    grade: 'Класс',
    gradeChip: (n) => `${n} класс`,
    subject: 'Предмет',
    moreSubjects: (n) => `Ещё ${n} ${pluralRu(n, 'предмет', 'предмета', 'предметов')}`,
    lessSubjects: 'Свернуть',
    format: 'Формат',
    formats: { any: 'Любой', online: 'Онлайн', offline: 'Очно' },
    onlyFree: 'Только бесплатные',
    onlyVerified: 'Сроки сверены',
    onlyMine: 'Только мои',
    found: (n) => `Найдено ${n}`,
    thisWeek: 'Закрываются на этой неделе',
    closingWeek: 'Успеть за неделю',
    myGrade: (n) => `Мой ${n} класс`,
    quick: 'Быстрые фильтры',
    types: 'Вид события',
    showMore: (n) => `Показать ещё ${n}`,
    past: 'Прошедшие и закрытые',
    showPast: (n) => `Прошедшие события · ${n}`,
    hidePast: 'Скрыть прошедшие',
    empty: 'Открытых событий сейчас нет — новые появятся скоро.',
    emptyFiltered: 'Под эти фильтры ничего не нашлось.',
    resetAll: 'Сбросить фильтры',
    apply: (n) => `Показать ${n} ${pluralRu(n, 'событие', 'события', 'событий')}`,
    close: 'Закрыть',
  },
  kk: {
    title: 'Афиша',
    summary: (e, o) => `${o} ұйымдастырушыдан ${e} ашық іс-шара · мерзімдерді модератор тексереді`,
    propose: 'Іс-шара ұсыну',
    add: 'Іс-шара қосу',
    search: 'Олимпиада, байқау, ұйымдастырушы немесе пән',
    sortDeadline: 'жақында жабылатын',
    sortNew: 'жаңалары',
    sortLabel: 'Алдымен',
    cards: 'Карточкалар',
    list: 'Тізім',
    all: 'Барлығы',
    filters: 'Сүзгілер',
    reset: 'Тазарту',
    grade: 'Сынып',
    gradeChip: (n) => `${n}-сынып`,
    subject: 'Пән',
    moreSubjects: (n) => `Тағы ${n} пән`,
    lessSubjects: 'Жию',
    format: 'Формат',
    formats: { any: 'Кез келген', online: 'Онлайн', offline: 'Офлайн' },
    onlyFree: 'Тек тегін',
    onlyVerified: 'Мерзімі тексерілген',
    onlyMine: 'Тек менікі',
    found: (n) => `Табылды: ${n}`,
    thisWeek: 'Осы аптада жабылады',
    closingWeek: 'Бір аптада үлгеру',
    myGrade: (n) => `Менің ${n}-сыныбым`,
    quick: 'Жылдам сүзгілер',
    types: 'Іс-шара түрі',
    showMore: (n) => `Тағы ${n} көрсету`,
    past: 'Өткен және жабылған',
    showPast: (n) => `Өткен іс-шаралар · ${n}`,
    hidePast: 'Өткендерін жасыру',
    empty: 'Қазір ашық іс-шаралар жоқ — жаңалары жақында.',
    emptyFiltered: 'Бұл сүзгілер бойынша ештеңе табылмады.',
    resetAll: 'Сүзгілерді тазарту',
    apply: (n) => `${n} іс-шараны көрсету`,
    close: 'Жабу',
  },
  en: {
    title: 'Events',
    summary: (e, o) => `${e} open ${e === 1 ? 'event' : 'events'} from ${o} ${o === 1 ? 'organiser' : 'organisers'} · deadlines checked by moderators`,
    propose: 'Suggest an event',
    add: 'Add event',
    search: 'Olympiad, contest, organiser or subject',
    sortDeadline: 'closing soon',
    sortNew: 'newest',
    sortLabel: 'Show',
    cards: 'Cards',
    list: 'List',
    all: 'All',
    filters: 'Filters',
    reset: 'Reset',
    grade: 'Grade',
    gradeChip: (n) => `Grade ${n}`,
    subject: 'Subject',
    moreSubjects: (n) => `${n} more`,
    lessSubjects: 'Show less',
    format: 'Format',
    formats: { any: 'Any', online: 'Online', offline: 'In person' },
    onlyFree: 'Free only',
    onlyVerified: 'Verified deadlines',
    onlyMine: 'Mine only',
    found: (n) => `Found ${n}`,
    thisWeek: 'Closing this week',
    closingWeek: 'Closing in a week',
    myGrade: (n) => `My grade ${n}`,
    quick: 'Quick filters',
    types: 'Event type',
    showMore: (n) => `Show ${n} more`,
    past: 'Past and closed',
    showPast: (n) => `Past events · ${n}`,
    hidePast: 'Hide past events',
    empty: 'No open events right now — new ones are coming.',
    emptyFiltered: 'Nothing matches these filters.',
    resetAll: 'Reset filters',
    apply: (n) => `Show ${n} ${n === 1 ? 'event' : 'events'}`,
    close: 'Close',
  },
};

interface Filters {
  type: EventType | 'all';
  grade: number | null;
  subjects: string[];
  format: Format;
  free: boolean;
  verified: boolean;
  mine: boolean;
  /** Регистрация закрывается в ближайшие семь дней. */
  week: boolean;
}

const NO_FILTERS: Omit<Filters, 'type'> = {
  grade: null,
  subjects: [],
  format: 'any',
  free: false,
  verified: false,
  mine: false,
  week: false,
};

function matches(event: SchoolEvent, f: Filters, query: string, savedIds: Set<string> | null, lang: Language): boolean {
  if (f.type !== 'all' && event.type !== f.type) return false;
  // Пустой список классов у события значит «для всех».
  if (f.grade && event.grades.length > 0 && !event.grades.includes(f.grade as SchoolEvent['grades'][number])) return false;
  if (f.subjects.length > 0 && !(event.subjectId && f.subjects.includes(event.subjectId))) return false;
  if (f.format === 'online' && !event.online) return false;
  if (f.format === 'offline' && event.online) return false;
  if (f.free && !event.free) return false;
  if (f.verified && !event.verifiedAt) return false;
  if (f.week && daysLeftUntil(event.registrationDeadline) > 7) return false;
  if (f.mine && !savedIds?.has(event.id)) return false;
  if (query) {
    const subject = EVENT_SUBJECTS.find((item) => item.id === event.subjectId)?.title[lang] ?? '';
    const hay = `${event.title} ${event.organizer} ${event.location} ${subject}`.toLocaleLowerCase();
    if (!hay.includes(query)) return false;
  }
  return true;
}

/** «январь», «қаңтар», «January»: заголовок группы по месяцу срока. */
function monthTitle(iso: string, lang: Language) {
  const date = new Date(`${iso.slice(0, 7)}-15T12:00:00Z`);
  const name = dateFormat(lang, { month: 'long', timeZone: 'UTC' }).format(date);
  return name.replace(/^./, (c) => c.toUpperCase());
}

const isRunning = (event: SchoolEvent) => {
  const status = eventStatus(event);
  return status === 'open' || status === 'closing-soon';
};

export default function EventsPage() {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const { profile, isSignedIn, loading: authLoading } = useSchoolAuth();
  const guest = !authLoading && !isSignedIn;
  const { ids: savedIds, toggle: toggleSaved } = useSavedEvents();
  const events = usePublishedEvents();

  /*
    Ученику класс выставлен сразу: афиша «для 9 класса» полезнее общей,
    а снять фильтр — один крестик в строке «Найдено».
  */
  const studentGrade = profile?.role === 'student' ? profile.grade : null;
  const [filters, setFilters] = useState<Filters>({ type: 'all', ...NO_FILTERS, grade: studentGrade });
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('deadline');
  const [view, setView] = useState<View | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [showPast, setShowPast] = useState(false);
  const [sheet, setSheet] = useState(false);
  /*
    Фильтры на ПК — по кнопке, а не постоянной колонкой: большинство просто
    листает афишу, и колонка отнимала треть ширины у карточек. Нужно —
    нажали «Фильтры» и настроили; активные фильтры видны чипами всегда.
  */
  const [filtersOpen, setFiltersOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  /*
    Ссылки с главной ведут сюда с предметом или классом в адресе
    (/events?subject=math, /events?grade=9), быстрый поиск — с текстом (?q=). Читаем адрес после монтирования,
    а не через useSearchParams: тому нужна обёртка Suspense, а страница
    и без неё рендерится целиком.
  */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const subject = params.get('subject');
    const grade = Number(params.get('grade'));
    const text = params.get('q')?.slice(0, 80);
    const id = window.setTimeout(() => {
      if (text) setQuery(text);
      if (subject && EVENT_SUBJECTS.some((item) => item.id === subject)) {
        setFilters((current) => ({ ...current, subjects: [subject] }));
      }
      if (grade >= 1 && grade <= 11) setFilters((current) => ({ ...current, grade: grade as Filters['grade'] }));
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  // Лупа в верхней полосе телефона ведёт сюда с ?focus=search.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('focus') === 'search') searchRef.current?.focus();
  }, []);

  const update = (patch: Partial<Filters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setLimit(PAGE);
  };

  const q = query.trim().toLocaleLowerCase();
  const running = useMemo(() => (events ?? []).filter(isRunning), [events]);

  // Счётчики плиток — по всем фильтрам, кроме самого вида события.
  const typeCounts = useMemo(() => {
    const base = running.filter((event) => matches(event, { ...filters, type: 'all' }, q, savedIds, lang));
    const count = (type: EventType | 'all') => (type === 'all' ? base : base.filter((event) => event.type === type)).length;
    return { all: count('all'), ...Object.fromEntries(EVENT_TYPES.map((type) => [type.id, count(type.id)])) } as Record<
      EventType | 'all',
      number
    >;
  }, [running, filters, q, savedIds, lang]);

  // Предметы, которые вообще встречаются в афише: пустые чекбоксы ни к чему.
  const subjectCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const event of running) if (event.subjectId) map.set(event.subjectId, (map.get(event.subjectId) ?? 0) + 1);
    return EVENT_SUBJECTS.filter((subject) => map.has(subject.id)).map((subject) => ({ ...subject, count: map.get(subject.id)! }));
  }, [running]);

  if (events === null) {
    return (
      <div className="mx-auto max-w-[1360px] space-y-4 px-4 py-6 sm:px-6 lg:py-8">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-12" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-28 sm:h-72" />
          ))}
        </div>
      </div>
    );
  }

  const found = running.filter((event) => matches(event, filters, q, savedIds, lang));
  const sorted = [...found].sort((a, b) =>
    sort === 'new'
      ? (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
      : a.registrationDeadline.localeCompare(b.registrationDeadline),
  );
  /*
    Сначала то, что горит, дальше по месяцам срока: «Январь», «Февраль».
    Месяц с одним событием склеиваем со следующим, чтобы ряд не пустовал.
    Число у заголовка считается по всему найденному, а не по показанной части.
  */
  const groups: { id: string; title: string; list: SchoolEvent[]; total: number }[] = [];
  for (const [index, event] of sorted.entries()) {
    const id = sort === 'new' ? 'new' : daysLeftUntil(event.registrationDeadline) <= 7 ? 'week' : event.registrationDeadline.slice(0, 7);
    let group = groups.at(-1);
    if (group?.id !== id) {
      const title = id === 'new' ? '' : id === 'week' ? t.thisWeek : monthTitle(id, lang);
      if (group && group.total === 1 && group.id !== 'week') {
        group.id = id;
        group.title += `, ${lang === 'en' ? title : title.toLocaleLowerCase()}`;
      } else {
        group = { id, title, list: [], total: 0 };
        groups.push(group);
      }
    }
    group!.total += 1;
    if (index < limit) group!.list.push(event);
  }
  const past = events
    .filter((event) => !isRunning(event) && matches(event, { ...filters, grade: null }, q, savedIds, lang))
    .sort((a, b) => b.registrationDeadline.localeCompare(a.registrationDeadline));

  const organizers = new Set(running.map((event) => event.organizer).filter(Boolean)).size;
  const activeCount =
    (filters.grade ? 1 : 0) +
    (filters.subjects.length ? 1 : 0) +
    (filters.format !== 'any' ? 1 : 0) +
    (filters.free ? 1 : 0) +
    (filters.verified ? 1 : 0) +
    (filters.week ? 1 : 0) +
    (filters.mine ? 1 : 0);
  const resetFilters = () => update({ ...NO_FILTERS });

  // Только то, чего нет среди быстрых фильтров: те и так видны нажатыми.
  const activeChips: { label: string; clear: () => void }[] = [];
  if (filters.grade && filters.grade !== studentGrade) activeChips.push({ label: t.gradeChip(filters.grade), clear: () => update({ grade: null }) });
  if (filters.subjects.length)
    activeChips.push({
      label: filters.subjects.map((id) => EVENT_SUBJECTS.find((s) => s.id === id)?.title[lang] ?? id).join(', '),
      clear: () => update({ subjects: [] }),
    });
  if (filters.format === 'offline') activeChips.push({ label: t.formats[filters.format], clear: () => update({ format: 'any' }) });
  if (filters.verified) activeChips.push({ label: t.onlyVerified, clear: () => update({ verified: false }) });

  const grid = (list: SchoolEvent[]) => (
    <motion.div
      layout="position"
      className={
        view === 'row'
          ? 'grid gap-3 lg:grid-cols-2'
          : `grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 ${filtersOpen ? '' : 'xl:grid-cols-4'}`
      }
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {list.map((event) => (
          <motion.div
            key={event.id}
            layout="position"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
            transition={ENTER}
            className="h-full min-w-0"
          >
            <EventCard
              event={event}
              lang={lang}
              variant={view ?? 'auto'}
              morph
              saved={guest || !savedIds ? null : savedIds.has(event.id)}
              onToggleSave={() => void toggleSaved(event.id)}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  );

  // Самые частые фильтры всегда на виду: одно нажатие вместо панели.
  const quick: { id: string; label: string; icon: IconName; on: boolean; toggle: () => void }[] = [
    ...(studentGrade
      ? [
          {
            id: 'grade',
            label: t.myGrade(studentGrade),
            icon: 'backpack' as const,
            on: filters.grade === studentGrade,
            toggle: () => update({ grade: filters.grade === studentGrade ? null : studentGrade }),
          },
        ]
      : []),
    { id: 'week', label: t.closingWeek, icon: 'clock', on: filters.week, toggle: () => update({ week: !filters.week }) },
    {
      id: 'online',
      label: t.formats.online,
      icon: 'monitor',
      on: filters.format === 'online',
      toggle: () => update({ format: filters.format === 'online' ? 'any' : 'online' }),
    },
    { id: 'free', label: t.onlyFree, icon: 'check', on: filters.free, toggle: () => update({ free: !filters.free }) },
    ...(guest ? [] : [{ id: 'mine', label: t.onlyMine, icon: 'bookmark' as const, on: filters.mine, toggle: () => update({ mine: !filters.mine }) }]),
  ];

  const panel = (
    <FilterPanel
      t={t}
      lang={lang}
      filters={filters}
      update={update}
      subjects={subjectCounts}
      signedIn={!guest}
      onReset={resetFilters}
    />
  );

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:py-10">
      {/* --- Заголовок --- */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[36px] leading-none text-ink sm:text-[52px]">{t.title}</h1>
          <p className="mt-2.5 text-[15px] text-ink-3">{t.summary(running.length, organizers)}</p>
        </div>
        {canPropose(profile?.role) && (
          <Link
            href="/events/new"
            aria-label={isStaff(profile?.role) ? t.add : t.propose}
            className="t-lift inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-surface px-3.5 text-sm font-bold text-ink outline-none hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-brand sm:px-5"
          >
            <Icon name="plus" size={17} />
            <span className="hidden sm:inline">{isStaff(profile?.role) ? t.add : t.propose}</span>
          </Link>
        )}
      </header>

      {/* --- Поиск --- */}
      <label className="relative mt-6 flex items-center">
        <Icon name="search" size={20} className="pointer-events-none absolute left-5 text-brand-ink" />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setLimit(PAGE);
          }}
          placeholder={t.search}
          aria-label={t.search}
          data-search-input
          className="h-14 w-full rounded-full bg-surface pl-[52px] pr-5 text-base font-medium text-ink outline-none transition-shadow placeholder:font-normal placeholder:text-ink-3 focus:shadow-[inset_0_0_0_2px_var(--brand),var(--shadow-2)]"
        />
      </label>

      {/* --- Вид события: плашка переезжает к выбранному --- */}
      <div role="group" aria-label={t.types} className="aj-rail -mx-4 mt-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {(['all', ...EVENT_TYPES.map((type) => type.id)] as const).map((id) => {
          const active = filters.type === id;
          const meta = EVENT_TYPES.find((type) => type.id === id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => update({ type: id })}
              aria-pressed={active}
              className={`relative isolate inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-bold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${
                active ? 'text-on-marker' : 'text-ink-2 hover:text-ink'
              }`}
            >
              {active && <NavPill id="events-type" className="rounded-full" />}
              {meta && <Icon name={meta.icon} size={17} />}
              {meta ? meta.title[lang] : t.all}
              <span className={`text-[13px] font-semibold ${active ? 'opacity-80' : 'text-ink-3'}`}>{typeCounts[id]}</span>
            </button>
          );
        })}
      </div>

      {/* --- Быстрые фильтры, все фильтры, порядок и вид --- */}
      <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div role="group" aria-label={t.quick} className="aj-rail -mx-4 flex min-w-0 flex-1 gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:px-0">
          {quick.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={chip.toggle}
              aria-pressed={chip.on}
              className={`t-lift inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${
                chip.on ? 'bg-brand-soft text-brand-ink' : 'bg-surface text-ink-2 hover:text-ink'
              }`}
            >
              <Icon name={chip.on ? 'check' : chip.icon} size={16} />
              {chip.label}
            </button>
          ))}
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => (window.matchMedia('(min-width: 1024px)').matches ? setFiltersOpen((value) => !value) : setSheet(true))}
            aria-expanded={filtersOpen || sheet}
            className={`t-lift inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              filtersOpen || activeCount ? 'bg-brand-soft text-brand-ink' : 'bg-surface text-ink-2 hover:text-ink'
            }`}
          >
            <Icon name="sliders" size={16} />
            {t.filters}
            {activeCount > 0 && ` · ${activeCount}`}
          </button>
          <SortSelect t={t} sort={sort} setSort={setSort} />
          <ViewToggle t={t} view={view} setView={setView} />
        </div>
      </div>

      {/* --- Фильтры слева и лента --- */}
      <div className={`mt-7 ${filtersOpen ? 'lg:grid lg:grid-cols-[256px_minmax(0,1fr)] lg:items-start lg:gap-5' : ''}`}>
        {filtersOpen && (
          <aside className="t-row-in sticky top-[88px] hidden rounded-[var(--radius-card)] bg-surface p-5 lg:block">
            <FilterPanel
              t={t}
              lang={lang}
              filters={filters}
              update={update}
              subjects={subjectCounts}
              signedIn={!guest}
              onReset={resetFilters}
              onClose={() => setFiltersOpen(false)}
            />
          </aside>
        )}

        <div className="min-w-0">
          {(activeChips.length > 0 || q) && (
            <div className="mb-4 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-sm font-semibold text-ink-900">{t.found(found.length)}</span>
              {activeChips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={chip.clear}
                  className="t-lift inline-flex h-8 items-center gap-1 rounded-full bg-brand-soft pl-3 pr-2 text-[13px] font-semibold text-brand-ink hover:opacity-80"
                >
                  {chip.label}
                  <Icon name="close" size={13} />
                </button>
              ))}
            </div>
          )}

          {found.length === 0 ? (
            <EmptyState
              icon="calendar"
              title={activeCount || q || filters.type !== 'all' ? t.emptyFiltered : t.empty}
              description=""
              action={
                activeCount || q || filters.type !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      update({ type: 'all', ...NO_FILTERS });
                    }}
                    className="text-sm font-semibold text-brand-ink hover:underline"
                  >
                    {t.resetAll}
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-10">
              {groups.filter((group) => group.list.length > 0).map((group) => (
                <section key={group.id}>
                  {group.title && <SectionTitle hot={group.id === 'week'} title={group.title} count={group.total} />}
                  {grid(group.list)}
                </section>
              ))}
            </div>
          )}

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            {sorted.length > limit && (
              <button
                type="button"
                onClick={() => setLimit((value) => value + PAGE)}
                className="t-lift inline-flex h-12 items-center rounded-full bg-surface px-6 text-[15px] font-bold text-ink hover:bg-brand-soft"
              >
                {t.showMore(Math.min(PAGE, sorted.length - limit))}
              </button>
            )}
            {past.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPast((value) => !value)}
                className="inline-flex h-12 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold text-ink-3 hover:text-ink-900"
              >
                <Icon name="clock" size={16} />
                {showPast ? t.hidePast : t.showPast(past.length)}
              </button>
            )}
          </div>

          {showPast && past.length > 0 && (
            <section className="mt-6">
              <SectionTitle title={t.past} count={past.length} />
              {grid(past)}
            </section>
          )}
        </div>
      </div>

      {/* --- Шторка фильтров на телефоне --- */}
      {sheet && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <button
            type="button"
            aria-label={t.close}
            data-nopress
            onClick={() => setSheet(false)}
            className="t-sheet-backdrop absolute inset-0 bg-[#031826]/55"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.filters}
            className="t-sheet absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[28px] bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2.5"
          >
            <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-line-2" />
            {panel}
            <button
              type="button"
              onClick={() => setSheet(false)}
              className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-marker text-[15px] font-bold text-on-marker"
            >
              {t.apply(found.length)}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

type T = (typeof TEXT)['ru'];

function SectionTitle({ title, count, hot = false }: { title: string; count: number; hot?: boolean }) {
  return (
    <h2 className="mb-4 flex items-center gap-2.5 text-[22px] font-extrabold tracking-[-0.02em] text-ink sm:text-[26px]">
      {hot && <span aria-hidden className="t-live-dot h-2.5 w-2.5 rounded-full bg-hot" />}
      {title}
      <span className="font-semibold text-ink-3">{count}</span>
    </h2>
  );
}

function SortSelect({ t, sort, setSort }: { t: T; sort: Sort; setSort: (s: Sort) => void }) {
  return (
    <label className="relative inline-flex h-10 min-w-0 items-center rounded-full bg-surface px-4 text-sm focus-within:ring-2 focus-within:ring-brand">
      <span className="mr-1.5 hidden text-ink-3 sm:inline">{t.sortLabel}</span>
      <select
        value={sort}
        onChange={(event) => setSort(event.target.value as Sort)}
        aria-label={t.sortLabel}
        className="min-w-0 cursor-pointer appearance-none truncate bg-transparent pr-5 font-semibold text-ink outline-none"
      >
        <option value="deadline">{t.sortDeadline}</option>
        <option value="new">{t.sortNew}</option>
      </select>
      <Icon name="chevron-down" size={14} className="pointer-events-none absolute right-3 text-ink-3" />
    </label>
  );
}

/** Пока вид не выбран, карточка сама решает: строка на телефоне, картинка на ПК. */
function ViewToggle({ t, view, setView }: { t: T; view: View | null; setView: (v: View) => void }) {
  const items: { id: View; icon: 'grid' | 'list'; label: string; on: string }[] = [
    { id: 'card', icon: 'grid', label: t.cards, on: 'sm:bg-brand-soft sm:text-brand-ink' },
    { id: 'row', icon: 'list', label: t.list, on: 'max-sm:bg-brand-soft max-sm:text-brand-ink' },
  ];
  return (
    <div className="ml-auto flex h-10 shrink-0 rounded-full bg-surface p-1" role="group">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => setView(item.id)}
          aria-pressed={view === item.id}
          aria-label={item.label}
          title={item.label}
          className={`grid h-8 w-9 place-items-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand ${
            view === item.id ? 'bg-brand-soft text-brand-ink' : `text-ink-3 hover:text-ink ${view === null ? item.on : ''}`
          }`}
        >
          <Icon name={item.icon} size={16} />
        </button>
      ))}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1.5 text-sm text-ink-2">
      {label}
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className="relative h-6 w-10 shrink-0 rounded-full bg-line-2 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500"
      />
    </label>
  );
}

function FilterPanel({
  t,
  lang,
  filters,
  update,
  subjects,
  signedIn,
  onReset,
  onClose,
}: {
  t: T;
  lang: Language;
  filters: Filters;
  update: (patch: Partial<Filters>) => void;
  subjects: { id: string; title: Record<Language, string>; count: number }[];
  signedIn: boolean;
  onReset: () => void;
  /** Есть — в шапке крестик «Скрыть фильтры» (колонка на ПК). */
  onClose?: () => void;
}) {
  const [allSubjects, setAllSubjects] = useState(false);
  const visibleSubjects = allSubjects ? subjects : subjects.slice(0, 6);
  const label = 'mb-2 text-[13px] font-semibold text-ink-3';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-ink-900">{t.filters}</h2>
        <span className="flex items-center gap-2">
          <button type="button" onClick={onReset} className="text-sm font-semibold text-brand-ink hover:underline">
            {t.reset}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              title={t.close}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink-900"
            >
              <Icon name="close" size={15} />
            </button>
          )}
        </span>
      </div>

      <div>
        <p className={label}>{t.grade}</p>
        <div className="grid grid-cols-5 gap-1.5">
          {GRADES.map((grade) => (
            <button
              key={grade}
              type="button"
              onClick={() => update({ grade: filters.grade === grade ? null : grade })}
              aria-pressed={filters.grade === grade}
              className={`h-9 rounded-[14px] text-sm font-semibold tabular-nums transition-colors ${
                filters.grade === grade ? 'bg-marker text-on-marker' : 'bg-surface-2 text-ink-2 hover:text-ink-900'
              }`}
            >
              {grade}
            </button>
          ))}
        </div>
      </div>

      {subjects.length > 0 && (
        <div>
          <p className={label}>{t.subject}</p>
          <ul className="space-y-0.5">
            {visibleSubjects.map((subject) => {
              const checked = filters.subjects.includes(subject.id);
              return (
                <li key={subject.id}>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg py-1.5 text-sm text-ink-2 hover:text-ink-900">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        update({
                          subjects: checked ? filters.subjects.filter((id) => id !== subject.id) : [...filters.subjects, subject.id],
                        })
                      }
                      className="h-4 w-4 rounded accent-[var(--brand)]"
                    />
                    <span className="min-w-0 flex-1 truncate">{subject.title[lang]}</span>
                    <span className="text-xs tabular-nums text-ink-3">{subject.count}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          {subjects.length > 6 && (
            <button
              type="button"
              onClick={() => setAllSubjects((value) => !value)}
              className="mt-1 text-sm font-semibold text-brand-ink hover:underline"
            >
              {allSubjects ? t.lessSubjects : t.moreSubjects(subjects.length - 6)}
            </button>
          )}
        </div>
      )}

      <div>
        <p className={label}>{t.format}</p>
        <div className="flex rounded-[14px] bg-surface-2 p-0.5">
          {(['any', 'online', 'offline'] as const).map((format) => (
            <button
              key={format}
              type="button"
              onClick={() => update({ format })}
              aria-pressed={filters.format === format}
              className={`h-8 flex-1 rounded-[8px] text-xs font-semibold transition-colors ${
                filters.format === format ? 'bg-raised text-ink-900 shadow-[var(--shadow-1)]' : 'text-ink-3 hover:text-ink-900'
              }`}
            >
              {t.formats[format]}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-line pt-3">
        <Toggle label={t.onlyFree} checked={filters.free} onChange={(free) => update({ free })} />
        <Toggle label={t.onlyVerified} checked={filters.verified} onChange={(verified) => update({ verified })} />
        {signedIn && <Toggle label={t.onlyMine} checked={filters.mine} onChange={(mine) => update({ mine })} />}
      </div>
    </div>
  );
}

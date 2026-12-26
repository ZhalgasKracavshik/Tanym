'use client';

/**
 * Афиша: олимпиады, конкурсы, школьные события и курсы.
 *
 * Главное на экране — срок. Ученик из области чаще проигрывает не в
 * знаниях, а в том, что узнал об олимпиаде после закрытия регистрации.
 * Поэтому лента делится на «Закроются за неделю» и «Дальше по
 * сроку», а у каждой карточки срок и число дней — самый заметный факт.
 *
 * Раскладка как в макете:
 *  - ПК: поиск, сортировка и вид сверху; плитки категорий со счётчиками;
 *    слева фильтры (класс, предмет, формат, переключатели), справа лента;
 *  - телефон: поиск, чипы категорий, кнопка «Фильтры» открывает шторку,
 *    карточки строками — в экран входит 4–5 событий.
 */

import { dateFormat } from '@/lib/dateFormat';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from '@/lib/navigation';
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
import { LoadFailed } from '@/components/LoadFailed';
import { Button, ButtonLink, EmptyState, IconButton, Skeleton } from '@/components/ui';
import { CheckRow, FieldShell, SearchField, SelectBox, SwitchRow } from '@/components/ui/fields';
import { PageHeader } from '@/components/ui/PageHeader';
import { Chip, Segmented } from '@/components/ui/Segmented';
import { Sheet } from '@/components/ui/Sheet';
import { CountBadge } from '@/components/ui/CountBadge';
import { EventCard } from '@/components/EventCard';
import { AnimatePresence, motion } from 'framer-motion';
import { ENTER } from '@/lib/motion-config';
import { usePublishedEventsState, useSavedEvents } from '@/lib/supabase/events';
import { useFamily } from '@/lib/supabase/family';
import { eventScore, finder, type Find } from '@/lib/search';
import { useMedia } from '@/lib/useMedia';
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
  childGrade: (names: string, n: number) => string;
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
  emptyText: string;
  emptyFilteredText: string;
  onlyPast: string;
  onlyPastText: string;
  openNow: string;
  failTitle: string;
  view: string;
  remove: (label: string) => string;
}> = {
  ru: {
    title: 'Афиша',
    summary: (e, o) =>
      `${e} ${pluralRu(e, 'открытое событие', 'открытых события', 'открытых событий')} от ${o} ${pluralRu(o, 'организатора', 'организаторов', 'организаторов')}. Сроки сверяет модератор`,
    propose: 'Предложить событие',
    add: 'Добавить событие',
    search: 'Найти событие',
    sortDeadline: 'Скоро закрываются',
    sortNew: 'Сначала новые',
    sortLabel: 'Порядок',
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
    thisWeek: 'Закроются за неделю',
    closingWeek: 'Успеть за неделю',
    myGrade: (n) => `Мой ${n} класс`,
    childGrade: (names, n) => `${names}: ${n} класс`,
    quick: 'Быстрые фильтры',
    types: 'Вид события',
    showMore: (n) => `Показать ещё ${n}`,
    past: 'Прошедшие и закрытые',
    showPast: (n) => `Прошедшие события, ${n}`,
    hidePast: 'Скрыть прошедшие',
    empty: 'Открытых событий сейчас нет',
    emptyFiltered: 'Ничего не нашлось',
    resetAll: 'Сбросить фильтры',
    apply: (n) => `Показать ${n} ${pluralRu(n, 'событие', 'события', 'событий')}`,
    close: 'Скрыть фильтры',
    emptyText: 'Как только организаторы откроют регистрацию, событие появится здесь со сроком заявки.',
    emptyFilteredText: 'Можно поискать другим словом или снять часть фильтров.',
    onlyPast: 'Среди открытых ничего нет',
    onlyPastText: 'Нашлись события, запись на которые уже закрыта. Они ниже.',
    openNow: 'Запись сейчас идёт по этим предметам',
    failTitle: 'Афиша не загрузилась',
    view: 'Вид списка',
    remove: (label) => `Убрать фильтр: ${label}`,
  },
  kk: {
    title: 'Афиша',
    summary: (e, o) => `${o} ұйымдастырушыдан ${e} ашық іс-шара. Мерзімдерді модератор тексереді`,
    propose: 'Іс-шара ұсыну',
    add: 'Іс-шара қосу',
    search: 'Іс-шараны табу',
    sortDeadline: 'Жақында жабылады',
    sortNew: 'Алдымен жаңалары',
    sortLabel: 'Реті',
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
    thisWeek: 'Бір аптада жабылады',
    closingWeek: 'Бір аптада үлгеру',
    myGrade: (n) => `Менің ${n}-сыныбым`,
    childGrade: (names, n) => `${names}: ${n}-сынып`,
    quick: 'Жылдам сүзгілер',
    types: 'Іс-шара түрі',
    showMore: (n) => `Тағы ${n} көрсету`,
    past: 'Өткен және жабылған',
    showPast: (n) => `Өткен іс-шаралар, ${n}`,
    hidePast: 'Өткендерін жасыру',
    empty: 'Қазір ашық іс-шаралар жоқ',
    emptyFiltered: 'Ештеңе табылмады',
    resetAll: 'Сүзгілерді тазарту',
    apply: (n) => `${n} іс-шараны көрсету`,
    close: 'Сүзгілерді жасыру',
    emptyText: 'Ұйымдастырушылар тіркеуді ашқанда, іс-шара өтінім мерзімімен осында шығады.',
    emptyFilteredText: 'Басқа сөзбен іздеуге немесе сүзгілердің бірін алып тастауға болады.',
    onlyPast: 'Ашық іс-шаралар арасында жоқ',
    onlyPastText: 'Тіркеуі жабылған іс-шаралар табылды. Олар төменде.',
    openNow: 'Қазір мына пәндер бойынша тіркеу жүріп жатыр',
    failTitle: 'Афиша жүктелмеді',
    view: 'Тізім көрінісі',
    remove: (label) => `Сүзгіні алып тастау: ${label}`,
  },
  en: {
    title: 'Events',
    summary: (e, o) => `${e} open ${e === 1 ? 'event' : 'events'} from ${o} ${o === 1 ? 'organiser' : 'organisers'}. Deadlines are checked by moderators`,
    propose: 'Suggest an event',
    add: 'Add event',
    search: 'Find an event',
    sortDeadline: 'Closing soon',
    sortNew: 'Newest first',
    sortLabel: 'Order',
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
    thisWeek: 'Closing within a week',
    closingWeek: 'Closing in a week',
    myGrade: (n) => `My grade ${n}`,
    childGrade: (names, n) => `${names}: grade ${n}`,
    quick: 'Quick filters',
    types: 'Event type',
    showMore: (n) => `Show ${n} more`,
    past: 'Past and closed',
    showPast: (n) => `Past events, ${n}`,
    hidePast: 'Hide past events',
    empty: 'No open events right now',
    emptyFiltered: 'Nothing found',
    resetAll: 'Reset filters',
    apply: (n) => `Show ${n} ${n === 1 ? 'event' : 'events'}`,
    close: 'Hide filters',
    emptyText: 'As soon as organisers open registration, the event will appear here with its deadline.',
    emptyFilteredText: 'Try another word or remove some of the filters.',
    onlyPast: 'Nothing open right now',
    onlyPastText: 'We found events whose registration is closed. They are below.',
    openNow: 'Open right now in these subjects',
    failTitle: 'Events did not load',
    view: 'List view',
    remove: (label) => `Remove filter: ${label}`,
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

/*
  Фильтры живут в адресе (/events?subject=math&grade=9): открыл событие,
  вернулся назад — подборка на месте, а ссылку на неё можно отправить другу.
  Класс ученика подставляется сам, поэтому «любой класс» пишется явно.
*/
interface Query {
  filters: Filters;
  text: string;
  sort: Sort;
}

function readQuery(params: URLSearchParams, studentGrade: number | null): Query {
  const type = params.get('type');
  const grade = params.get('grade');
  const format = params.get('format');
  const subjects = (params.get('subject') ?? '').split(',').filter((id) => EVENT_SUBJECTS.some((item) => item.id === id));
  const number = Number(grade);
  return {
    filters: {
      type: EVENT_TYPES.some((item) => item.id === type) ? (type as EventType) : 'all',
      grade: grade === 'all' ? null : number >= 1 && number <= 12 ? number : studentGrade,
      subjects,
      format: format === 'online' || format === 'offline' ? format : 'any',
      free: params.has('free'),
      verified: params.has('verified'),
      mine: params.has('mine'),
      week: params.has('week'),
    },
    text: (params.get('q') ?? '').slice(0, 80),
    sort: params.get('sort') === 'new' ? 'new' : 'deadline',
  };
}

function writeQuery({ filters, text, sort }: Query, studentGrade: number | null): string {
  const params = new URLSearchParams();
  if (text.trim()) params.set('q', text.trim());
  if (filters.type !== 'all') params.set('type', filters.type);
  if (filters.grade !== studentGrade) params.set('grade', filters.grade ? String(filters.grade) : 'all');
  if (filters.subjects.length) params.set('subject', filters.subjects.join(','));
  if (filters.format !== 'any') params.set('format', filters.format);
  for (const key of ['free', 'verified', 'mine', 'week'] as const) if (filters[key]) params.set(key, '1');
  if (sort !== 'deadline') params.set('sort', sort);
  return params.toString();
}

function matches(event: SchoolEvent, f: Filters, find: Find, savedIds: Set<string> | null): boolean {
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
  return eventScore(event, find) > 0;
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
  // Адрес читает useSearchParams, ему нужна граница Suspense.
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Events />
    </Suspense>
  );
}

function ListSkeleton() {
  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:py-10" aria-hidden>
      <Skeleton className="h-11 w-48" />
      <Skeleton className="mt-7 h-[50px] !rounded-full" />
      <Skeleton className="mt-3 h-[52px] w-full max-w-[560px]" />
      <div className="mt-8 grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-28 !rounded-[var(--radius-card)] sm:h-80" />
        ))}
      </div>
    </div>
  );
}

function Events() {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const { profile, isSignedIn, loading: authLoading } = useSchoolAuth();
  const guest = !authLoading && !isSignedIn;
  const { ids: savedIds, toggle: toggleSaved } = useSavedEvents();
  const { events, error, retry } = usePublishedEventsState();
  const wide = useMedia('(min-width: 1024px)');

  /*
    Ученику класс выставлен сразу: афиша «для 9 класса» полезнее общей,
    а снять фильтр — одно нажатие на «Мой 9 класс».
  */
  const studentGrade = profile?.role === 'student' ? profile.grade : null;
  // Родителю те же классы стоят быстрыми фильтрами: «Дамир: 10 класс». Одногодки делят один.
  const { members: children, failed: noFamily } = useFamily(profile?.role === 'parent');
  const childGrades = new Map<number, string[]>();
  for (const child of children ?? []) if (child.grade) childGrades.set(child.grade, [...(childGrades.get(child.grade) ?? []), child.name.split(' ')[0]]);
  const search = useSearchParams().toString();
  const [initial] = useState(() => readQuery(new URLSearchParams(search), studentGrade));
  const [filters, setFilters] = useState<Filters>(initial.filters);
  const [query, setQuery] = useState(initial.text);
  const [sort, setSort] = useState<Sort>(initial.sort);
  const [view, setView] = useState<View | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [showPast, setShowPast] = useState(false);
  /*
    Фильтры на ПК — по кнопке, а не постоянной колонкой: большинство просто
    листает афишу, и колонка отнимала треть ширины у карточек. Нужно —
    нажали «Фильтры» и настроили; активные фильтры видны чипами всегда.
  */
  const [filtersOpen, setFiltersOpen] = useState(false);
  const searchBox = useRef<HTMLDivElement>(null);

  // Адрес сменился не нами (поиск в шапке, ссылка на предмет): берём новый.
  const written = writeQuery({ filters, text: query, sort }, studentGrade);
  const [seen, setSeen] = useState(search);
  if (search !== seen) {
    setSeen(search);
    if (search !== written) {
      const next = readQuery(new URLSearchParams(search), studentGrade);
      setFilters(next.filters);
      setQuery(next.text);
      setSort(next.sort);
      setLimit(PAGE);
    }
  }
  useEffect(() => {
    if (written === window.location.search.slice(1)) return;
    // Печатают — пишем, когда закончили: Safari ограничивает частоту replaceState.
    const id = window.setTimeout(() => {
      window.history.replaceState(null, '', `${window.location.pathname}${written ? `?${written}` : ''}`);
    }, 250);
    return () => window.clearTimeout(id);
  }, [written]);

  // Лупа в верхней полосе телефона ведёт сюда с ?focus=search.
  const wantsFocus = useRef(new URLSearchParams(search).get('focus') === 'search');
  const ready = events !== null;
  useEffect(() => {
    if (!ready || !wantsFocus.current) return;
    wantsFocus.current = false;
    searchBox.current?.querySelector('input')?.focus();
  }, [ready]);

  const update = (patch: Partial<Filters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setLimit(PAGE);
  };

  const q = query.trim();
  const find = useMemo(() => finder(q), [q]);
  const running = useMemo(() => (events ?? []).filter(isRunning), [events]);

  // Счётчики плиток — по всем фильтрам, кроме самого вида события.
  const typeCounts = useMemo(() => {
    const base = running.filter((event) => matches(event, { ...filters, type: 'all' }, find, savedIds));
    const count = (type: EventType | 'all') => (type === 'all' ? base : base.filter((event) => event.type === type)).length;
    return { all: count('all'), ...Object.fromEntries(EVENT_TYPES.map((type) => [type.id, count(type.id)])) } as Record<
      EventType | 'all',
      number
    >;
  }, [running, filters, find, savedIds]);

  // Предметы, которые вообще встречаются в афише: пустые чекбоксы ни к чему.
  const subjectCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const event of running) if (event.subjectId) map.set(event.subjectId, (map.get(event.subjectId) ?? 0) + 1);
    return EVENT_SUBJECTS.filter((subject) => map.has(subject.id)).map((subject) => ({ ...subject, count: map.get(subject.id)! }));
  }, [running]);

  if (events === null) return <ListSkeleton />;
  if (error) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:py-10">
        <PageHeader title={t.title} className="mb-6" />
        <LoadFailed title={t.failTitle} onRetry={retry} guestCasual />
      </div>
    );
  }

  const found = running.filter((event) => matches(event, filters, find, savedIds));
  // Ищут словами — ближе к запросу выше, а при равенстве решает срок.
  const near = new Map(q ? found.map((event) => [event.id, Math.round(eventScore(event, find) * 10)]) : []);
  const sorted = [...found].sort((a, b) =>
    sort === 'new'
      ? (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
      : (near.get(b.id) ?? 0) - (near.get(a.id) ?? 0) || a.registrationDeadline.localeCompare(b.registrationDeadline),
  );
  /*
    Сначала то, что горит, дальше по месяцам срока: «Январь», «Февраль».
    У найденного по словам порядок свой, и месяцы его порвали бы.
    Месяц с одним событием склеиваем со следующим, чтобы ряд не пустовал.
    Число у заголовка считается по всему найденному, а не по показанной части.
  */
  const groups: { id: string; title: string; list: SchoolEvent[]; total: number }[] = [];
  for (const [index, event] of sorted.entries()) {
    const id = q || sort === 'new' ? 'flat' : daysLeftUntil(event.registrationDeadline) <= 7 ? 'week' : event.registrationDeadline.slice(0, 7);
    let group = groups.at(-1);
    if (group?.id !== id) {
      const title = id === 'flat' ? '' : id === 'week' ? t.thisWeek : monthTitle(id, lang);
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
    .filter((event) => !isRunning(event) && matches(event, { ...filters, grade: null }, find, savedIds))
    .sort((a, b) => b.registrationDeadline.localeCompare(a.registrationDeadline));
  // Искали словом, а запись уже закрыта: показываем сразу, а не прячем за кнопкой.
  const onlyPast = q !== '' && found.length === 0 && past.length > 0;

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
  if (filters.grade && filters.grade !== studentGrade && !childGrades.has(filters.grade)) activeChips.push({ label: t.gradeChip(filters.grade), clear: () => update({ grade: null }) });
  if (filters.subjects.length)
    activeChips.push({
      label: filters.subjects.map((id) => EVENT_SUBJECTS.find((s) => s.id === id)?.title[lang] ?? id).join(', '),
      clear: () => update({ subjects: [] }),
    });
  if (filters.format === 'offline') activeChips.push({ label: t.formats[filters.format], clear: () => update({ format: 'any' }) });
  if (filters.verified) activeChips.push({ label: t.onlyVerified, clear: () => update({ verified: false }) });

  /* lead: первый раздел из одного-двух событий. Обычные карточки оставили бы
     в нём пустой ряд, поэтому они ложатся во всю ширину. */
  const grid = (list: SchoolEvent[], lead = false) => (
    <motion.div
      layout="position"
      className={
        view === 'row'
          ? 'grid gap-3 lg:grid-cols-2'
          : lead
            ? `grid gap-3 sm:gap-5 ${list.length === 2 ? 'sm:grid-cols-2' : ''}`
            : `grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 ${filtersOpen && wide ? '' : 'xl:grid-cols-4'}`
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
            className="@container h-full min-w-0"
          >
            <EventCard
              event={event}
              lang={lang}
              variant={lead && view !== 'row' ? 'wide' : (view ?? 'auto')}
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
    ...[...childGrades].map(([grade, names]) => ({
      id: `grade-${grade}`,
      label: t.childGrade(names.join(', '), grade),
      icon: 'backpack' as const,
      on: filters.grade === grade,
      toggle: () => update({ grade: filters.grade === grade ? null : grade }),
    })),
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

  const filtered = activeCount > 0 || q !== '' || filters.type !== 'all';
  const panel = <FilterPanel t={t} lang={lang} filters={filters} update={update} subjects={subjectCounts} signedIn={!guest} />;

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:py-10">
      {/* --- Заголовок --- */}
      <PageHeader
        title={t.title}
        text={t.summary(running.length, organizers)}
        action={canPropose(profile?.role) ? { href: '/events/new', label: isStaff(profile?.role) ? t.add : t.propose } : undefined}
      />

      {/* --- Поиск и все фильтры: рядом, под большим пальцем --- */}
      <div ref={searchBox} className="mt-6 flex gap-2">
        <SearchField
          value={query}
          onChange={(text) => {
            setQuery(text);
            setLimit(PAGE);
          }}
          label={t.search}
          className="min-w-0 flex-1"
        />
        <button
          type="button"
          onClick={() => setFiltersOpen((value) => !value)}
          aria-expanded={filtersOpen}
          aria-label={activeCount ? `${t.filters}: ${activeCount}` : t.filters}
          className={`relative inline-flex h-[50px] min-w-[50px] shrink-0 items-center justify-center gap-2 rounded-full px-3.5 text-[15px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-brand sm:px-5 ${
            filtersOpen ? 'bg-brand-soft text-brand-ink' : 'bg-surface text-ink hover:bg-brand-soft'
          }`}
        >
          <Icon name="sliders" size={19} />
          <span className="max-sm:hidden">{t.filters}</span>
          <CountBadge count={activeCount} className="max-sm:absolute max-sm:-right-0.5 max-sm:-top-0.5" />
        </button>
      </div>

      {/* --- Вид события: плашка переезжает к выбранному --- */}
      <Segmented
        className="mt-3"
        label={t.types}
        value={filters.type}
        onChange={(type) => update({ type })}
        options={[
          { value: 'all' as EventType | 'all', label: t.all, count: typeCounts.all },
          ...EVENT_TYPES.filter((type) => type.id === filters.type || running.some((event) => event.type === type.id)).map((type) => ({ value: type.id as EventType | 'all', label: type.title[lang], count: typeCounts[type.id] })),
        ]}
      />

      {/* --- Самые частые фильтры в одно нажатие --- */}
      <div role="group" aria-label={t.quick} className="aj-rail -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
        {/* Место под «Дамир: 10 класс»: иначе соседние фильтры уезжали из-под пальца. */}
        {profile?.role === 'parent' && !children && !noFamily && <Skeleton className="h-10 w-40 shrink-0 !rounded-full pointer-coarse:h-11" />}
        {quick.map((chip) => (
          <Chip key={chip.id} selected={chip.on} onClick={chip.toggle} icon={chip.icon}>
            {chip.label}
          </Chip>
        ))}
      </div>

      {/* --- Фильтры слева и лента --- */}
      <div className={`mt-6 ${filtersOpen ? 'lg:grid lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start lg:gap-6' : ''}`}>
        {filtersOpen && wide && (
          <aside className="aj-slide sticky top-[88px] max-h-[calc(100dvh-104px)] overflow-y-auto rounded-[var(--radius-card)] bg-surface p-5" style={{ ['--from' as string]: '-20px' }}>
            <div className="-mr-2 -mt-1 mb-2 flex items-center justify-between">
              <h2 className="text-[17px] font-bold text-ink">{t.filters}</h2>
              <span className="flex items-center">
                {activeCount > 0 && (
                  <Button variant="ghost" size="sm" onClick={resetFilters}>
                    {t.reset}
                  </Button>
                )}
                <IconButton icon="close" label={t.close} size={40} iconSize={18} data-tip-align="end" onClick={() => setFiltersOpen(false)} />
              </span>
            </div>
            {panel}
          </aside>
        )}

        <div className="min-w-0">
          {/* Сколько нашлось, что выбрано, порядок и вид. */}
          <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${found.length || activeChips.length ? 'mb-5' : ''}`}>
            <p className={found.length ? 'text-[15px] font-bold text-ink' : 'sr-only'} aria-live="polite">
              {t.found(found.length)}
            </p>
            {activeChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.clear}
                aria-label={t.remove(chip.label)}
                className="aj-pop inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full bg-brand-soft pl-3.5 pr-2.5 text-[14px] font-semibold text-brand-ink outline-none focus-visible:ring-2 focus-visible:ring-brand pointer-coarse:min-h-11"
              >
                <span className="truncate">{chip.label}</span>
                <Icon name="close" size={15} />
              </button>
            ))}
            <div className={`ml-auto items-center gap-2 ${found.length ? 'flex' : 'hidden'}`}>
              <SelectBox
                label={t.sortLabel}
                plain
                value={sort}
                onChange={(value) => {
                  setSort(value as Sort);
                  setLimit(PAGE);
                }}
                options={[
                  { value: 'deadline', label: t.sortDeadline },
                  { value: 'new', label: t.sortNew },
                ]}
                className="aj-field-compact"
              />
              <Segmented
                size="sm"
                tone="soft"
                className="max-sm:hidden"
                label={t.view}
                value={view ?? 'card'}
                onChange={setView}
                options={[
                  { value: 'card', label: '', icon: 'grid', title: t.cards },
                  { value: 'row', label: '', icon: 'list', title: t.list },
                ]}
              />
            </div>
          </div>

          {found.length === 0 ? (
            <EmptyState
              icon={filtered ? 'search' : 'calendar'}
              title={onlyPast ? t.onlyPast : filtered ? t.emptyFiltered : t.empty}
              description={onlyPast ? t.onlyPastText : filtered ? t.emptyFilteredText : t.emptyText}
              action={
                filtered ? (
                  <div className="flex flex-col items-center gap-7">
                    <Button
                      onClick={() => {
                        setQuery('');
                        update({ type: 'all', ...NO_FILTERS });
                      }}
                    >
                      {t.resetAll}
                    </Button>
                    {q && !onlyPast && subjectCounts.length > 0 && (
                      <div>
                        <p className="mb-3 text-[14px] text-ink-2">{t.openNow}</p>
                        <div className="flex flex-wrap justify-center gap-2">
                          {subjectCounts.map((subject) => (
                            <Chip
                              key={subject.id}
                              onSurface
                              selected={false}
                              onClick={() => {
                                setQuery('');
                                update({ type: 'all', ...NO_FILTERS, grade: filters.grade, subjects: [subject.id] });
                              }}
                            >
                              {subject.title[lang]}
                            </Chip>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : canPropose(profile?.role) ? (
                  <ButtonLink href="/events/new">
                    <Icon name="plus" size={18} />
                    {isStaff(profile?.role) ? t.add : t.propose}
                  </ButtonLink>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-10">
              {groups.filter((group) => group.list.length > 0).map((group, index) => (
                <section key={group.id}>
                  {group.title ? <SectionTitle title={group.title} count={group.total} /> : <h2 className="sr-only">{t.found(found.length)}</h2>}
                  {grid(group.list, index === 0 && group.total <= 2)}
                </section>
              ))}
            </div>
          )}

          <div className="mt-8 flex flex-col items-center gap-2">
            {sorted.length > limit && (
              <Button size="lg" variant="secondary" className="!bg-surface hover:!bg-brand-soft" onClick={() => setLimit((value) => value + PAGE)}>
                {t.showMore(Math.min(PAGE, sorted.length - limit))}
              </Button>
            )}
            {past.length > 0 && !onlyPast && (
              <Button variant="ghost" aria-expanded={showPast} onClick={() => setShowPast((value) => !value)}>
                {showPast ? t.hidePast : t.showPast(past.length)}
                <Icon name="chevron-down" size={18} className={`!transition-transform !duration-300 ${showPast ? 'rotate-180' : ''}`} />
              </Button>
            )}
          </div>

          {(showPast || onlyPast) && past.length > 0 && (
            <section className="aj-rise mt-6">
              <SectionTitle title={t.past} count={past.length} />
              {grid(past)}
            </section>
          )}
        </div>
      </div>

      {/* --- Шторка фильтров на телефоне --- */}
      <Sheet
        open={filtersOpen && !wide}
        onClose={() => setFiltersOpen(false)}
        title={t.filters}
        footer={
          <div className="flex gap-2.5">
            {activeCount > 0 && (
              <Button size="lg" variant="secondary" onClick={resetFilters}>
                {t.reset}
              </Button>
            )}
            <Button size="lg" className="flex-1 whitespace-nowrap !px-3" onClick={() => setFiltersOpen(false)}>
              {t.apply(found.length)}
            </Button>
          </div>
        }
      >
        {panel}
      </Sheet>
    </div>
  );
}

type T = (typeof TEXT)['ru'];

function SectionTitle({ title, count }: { title: string; count: number }) {
  return (
    <h2 className="mb-4 text-[22px] font-extrabold tracking-[-0.02em] text-ink sm:text-[26px]">
      {title} <span className="ml-1 font-semibold text-ink-3">{count}</span>
    </h2>
  );
}

function FilterPanel({
  t,
  lang,
  filters,
  update,
  subjects,
  signedIn,
}: {
  t: T;
  lang: Language;
  filters: Filters;
  update: (patch: Partial<Filters>) => void;
  subjects: { id: string; title: Record<Language, string>; count: number }[];
  signedIn: boolean;
}) {
  const [allSubjects, setAllSubjects] = useState(false);
  const visibleSubjects = allSubjects ? subjects : subjects.slice(0, 6);

  return (
    <div className="space-y-6">
      <FieldShell id="filter-grade" label={t.grade} group>
        <Segmented
          fill
          label={t.grade}
          value={String(filters.grade ?? 'all')}
          onChange={(value) => update({ grade: value === 'all' ? null : Number(value) })}
          options={[{ value: 'all', label: t.all }, ...GRADES.map((grade) => ({ value: String(grade), label: grade }))]}
          className="[&_button]:px-1"
        />
      </FieldShell>

      <FieldShell id="filter-format" label={t.format} group>
        <Segmented
          fill
          label={t.format}
          value={filters.format}
          onChange={(format) => update({ format })}
          options={(['any', 'online', 'offline'] as const).map((format) => ({ value: format, label: t.formats[format] }))}
          className="[&_button]:px-1"
        />
      </FieldShell>

      {subjects.length > 0 && (
        <FieldShell id="filter-subject" label={t.subject} group>
          <ul className="-mt-1">
            {visibleSubjects.map((subject) => {
              const checked = filters.subjects.includes(subject.id);
              return (
                <li key={subject.id} className="aj-rise">
                  <CheckRow
                    checked={checked}
                    onChange={() => update({ subjects: checked ? filters.subjects.filter((id) => id !== subject.id) : [...filters.subjects, subject.id] })}
                    className="!py-2"
                  >
                    <span className="flex items-baseline gap-2">
                      {subject.title[lang]}
                      <span className="text-[13px] tabular-nums text-ink-3">{subject.count}</span>
                    </span>
                  </CheckRow>
                </li>
              );
            })}
          </ul>
          {subjects.length > 6 && (
            <Button variant="ghost" size="sm" className="-ml-3.5" aria-expanded={allSubjects} onClick={() => setAllSubjects((value) => !value)}>
              {allSubjects ? t.lessSubjects : t.moreSubjects(subjects.length - 6)}
              <Icon name="chevron-down" size={16} className={`!transition-transform !duration-300 ${allSubjects ? 'rotate-180' : ''}`} />
            </Button>
          )}
        </FieldShell>
      )}

      <div>
        <SwitchRow label={t.onlyFree} checked={filters.free} onChange={(free) => update({ free })} />
        <SwitchRow label={t.onlyVerified} checked={filters.verified} onChange={(verified) => update({ verified })} />
        {signedIn && <SwitchRow label={t.onlyMine} checked={filters.mine} onChange={(mine) => update({ mine })} />}
      </div>
    </div>
  );
}

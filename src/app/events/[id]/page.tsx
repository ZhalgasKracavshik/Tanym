'use client';

/**
 * Страница одного события афиши.
 *
 * Зачем она понадобилась. На карточке стояла кнопка «Записаться», а рядом с
 * ней — три строки описания. Человек соглашался участвовать, не зная ни
 * места, ни классов, ни того, что участие даёт: подробности прятались за
 * разворачивающимся блоком, куда почти никто не заглядывал. Решение и
 * основания для решения оказались на разных экранах.
 *
 * Теперь наоборот: в афише карточка только зовёт («Подробнее»), а запись
 * живёт здесь, под полным описанием, датами, местом и сроком. Это тот же
 * порядок, что и в любом списке-с-карточкой: список отвечает «что есть»,
 * страница — «стоит ли», и только она принимает действие.
 *
 * Автор публикации (и администратор) правит событие тут же, не уходя на
 * отдельный экран: правка — это продолжение чтения, а не отдельная задача.
 */

import { RecommendToClass } from '@/components/school/RecommendToClass';
import { LinkifiedText } from '@/components/LinkifiedText';
import { isStaff } from '@/lib/roles';
import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  EVENT_KIND,
  EVENT_TYPES,
  daysLeftUntil,
  deadlineIcs,
  eventStatus,
  eventSubjectTitle,
  formatEventDate,
  formatShortDate,
  gradesLabel,
} from '@/lib/events';
import type { EventStatus, EventType, SchoolEvent } from '@/lib/events';
import { EventCover } from '@/components/EventCover';
import { EventCard } from '@/components/EventCard';
import type { Dict } from '@/lib/i18n';
import type { Language } from '@/lib/types';
import { SITE_URL } from '@/lib/site';
import { createClient } from '@/lib/supabase/client';
import { normalizeSocialUrl, shortenUrl } from '@/lib/social';
import { almatyDateIso } from '@/lib/date';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useStore } from '@/components/StoreProvider';
import { EventEditForm } from '@/components/EventEditForm';
import { usePublishedEvents, useSavedEvents, type SaveStatus } from '@/lib/supabase/events';
import type { EventEditInitial } from '@/components/EventEditForm';
import { Icon } from '@/components/Icon';
import type { IconName } from '@/components/Icon';
import { Button, ButtonLink, EmptyState, Kicker, Skeleton } from '@/components/ui';

/**
 * «день / дня / дней» по числу.
 *
 * Короткого правила «1 — день, 2–4 — дня, остальное — дней» мало: оно врёт
 * начиная с третьего десятка, а именно такие сроки здесь и бывают. Считать
 * надо по последним двум цифрам: 21 день, 22 дня, 25 дней, но 11 дней и
 * 12 дней — исключение, там всегда «дней».
 */
function daysWordRu(n: number): string {
  const lastTwo = n % 100;
  const last = n % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return 'дней';
  if (last === 1) return 'день';
  if (last >= 2 && last <= 4) return 'дня';
  return 'дней';
}

const TEXT: Dict<{
  back: string;
  notFoundTitle: string;
  notFoundText: string;
  loadErrorTitle: string;
  loadErrorText: string;
  retry: string;
  organizer: string;
  about: string;
  startsAt: string;
  place: string;
  online: string;
  offline: string;
  gradesLabel: string;
  grades: (list: string) => string;
  prize: string;
  free: string;
  paid: string;
  deadline: string;
  deadlineDate: string;
  daysWord: (n: number) => string;
  lastDay: string;
  closedNote: string;
  pastNote: string;
  /** Внешняя ссылка организатора — единственное, что теперь называется «Записаться». */
  register: string;
  /**
   * Личная пометка «собираюсь пойти», отдельная от register.
   *
   * Раньше оба смысла делила одна кнопка: локальный переключатель в
   * localStorage назывался «Записаться», хотя ни организатор, ни школа
   * о нажатии не узнавали. Разведены явно, чтобы кнопка с внешней ссылкой
   * не выглядела так же, как заметка для себя.
   */
  markGoing: string;
  going: string;
  unmark: string;
  guestSave: string;
  share: string;
  calendar: string;
  applied: string;
  markApplied: string;
  participated: string;
  markParticipated: string;
  verified: (date: string) => string;
  source: string;
  markVerified: string;
  shareText: (title: string, date: string) => string;
  confirmUnmark: (title: string) => string;
  edit: string;
  editTitle: string;
  statusOpen: string;
  statusClosing: string;
  statusClosed: string;
  statusPast: string;
  /** Заявка учителя, которую ещё не проверил админ. Видят только автор и админ. */
  pendingNote: string;
  rejectedNote: string;
  rejectionReason: string;
  prevImage: string;
  nextImage: string;
  imageOf: (shown: number, total: number) => string;
  unknown: string;
  crumbs: string;
  myStatus: string;
  statusHint: string;
  steps: Record<SaveStatus, string>;
  remind: string;
  similar: string;
  allEvents: string;
  readMore: string;
  readLess: string;
  factStart: string;
  factSubject: string;
  factCost: string;
  astana: string;
  daysShort: (n: number) => string;
  until: string;
  save: string;
  verifiedBy: string;
  photos: (n: number) => string;
}> = {
  ru: {
    back: 'Назад в афишу',
    notFoundTitle: 'Событие не найдено',
    notFoundText: 'Публикацию могли удалить, или ссылка устарела. В афише — всё, что идёт сейчас.',
    loadErrorTitle: 'Не удалось загрузить',
    loadErrorText: 'Похоже, пропала связь. Проверьте интернет и попробуйте ещё раз.',
    retry: 'Повторить',
    organizer: 'Организатор',
    about: 'О событии',
    startsAt: 'Дата проведения',
    place: 'Место',
    online: 'Онлайн',
    offline: 'Очно',
    gradesLabel: 'Классы',
    grades: (list) => `${list} класс`,
    prize: 'Что даёт участие',
    free: 'Бесплатно',
    paid: 'Платное участие',
    deadline: 'До конца регистрации',
    deadlineDate: 'Регистрация до',
    daysWord: daysWordRu,
    lastDay: 'Сегодня последний день',
    closedNote: 'Регистрация закрыта',
    pastNote: 'Событие уже прошло',
    register: 'Перейти к регистрации',
    markGoing: 'Сохранить в мои события',
    going: 'В ваших событиях',
    unmark: 'Убрать',
    guestSave: 'Войти и сохранить',
    share: 'Отправить в WhatsApp',
    calendar: 'В календарь',
    applied: 'Заявка подана',
    markApplied: 'Я подал заявку',
    participated: 'Вы участвовали',
    markParticipated: 'Я участвовал',
    verified: (date) => `Сроки сверены ${date}`,
    source: 'Источник',
    markVerified: 'Сверено сегодня',
    shareText: (title, date) => `${title} — регистрация до ${date}`,
    confirmUnmark: (title) => `Убрать «${title}» из ваших событий?`,
    edit: 'Редактировать',
    editTitle: 'Правка события',
    statusOpen: 'Регистрация открыта',
    statusClosing: 'Регистрация закрывается',
    statusClosed: 'Регистрация закрыта',
    statusPast: 'Уже прошло',
    pendingNote: 'На проверке: событие увидят все после одобрения администратором.',
    rejectedNote: 'Администратор отклонил это событие. Его видите только вы — исправьте и отправьте снова кнопкой «Редактировать».',
    rejectionReason: 'Причина',
    prevImage: 'Предыдущее фото',
    nextImage: 'Следующее фото',
    imageOf: (shown, total) => `${shown} из ${total}`,
    unknown: 'Не указано',
    crumbs: 'Афиша',
    myStatus: 'Мой статус',
    statusHint: 'Отметь «Заявка», когда отправишь заявку на сайте организатора, — и напоминания по событию прекратятся.',
    steps: { saved: 'Сохранено', applied: 'Заявка', participated: 'Участие' },
    remind: 'Напомним на почту за неделю и за день до срока',
    similar: 'Похожие события',
    allEvents: 'Вся афиша',
    readMore: 'Читать полностью',
    readLess: 'Свернуть',
    factStart: 'Проведение',
    factSubject: 'Предмет',
    factCost: 'Стоимость',
    astana: 'по Астане',
    daysShort: (n) => `${n} ${daysWordRu(n)}`,
    until: 'до',
    save: 'Сохранить',
    verifiedBy: 'Сроки сверены модератором',
    photos: (n) => `Все фото · ${n}`,
  },
  kk: {
    back: 'Афишаға оралу',
    notFoundTitle: 'Іс-шара табылмады',
    notFoundText: 'Жарияланым жойылған болуы мүмкін немесе сілтеме ескірген. Афишада — қазір жүргені.',
    loadErrorTitle: 'Жүктеу мүмкін болмады',
    loadErrorText: 'Байланыс үзілген сияқты. Интернетті тексеріп, қайталап көріңіз.',
    retry: 'Қайталау',
    organizer: 'Ұйымдастырушы',
    about: 'Іс-шара туралы',
    startsAt: 'Өткізілу күні',
    place: 'Орны',
    online: 'Онлайн',
    offline: 'Қатысып',
    gradesLabel: 'Сыныптар',
    grades: (list) => `${list} сынып`,
    prize: 'Не береді',
    free: 'Тегін',
    paid: 'Ақылы қатысу',
    deadline: 'Тіркелуге қалды',
    deadlineDate: 'Тіркелу мерзімі',
    daysWord: () => 'күн',
    lastDay: 'Бүгін соңғы күн',
    closedNote: 'Тіркелу жабық',
    pastNote: 'Іс-шара өтіп кетті',
    register: 'Тіркелуге өту',
    markGoing: 'Менің іс-шараларыма сақтау',
    going: 'Сіздің іс-шараларыңызда',
    unmark: 'Алып тастау',
    guestSave: 'Кіріп, сақтау',
    share: 'WhatsApp-қа жіберу',
    calendar: 'Күнтізбеге',
    applied: 'Өтінім берілді',
    markApplied: 'Өтінім бердім',
    participated: 'Сіз қатыстыңыз',
    markParticipated: 'Қатыстым',
    verified: (date) => `Мерзімдер ${date} тексерілді`,
    source: 'Дереккөз',
    markVerified: 'Бүгін тексерілді',
    shareText: (title, date) => `${title} — тіркелу ${date} дейін`,
    confirmUnmark: (title) => `«${title}» сіздің іс-шараларыңыздан алынсын ба?`,
    edit: 'Өңдеу',
    editTitle: 'Іс-шараны өңдеу',
    statusOpen: 'Тіркелу ашық',
    statusClosing: 'Тіркелу жабылып жатыр',
    statusClosed: 'Тіркелу жабық',
    statusPast: 'Өтіп кетті',
    pendingNote: 'Тексерілуде: әкімші мақұлдағаннан кейін іс-шараны бәрі көреді.',
    rejectedNote: 'Әкімші бұл іс-шараны қабылдамады. Оны тек сіз көресіз.',
    rejectionReason: 'Себебі',
    prevImage: 'Алдыңғы сурет',
    nextImage: 'Келесі сурет',
    imageOf: (shown, total) => `${total} суреттің ${shown}-і`,
    unknown: 'Көрсетілмеген',
    crumbs: 'Афиша',
    myStatus: 'Менің мәртебем',
    statusHint: 'Ұйымдастырушы сайтында өтінім жібергенде «Өтінім» деп белгілеңіз — еске салғыштар тоқтайды.',
    steps: { saved: 'Сақталды', applied: 'Өтінім', participated: 'Қатысу' },
    remind: 'Мерзімге бір апта және бір күн қалғанда поштаға еске саламыз',
    similar: 'Ұқсас іс-шаралар',
    allEvents: 'Бүкіл афиша',
    readMore: 'Толық оқу',
    readLess: 'Жию',
    factStart: 'Өтетін күні',
    factSubject: 'Пән',
    factCost: 'Құны',
    astana: 'Астана уақытымен',
    daysShort: (n) => `${n} күн`,
    until: 'дейін',
    save: 'Сақтау',
    verifiedBy: 'Мерзімдерді модератор тексерді',
    photos: (n) => `Барлық фото · ${n}`,
  },
  en: {
    back: 'Back to events',
    notFoundTitle: 'Event not found',
    notFoundText: 'The post may have been removed, or the link is out of date. The events page has what is running now.',
    loadErrorTitle: "Couldn't load",
    loadErrorText: 'The connection seems to have dropped. Check your internet and try again.',
    retry: 'Try again',
    organizer: 'Organiser',
    about: 'About the event',
    startsAt: 'Event date',
    place: 'Place',
    online: 'Online',
    offline: 'In person',
    gradesLabel: 'Grades',
    grades: (list) => `grades ${list}`,
    prize: 'What you get',
    free: 'Free',
    paid: 'Paid entry',
    deadline: 'Left to register',
    deadlineDate: 'Register by',
    daysWord: (n) => (n === 1 ? 'day' : 'days'),
    lastDay: 'Today is the last day',
    closedNote: 'Registration closed',
    pastNote: 'The event is over',
    register: 'Go to registration',
    markGoing: 'Save to my events',
    going: 'In your events',
    unmark: 'Remove',
    guestSave: 'Log in to save',
    share: 'Share on WhatsApp',
    calendar: 'Add to calendar',
    applied: 'Application sent',
    markApplied: 'I applied',
    participated: 'You took part',
    markParticipated: 'I took part',
    verified: (date) => `Dates checked ${date}`,
    source: 'Source',
    markVerified: 'Checked today',
    shareText: (title, date) => `${title} — register by ${date}`,
    confirmUnmark: (title) => `Remove "${title}" from your events?`,
    edit: 'Edit',
    editTitle: 'Edit event',
    statusOpen: 'Registration open',
    statusClosing: 'Registration closing',
    statusClosed: 'Registration closed',
    statusPast: 'Already held',
    pendingNote: 'Under review: everyone will see this event once an admin approves it.',
    rejectedNote: 'An admin rejected this event. Only you can see it.',
    rejectionReason: 'Reason',
    prevImage: 'Previous image',
    nextImage: 'Next image',
    imageOf: (shown, total) => `${shown} of ${total}`,
    unknown: 'Not specified',
    crumbs: 'Events',
    myStatus: 'My status',
    statusHint: 'Mark “Applied” once you submit on the organiser’s site, and reminders for this event stop.',
    steps: { saved: 'Saved', applied: 'Applied', participated: 'Took part' },
    remind: 'We’ll email you a week and a day before the deadline',
    similar: 'Similar events',
    allEvents: 'All events',
    readMore: 'Read more',
    readLess: 'Show less',
    factStart: 'Dates',
    factSubject: 'Subject',
    factCost: 'Cost',
    astana: 'Astana time',
    daysShort: (n) => `${n} ${n === 1 ? 'day' : 'days'}`,
    until: 'by',
    save: 'Save',
    verifiedBy: 'Deadlines checked by a moderator',
    photos: (n) => `All photos · ${n}`,
  },
};

/**
 * Строка published_events.
 *
 * Разбирается здесь, а не общим хуком афиши: тому нужен список без автора,
 * а этой странице — ровно одна строка и обязательно с admin_id, по которому
 * решается, показывать ли правку. Пути обложек тоже нужны как пути: форма
 * правки кладёт их обратно в колонку, а публичная ссылка туда не годится.
 */
interface EventRow {
  id: string;
  admin_id: string | null;
  type: EventType;
  title: string;
  organizer: string;
  description: string;
  starts_at: string;
  registration_deadline: string;
  location: string;
  online: boolean;
  grades: number[];
  subject_id: string | null;
  prize: string | null;
  free: boolean;
  registration_url: string | null;
  cover_path: string | null;
  cover_paths: string[] | null;
  status: 'pending' | 'approved' | 'rejected';
  /** Появились миграцией pilot_event_sources_applications_reminders. */
  source_url?: string | null;
  verified_at?: string | null;
  /** Появилась миграцией pilot_event_rejection_reason: видит автор отклонённого события. */
  rejection_reason?: string | null;
}

/** Пути обложек по порядку. Легаси-колонка — запасной источник, как в афише. */
function coverPathsOf(row: EventRow): string[] {
  return row.cover_paths?.length ? row.cover_paths : ([row.cover_path].filter(Boolean) as string[]);
}

function rowToEvent(row: EventRow): SchoolEvent {
  const supabase = createClient();
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    organizer: row.organizer,
    description: row.description,
    startsAt: row.starts_at,
    registrationDeadline: row.registration_deadline,
    location: row.location,
    online: row.online,
    grades: row.grades as SchoolEvent['grades'],
    subjectId: row.subject_id ?? undefined,
    prize: row.prize ?? undefined,
    free: row.free,
    registrationUrl: row.registration_url,
    coverUrls: coverPathsOf(row).map(
      (path) => supabase.storage.from('card-covers').getPublicUrl(path).data.publicUrl,
    ),
  };
}

export default function EventPage({ params }: PageProps<'/events/[id]'>) {
  const { id } = use(params);
  const { state } = useStore();
  // Сохранение — в базе (event_saves), см. useSavedEvents.
  const { ids: savedIds, statuses, toggle: toggleSaved, setStatus } = useSavedEvents();
  const { profile, isSignedIn, loading: authLoading } = useSchoolAuth();
  const t = TEXT[state.language];
  const allEvents = usePublishedEvents();

  /*
    Три состояния, а не два: undefined — ещё грузим, null — такой строки нет.
    Свести их к одному null означало бы показывать «событие не найдено»
    каждому, кто открыл страницу, — на те полсекунды, пока идёт запрос.
  */
  const [row, setRow] = useState<EventRow | null | undefined>(undefined);
  const [refreshKey, setRefreshKey] = useState(0);
  const [editing, setEditing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    createClient()
      .from('published_events')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        // Сбой сети или базы — не «событие не найдено»: даём повторить.
        setLoadFailed(Boolean(error));
        setRow((data as EventRow | null) ?? null);
      });

    return () => {
      cancelled = true;
    };
  }, [id, refreshKey]);

  const guest = !authLoading && !isSignedIn;

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
      {row === undefined ? (
        <div className="space-y-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="aspect-[16/8] w-full" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : row === null ? (
        <div className="mt-8">
          <EmptyState
            icon="calendar"
            title={loadFailed ? t.loadErrorTitle : t.notFoundTitle}
            description={loadFailed ? t.loadErrorText : t.notFoundText}
            action={
              loadFailed ? (
                <Button variant="secondary" onClick={() => {
                  setRow(undefined);
                  setRefreshKey((key) => key + 1);
                }}>
                  {t.retry}
                </Button>
              ) : (
                <ButtonLink href="/events" variant="secondary">
                  {t.back}
                </ButtonLink>
              )
            }
          />
        </div>
      ) : (
        <EventBody
          row={row}
          t={t}
          language={state.language}
          registered={savedIds?.has(row.id) ?? false}
          saveStatus={statuses?.get(row.id) ?? 'saved'}
          onSetStatus={(status) => setStatus(row.id, status)}
          isAdmin={isStaff(profile?.role)}
          onVerified={() => setRefreshKey((key) => key + 1)}
          canSave={savedIds !== null && row.status === 'approved'}
          guest={guest}
          onToggleRegistration={() => toggleSaved(row.id)}
          /*
            Правка доступна администратору и автору, пока событие на проверке или
            отклонено (исправленное уходит на проверку снова), —
            ровно тем, кого пропускает политика UPDATE в базе. Показать кнопку шире
            политики значило бы обещать действие, которое закончится отказом.
          */
          canEdit={
            profile !== null &&
            (isStaff(profile.role) ||
              (profile.id === row.admin_id && (row.status === 'pending' || row.status === 'rejected')))
          }
          editing={editing}
          onEdit={() => setEditing(true)}
          onCancelEdit={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setRefreshKey((key) => key + 1);
          }}
          similar={similarEvents(row, allEvents ?? [])}
          savedIds={guest ? null : savedIds}
          onToggleSaved={(eventId) => void toggleSaved(eventId)}
        />
      )}
    </div>
  );
}

/** Похожие: тот же предмет или вид, регистрация ещё идёт; ближайшие по сроку. */
function similarEvents(row: EventRow, events: SchoolEvent[]): SchoolEvent[] {
  const open = events.filter((event) => {
    if (event.id === row.id) return false;
    const status = eventStatus(event);
    return status === 'open' || status === 'closing-soon';
  });
  const score = (event: SchoolEvent) =>
    (row.subject_id && event.subjectId === row.subject_id ? 2 : 0) + (event.type === row.type ? 1 : 0);
  return open
    .filter((event) => score(event) > 0)
    .sort((a, b) => score(b) - score(a) || a.registrationDeadline.localeCompare(b.registrationDeadline))
    .slice(0, 3);
}

type PageText = (typeof TEXT)['ru'];

/*
  Адрес сайта для «Отправить в WhatsApp» — SITE_URL из lib/site, а не
  window.location: href считается и на сервере, и разный адрес в двух
  рендерах дал бы расхождение при гидратации.
*/
function EventBody({
  row,
  t,
  language,
  registered,
  saveStatus,
  onSetStatus,
  isAdmin,
  onVerified,
  canSave,
  guest,
  onToggleRegistration,
  canEdit,
  editing,
  onEdit,
  onCancelEdit,
  onSaved,
  similar,
  savedIds,
  onToggleSaved,
}: {
  row: EventRow;
  t: PageText;
  language: Language;
  registered: boolean;
  saveStatus: SaveStatus;
  onSetStatus: (status: SaveStatus) => void;
  isAdmin: boolean;
  onVerified: () => void;
  /** Сохранять можно только одобренное — так же решает политика event_saves. */
  canSave: boolean;
  /** Гость: сохранить нельзя, вместо кнопки — вход. */
  guest: boolean;
  onToggleRegistration: () => void;
  canEdit: boolean;
  editing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSaved: () => void;
  similar: SchoolEvent[];
  savedIds: Set<string> | null;
  onToggleSaved: (eventId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const event = rowToEvent(row);
  const status = eventStatus(event);
  const daysLeft = daysLeftUntil(event.registrationDeadline);
  const registrationRuns = status === 'open' || status === 'closing-soon';
  /*
    Проверяется повторно здесь же, а не только при сохранении формы.
    Публикация события — прямая запись в Supabase с этой же страницы,
    без отдельного серверного роута, и колонка уходит прямиком в href —
    то есть это та же защита, что и у ссылок в профиле (parseSocialLinks):
    источником правды считается момент показа, а не момент записи.
  */
  const safeRegistrationUrl = event.registrationUrl ? normalizeSocialUrl(event.registrationUrl) : null;
  const safeSourceUrl = row.source_url ? normalizeSocialUrl(row.source_url) : null;
  const meta = EVENT_TYPES.find((type) => type.id === event.type);
  const kind = EVENT_KIND[event.type][language];
  const images = event.coverUrls ?? [];
  /*
    Колонка grades может прийти пустой у записей, заведённых мимо формы, а
    страница читается по прямой ссылке — падать на одной старой строке
    нельзя.
  */
  const grades = row.grades ?? [];
  const subject = eventSubjectTitle(event.subjectId, language);
  const longText = event.description.length > 420;

  const statusLabel: Record<EventStatus, string> = {
    open: t.statusOpen,
    'closing-soon': t.statusClosing,
    closed: t.statusClosed,
    past: t.statusPast,
  };

  if (editing) {
    const initial: EventEditInitial = {
      type: event.type,
      title: event.title,
      organizer: event.organizer,
      description: event.description,
      startsAt: event.startsAt,
      deadline: event.registrationDeadline,
      location: event.location,
      online: event.online,
      grades,
      prize: event.prize ?? '',
      free: event.free,
      registrationUrl: row.registration_url ?? '',
      sourceUrl: row.source_url ?? '',
      coverPaths: coverPathsOf(row),
    };

    return (
      <div className="mx-auto max-w-3xl">
        <Kicker>{t.editTitle}</Kicker>
        <h1 className="mt-2 mb-8 text-2xl font-semibold text-ink-900 sm:text-3xl">{event.title}</h1>
        <EventEditForm
          eventId={row.id}
          language={language}
          initial={initial}
          onSaved={onSaved}
          onCancel={onCancelEdit}
        />
      </div>
    );
  }

  const shareHref = `https://wa.me/?text=${encodeURIComponent(
    `${t.shareText(event.title, formatEventDate(event.registrationDeadline, language))}\n${SITE_URL}/events/${event.id}`,
  )}`;

  const downloadIcs = () => {
    const blob = new Blob([deadlineIcs(event, `${SITE_URL}/events/${event.id}`)], {
      type: 'text/calendar;charset=utf-8',
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'altynjol-deadline.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const weekday = new Intl.DateTimeFormat(language === 'kk' ? 'kk-KZ' : language === 'en' ? 'en-GB' : 'ru-RU', {
    weekday: 'long',
    timeZone: 'Asia/Almaty',
  }).format(new Date(`${event.registrationDeadline}T12:00:00+05:00`));

  const secondary =
    'inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] border border-line-2 bg-raised px-2 text-[13px] font-semibold text-ink outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand-500';

  /* --- Карточка срока: справа на ПК, под заголовком на телефоне --- */
  const deadlineCard = (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-1)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-ink-3">{registrationRuns ? t.deadlineDate : statusLabel[status]}</p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink-900">
            {formatEventDate(event.registrationDeadline, language)}
          </p>
          <p className="text-xs text-ink-3">
            {weekday} · {t.astana}
          </p>
        </div>
        {registrationRuns && (
          <div
            className={`flex h-14 min-w-14 shrink-0 flex-col items-center justify-center rounded-xl px-2 ${
              daysLeft <= 3 ? 'bg-hot-soft text-hot' : daysLeft <= 14 ? 'bg-gold-soft text-gold-ink' : 'bg-surface-2 text-ink-900'
            }`}
          >
            <span className="font-display text-2xl font-semibold leading-none tabular-nums">{daysLeft}</span>
            <span className="mt-0.5 text-[10px] font-semibold">{t.daysWord(daysLeft)}</span>
          </div>
        )}
      </div>

      {registrationRuns && safeRegistrationUrl && (
        <a
          href={safeRegistrationUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand text-[15px] font-semibold text-on-brand outline-none transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
        >
          {t.register}
          <Icon name="external" size={16} />
        </a>
      )}
      {!registrationRuns && <p className="mt-3 text-sm text-ink-3">{status === 'past' ? t.pastNote : t.closedNote}</p>}

      {/* Статус — шаг к портфолио: сохранил → подал → участвовал. */}
      {(canSave || guest) && (
        <div className="mt-4">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-3">{t.myStatus}</p>
          {guest ? (
            <ButtonLink href={`/register?next=${encodeURIComponent(`/events/${event.id}`)}`} variant="secondary" className="w-full">
              <Icon name="star" size={15} />
              {t.guestSave}
            </ButtonLink>
          ) : (
            <>
              <div className="flex rounded-[10px] bg-surface-2 p-0.5" role="group" aria-label={t.myStatus}>
                {(['saved', 'applied', 'participated'] as const).map((step) => {
                  const active = registered && saveStatus === step;
                  const disabled = !registered && step !== 'saved';
                  return (
                    <button
                      key={step}
                      type="button"
                      disabled={disabled}
                      aria-pressed={active}
                      onClick={() => {
                        if (!registered) onToggleRegistration();
                        else if (step === saveStatus && step === 'saved') {
                          if (window.confirm(t.confirmUnmark(event.title))) onToggleRegistration();
                        } else onSetStatus(step);
                      }}
                      className={`inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-[8px] px-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        active ? 'bg-raised text-brand-ink shadow-[var(--shadow-1)]' : 'text-ink-2 hover:text-ink-900'
                      }`}
                    >
                      {step === 'saved' && <Icon name="star" size={13} className={active ? 'fill-current' : ''} />}
                      {!registered && step === 'saved' ? t.save : t.steps[step]}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ink-3">{t.statusHint}</p>
            </>
          )}
        </div>
      )}

      <div className="mt-3 flex gap-2">
        {registrationRuns && (
          <button type="button" onClick={downloadIcs} className={secondary}>
            <Icon name="calendarPlus" size={16} />
            {t.calendar}
          </button>
        )}
        <a href={shareHref} target="_blank" rel="noopener noreferrer" className={secondary}>
          <Icon name="whatsapp" size={16} />
          WhatsApp
        </a>
      </div>

      {registrationRuns && <RecommendToClass eventId={event.id} />}

      {registered && saveStatus === 'saved' && registrationRuns && (
        <p className="mt-3 flex items-center gap-1.5 border-t border-line pt-3 text-xs text-ink-3">
          <Icon name="mail" size={14} />
          {t.remind}
        </p>
      )}
    </div>
  );

  return (
    <article className="pb-24 lg:pb-0">
      {/* Хлебные крошки: «← Афиша / Олимпиады» */}
      <nav className="mb-4 flex items-center gap-1.5 text-sm text-ink-3">
        <Link href="/events" className="inline-flex items-center gap-1 font-semibold text-ink-2 hover:text-ink-900">
          <Icon name="arrow-left" size={15} />
          {t.crumbs}
        </Link>
        <span aria-hidden>/</span>
        <span className="truncate">{meta?.title[language]}</span>
        {canEdit && (
          <Button variant="secondary" size="sm" onClick={onEdit} className="ml-auto">
            <Icon name="pencil" size={15} />
            {t.edit}
          </Button>
        )}
      </nav>

      {row.status !== 'approved' && (
        <div
          role="status"
          className={`mb-4 rounded-[var(--radius-card)] px-4 py-3 text-sm ${
            row.status === 'pending' ? 'bg-gold-soft text-gold-ink' : 'bg-hot-soft text-hot'
          }`}
        >
          <p className="flex items-center gap-1.5 font-semibold">
            <Icon name={row.status === 'pending' ? 'clock' : 'alert'} size={16} />
            {row.status === 'pending' ? t.pendingNote : t.rejectedNote}
          </p>
          {row.status === 'rejected' && row.rejection_reason && (
            <p className="mt-1">
              {t.rejectionReason}: {row.rejection_reason}
            </p>
          )}
          {row.status === 'rejected' && canEdit && (
            <Button variant="secondary" size="sm" onClick={onEdit} className="mt-2">
              <Icon name="pencil" size={14} />
              {t.edit}
            </Button>
          )}
        </div>
      )}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-6">
        <div className="min-w-0">
          {images.length > 0 ? (
            <Gallery images={images} prevLabel={t.prevImage} nextLabel={t.nextImage} countLabel={t.imageOf} />
          ) : (
            <EventCover type={event.type} iconSize={64} className="aspect-[16/8] w-full rounded-[var(--radius-card)]" />
          )}

          <div className="mt-4 flex flex-wrap gap-1.5 text-xs font-semibold">
            <span className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-1 uppercase tracking-[0.06em] text-brand-ink">
              {meta && <Icon name={meta.icon} size={13} />}
              {kind}
            </span>
            {registrationRuns && <span className="rounded-md bg-ok-soft px-2 py-1 text-ok">{t.statusOpen}</span>}
            <span className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2 py-1 text-ink-2">
              <Icon name={event.online ? 'monitor' : 'pin'} size={13} />
              {event.online ? t.online : [t.offline, event.location].filter(Boolean).join(' · ')}
            </span>
            <span className={`rounded-md px-2 py-1 ${event.free ? 'bg-surface-2 text-ink-2' : 'bg-gold-soft text-gold-ink'}`}>
              {event.free ? t.free : t.paid}
            </span>
          </div>

          <h1 className="mt-3 text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink-900 sm:text-[32px]">
            {event.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-ink-900 text-sm font-bold text-bg">
                {(event.organizer || '?').replace(/[«"]/g, '').trim().charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink-900">{event.organizer || t.unknown}</p>
                {safeSourceUrl && (
                  <a
                    href={safeSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline"
                  >
                    {t.source}: {shortenUrl(safeSourceUrl)}
                    <Icon name="external" size={12} />
                  </a>
                )}
              </div>
            </div>
            {row.verified_at && (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ok">
                <Icon name="shieldCheck" size={16} />
                {t.verified(formatEventDate(row.verified_at.slice(0, 10), language))}
              </span>
            )}
            {isAdmin && <MarkVerifiedButton eventId={row.id} label={t.markVerified} onDone={onVerified} />}
          </div>

          <div className="mt-5 lg:hidden">{deadlineCard}</div>

          {/* Сетка фактов: внешние линии ячеек срезает рамка (-mr-px -mb-px), чтобы не было двойных. */}
          <div className="mt-5 overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
          <dl className="-mb-px -mr-px grid grid-cols-2 sm:grid-cols-3">
            <Fact icon="calendar" label={t.factStart} value={formatEventDate(event.startsAt, language)} />
            <Fact icon="pin" label={t.place} value={event.online ? t.online : event.location || t.unknown} />
            <Fact icon="users" label={t.gradesLabel} value={grades.length ? gradesLabel(grades, '').trim() : t.unknown} />
            {subject && <Fact icon="book" label={t.factSubject} value={subject} />}
            {event.prize && <Fact icon="trophy" label={t.prize} value={event.prize} tone="text-gold" />}
            <Fact icon="tag" label={t.factCost} value={event.free ? t.free : t.paid} />
          </dl>
          </div>

          {event.description && (
            <section className="mt-6">
              <h2 className="text-lg font-semibold text-ink-900">{t.about}</h2>
              <div className={`relative ${longText && !expanded ? 'max-h-48 overflow-hidden' : ''}`}>
                <LinkifiedText text={event.description} className="mt-2 text-[15px] leading-relaxed text-ink-2" />
                {longText && !expanded && (
                  <span aria-hidden className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-bg to-transparent" />
                )}
              </div>
              {longText && (
                <button
                  type="button"
                  onClick={() => setExpanded((value) => !value)}
                  className="mt-1 text-sm font-semibold text-brand-ink hover:underline"
                >
                  {expanded ? t.readLess : t.readMore}
                </button>
              )}
            </section>
          )}

          {similar.length > 0 && (
            <section className="mt-8">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-semibold text-ink-900">{t.similar}</h2>
                <Link href="/events" className="text-sm font-semibold text-brand-ink hover:underline">
                  {t.allEvents}
                </Link>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
                {similar.map((item) => (
                  <EventCard
                    key={item.id}
                    event={item}
                    lang={language}
                    saved={savedIds ? savedIds.has(item.id) : null}
                    onToggleSave={() => onToggleSaved(item.id)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="sticky top-6 hidden lg:block">{deadlineCard}</aside>
      </div>

      {/* Телефон: срок и главная кнопка под пальцем. */}
      {registrationRuns && (
        <div className="fixed inset-x-0 bottom-0 z-[65] border-t border-line bg-surface/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl lg:hidden">
          <div className="mx-auto flex max-w-md items-center gap-3">
            <div className="min-w-0 shrink-0">
              <p className="text-[11px] text-ink-3">
                {language === 'kk'
                  ? `${formatShortDate(event.registrationDeadline, language)} ${t.until}`
                  : `${t.until} ${formatShortDate(event.registrationDeadline, language)}`}
              </p>
              <p className={`text-sm font-bold ${daysLeft <= 3 ? 'text-hot' : 'text-ink-900'}`}>{t.daysShort(daysLeft)}</p>
            </div>
            {safeRegistrationUrl ? (
              <a
                href={safeRegistrationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand text-[15px] font-semibold text-on-brand"
              >
                <span className="truncate">{t.register}</span>
                <Icon name="external" size={16} className="shrink-0" />
              </a>
            ) : (
              <span className="flex-1" />
            )}
            {canSave && (
              <button
                type="button"
                onClick={onToggleRegistration}
                aria-pressed={registered}
                aria-label={registered ? t.going : t.markGoing}
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-control)] ${
                  registered ? 'bg-brand-soft text-brand-ink' : 'border border-line-2 bg-raised text-ink-2'
                }`}
              >
                <Icon name="star" size={20} className={registered ? 'fill-current' : ''} />
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function Fact({ icon, label, value, tone = 'text-ink-3' }: { icon: IconName; label: string; value: string; tone?: string }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5 border-b border-r border-line p-3 sm:p-3.5">
      <Icon name={icon} size={17} className={`mt-0.5 shrink-0 ${tone}`} />
      <div className="min-w-0">
        <dt className="text-[11px] text-ink-3">{label}</dt>
        <dd className="mt-0.5 text-sm font-semibold leading-snug text-ink-900 [overflow-wrap:anywhere]">{value}</dd>
      </div>
    </div>
  );
}

/*
  Направление приходит в variants через `custom` — как и в карточке афиши:
  кадр уезжает в ту сторону, откуда пришёл следующий, иначе листание назад
  выглядит как листание вперёд.
*/
const SLIDE = {
  enter: (direction: number) => ({ x: direction > 0 ? '100%' : '-100%', opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: direction < 0 ? '100%' : '-100%', opacity: 0 }),
};

/**
 * Галерея события.
 *
 * Отличается от карусели на карточке двумя вещами, и обе умышленные:
 * кадр крупный (16:9 во всю колонку, а не полоска в 192 пикселя) и стрелки
 * видны всегда, а не по наведению. В ленте картинка — приманка, здесь она
 * и есть содержимое: прятать управление тем, ради чего страницу открыли,
 * незачем.
 */
function Gallery({
  images,
  prevLabel,
  nextLabel,
  countLabel,
}: {
  images: string[];
  prevLabel: string;
  nextLabel: string;
  countLabel: (shown: number, total: number) => string;
}) {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(0);

  /*
    Номер кадра приводится к списку на каждом рендере, а не хранится
    выверенным. После правки события страница перечитывает строку, а
    галерея остаётся той же и со своим состоянием: если автор убрал
    последние обложки, сохранённый номер указывал бы за конец массива —
    в src уходил бы undefined, и на месте картинки оставалась бы дыра.
  */
  const shown = Math.min(index, images.length - 1);

  function move(step: number) {
    setDirection(step);
    setIndex((current) => (Math.min(current, images.length - 1) + step + images.length) % images.length);
  }

  return (
    <div className="relative aspect-[16/9] overflow-hidden rounded-[var(--radius-card)] bg-ink-900">
      <AnimatePresence initial={false} custom={direction}>
        <motion.img
          key={shown}
          src={images[shown]}
          alt=""
          custom={direction}
          variants={SLIDE}
          initial={reduce ? false : 'enter'}
          animate="center"
          exit={reduce ? { opacity: 0 } : 'exit'}
          transition={{
            x: { type: 'spring', stiffness: 300, damping: 30 },
            opacity: { duration: 0.2 },
          }}
          className="absolute inset-0 h-full w-full object-cover"
        />
      </AnimatePresence>

      {images.length > 1 && (
        <>
          <GalleryButton side="left" label={prevLabel} onClick={() => move(-1)} />
          <GalleryButton side="right" label={nextLabel} onClick={() => move(1)} />

          <span className="absolute right-3 top-3 rounded-[var(--radius-pill)] bg-ink-900/55 px-2.5 py-1 text-xs font-semibold tabular-nums text-bg backdrop-blur-sm">
            {countLabel(shown + 1, images.length)}
          </span>

          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
            {images.map((image, dot) => (
              <button
                key={image}
                onClick={() => {
                  setDirection(dot > shown ? 1 : -1);
                  setIndex(dot);
                }}
                aria-label={`${dot + 1}`}
                aria-current={dot === shown}
                className={`h-2 rounded-full transition-all duration-300 ${
                  dot === shown ? 'w-6 bg-white' : 'w-2 bg-white/55 hover:bg-white/80'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function GalleryButton({
  side,
  label,
  onClick,
}: {
  side: 'left' | 'right';
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={`absolute top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-ink-900/50 text-white backdrop-blur-sm transition-colors duration-200 hover:bg-ink-900/75 focus-visible:ring-2 focus-visible:ring-white ${
        side === 'left' ? 'left-3' : 'right-3'
      }`}
    >
      <Icon name={side === 'left' ? 'chevron-left' : 'chevron-right'} size={18} />
    </button>
  );
}

/**
 * «Сверено сегодня» — админ подтверждает, что сроки совпадают с
 * первоисточником. Ставить дату может только админ (триггер в базе).
 */
function MarkVerifiedButton({ eventId, label, onDone }: { eventId: string; label: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <button
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        setFailed(false);
        // Отказ RLS (нет второго фактора, не та роль) — ноль строк без ошибки.
        const { data, error } = await createClient()
          .from('published_events')
          .update({ verified_at: almatyDateIso() })
          .eq('id', eventId)
          .select('id');
        setBusy(false);
        if (error || !data?.length) {
          setFailed(true);
          return;
        }
        onDone();
      }}
      className="rounded-[var(--radius-pill)] border border-ink-200 px-2.5 py-1 font-semibold text-ink-600 hover:border-brand-300 hover:text-brand-600 disabled:opacity-50"
    >
      {failed ? `${label} ✕` : label}
    </button>
  );
}

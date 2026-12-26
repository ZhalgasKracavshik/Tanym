'use client';

/**
 * Страница одного события афиши.
 *
 * Список отвечает «что есть», страница отвечает «стоит ли», и только она
 * принимает действие: описание, даты, место и срок стоят рядом с кнопкой
 * регистрации. На телефоне эта кнопка живёт в панели под пальцем, на ПК —
 * в карточке срока справа, и нигде не повторяется.
 *
 * Автор публикации (и администратор) правит событие тут же, не уходя на
 * отдельный экран: правка — это продолжение чтения, а не отдельная задача.
 */

import { use, useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import Link, { useLocale, useRouter, useSearchParams } from '@/lib/navigation';
import { dateFormat } from '@/lib/dateFormat';
import { isStaff } from '@/lib/roles';
import { shareLink } from '@/lib/share';
import { SITE_URL } from '@/lib/site';
import { almatyDateIso } from '@/lib/date';
import { celebrate } from '@/lib/celebrate';
import { haptic } from '@/lib/haptics';
import { SPRING } from '@/lib/motion-config';
import { startNav } from '@/lib/navPending';
import { pluralRu } from '@/lib/plural';
import { eventDistrict, eventShot } from '@/lib/cityShot';
import { normalizeSocialUrl, shortenUrl } from '@/lib/social';
import {
  EVENT_KIND,
  EVENT_TYPES,
  daysLeftUntil,
  eventStatus,
  eventSubjectTitle,
  formatEventDate,
  formatShortDate,
  gradesLabel,
  keyDate,
  kkUntil,
} from '@/lib/events';
import type { EventStatus, SchoolEvent } from '@/lib/events';
import type { Dict } from '@/lib/i18n';
import type { AchievementStatus } from '@/lib/portfolio';
import { smooth } from '@/lib/scroll';
import type { Language } from '@/lib/types';
import { isUuid } from '@/lib/uuid';
import { createClient } from '@/lib/supabase/client';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { eventsChanged, rowToEvent, usePublishedEvents, useSavedEvents, type PublishedEventRow, type SaveStatus } from '@/lib/supabase/events';
import { useEventResults } from '@/lib/supabase/results';
import { glue } from '@/lib/typo';
import { queueChanged } from '@/components/nav';
import { useStore } from '@/components/StoreProvider';
import { EventCover } from '@/components/EventCover';
import { EventCard } from '@/components/EventCard';
import { EventForm, eventDraft } from '@/components/EventForm';
import { CityArt } from '@/components/city/CityArt';
import { SuccessCheck } from '@/components/motion';
import { BarNote, DETAIL_COVER as COVER, DETAIL_H2, DETAIL_TITLE, DetailBar, Fact, Facts, Host, LongText, StatusNote } from '@/components/DetailParts';
import { EventPlanSection, PlanSheet } from '@/components/EventPlan';
import { QuickCheckCard, QuickCheckSheet } from '@/components/QuickCheck';
import { planActive } from '@/lib/eventPlan';
import { hasQuickCheck } from '@/lib/quickCheck';
import { usePlans } from '@/lib/supabase/plans';
import { ChildrenStatus } from '@/components/family/ChildrenStatus';
import { useRecommendToClass } from '@/components/school/RecommendToClass';
import { OwnerActions } from '@/components/OwnerActions';
import { Icon } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { RemindButton, useGuestReminder } from '@/components/Remind';
import { useLeaveToApply } from '@/components/AskApplied';
import type { IconName } from '@/components/Icon';
import { BackLink, Button, ButtonLink, EmptyState, IconButton, MoreLink, Skeleton } from '@/components/ui';
import { ActionBar } from '@/components/ui/ActionBar';
import { toast } from '@/components/ui/Toast';
import { copy as cityCopy } from '../../city/copy';

interface PageText {
  crumbs: string;
  notFoundTitle: string;
  notFoundText: string;
  back: string;
  loadErrorTitle: string;
  edit: string;
  editTitle: string;
  editDone: string;
  editSent: string;
  share: string;
  copied: string;
  shareText: (title: string, date: string) => string;
  calendar: string;
  /** Полная подпись кнопки организатора и короткая для панели телефона. */
  register: string;
  registerShort: string;
  deadlineDate: string;
  daysWord: (n: number) => string;
  lastDay: string;
  lastDayText: string;
  until: string;
  astana: string;
  status: Record<EventStatus, string>;
  noLink: string;
  seeDescription: string;
  pendingNote: string;
  pendingStaff: string;
  review: string;
  rejectedNote: string;
  rejectionReason: string;
  source: string;
  verified: (date: string) => string;
  markVerified: string;
  verifyFailed: string;
  verifyDone: string;
  myStatus: string;
  statusHint: string;
  /** Подсказка под шагами: что делать дальше, зависит от шага и от того, прошло ли событие. */
  hints: { closed: string; applied: string; held: string; result: string; took: string };
  toStart: (n: number) => string;
  startToday: string;
  appliedTitle: string;
  site: string;
  siteShort: string;
  tookPart: string;
  addResult: string;
  result: Record<AchievementStatus, string>;
  /** Короткая подпись нижней полосы: «Регистрация закрыта» в неё не помещалась. */
  closedBar: [string, string];
  /** Учителю без школы: рекомендовать пока некому. */
  connect: string;
  steps: Record<SaveStatus, string>;
  save: string;
  saved: string;
  guestSave: string;
  /** Кнопка плана в карточке срока. */
  plan: string;
  planOpen: string;
  remind: string;
  about: string;
  factStart: string;
  factPlace: string;
  factGrades: string;
  factSubject: string;
  factPrize: string;
  factCost: string;
  online: string;
  free: string;
  paid: string;
  similar: string;
  allEvents: string;
  gallery: string;
  prevImage: string;
  nextImage: string;
  imageOf: (shown: number, total: number) => string;
  cityBuilds: (district: string) => string;
  cityHow: string;
  cityOpen: string;
}

const TEXT: Dict<PageText> = {
  ru: {
    crumbs: 'Афиша',
    notFoundTitle: 'Событие не найдено',
    notFoundText: 'Публикацию могли удалить, или ссылка устарела. В афише всё, что идёт сейчас.',
    back: 'Открыть афишу',
    loadErrorTitle: 'Событие не загрузилось',
    edit: 'Редактировать',
    editTitle: 'Правка события',
    editDone: 'Изменения сохранены',
    editSent: 'Сохранено и отправлено на проверку',
    share: 'Поделиться',
    copied: 'Ссылка скопирована',
    shareText: (title, date) => `${title}. Регистрация до ${date}`,
    calendar: 'В календарь',
    register: 'Перейти к регистрации',
    registerShort: 'Регистрация',
    deadlineDate: 'Регистрация до',
    daysWord: (n) => pluralRu(n, 'день', 'дня', 'дней'),
    lastDay: 'Сегодня',
    lastDayText: 'последний день регистрации',
    until: 'до',
    astana: 'по Астане',
    status: { open: 'Регистрация открыта', 'closing-soon': 'Регистрация закрывается', closed: 'Регистрация закрыта', past: 'Уже прошло' },
    noLink: 'Организатор не указал ссылку для записи.',
    seeDescription: 'Условия могут быть в описании.',
    pendingNote: 'На проверке. Событие увидят все, когда его одобрит модератор.',
    pendingStaff: 'Ждёт проверки. Пока событие видят только автор и модераторы.',
    review: 'Проверить заявку',
    rejectedNote: 'Модератор вернул событие. Пока его видит только автор. После правки можно отправить снова.',
    rejectionReason: 'Причина',
    source: 'Источник',
    verified: (date) => `Сроки сверены ${date}`,
    markVerified: 'Сверено сегодня',
    verifyFailed: 'Не удалось отметить сверку',
    verifyDone: 'Отметили: сроки сверены сегодня',
    myStatus: 'Мой статус',
    statusHint: 'Отметь «Заявка», когда отправишь её на сайте организатора: напоминания по событию прекратятся.',
    hints: {
      closed: 'Заявка уже подана? Отметь это, и здесь появится отсчёт до события.',
      applied: 'Напоминания о сроке выключены. После события спросим, было ли участие.',
      held: 'Отметь «Участие», и событие войдёт в историю твоего города.',
      result: 'Есть диплом или сертификат? Добавь результат: после проверки в городе вырастет здание.',
      took: 'Когда событие пройдёт, здесь можно будет добавить результат.',
    },
    toStart: (n) => `${pluralRu(n, 'день', 'дня', 'дней')} до начала`,
    startToday: 'Сегодня',
    appliedTitle: 'Заявка подана',
    site: 'Сайт организатора',
    siteShort: 'Открыть сайт',
    tookPart: 'Отметить участие',
    addResult: 'Добавить результат',
    result: { pending: 'Результат на проверке', approved: 'Результат подтверждён', rejected: 'Исправить результат' },
    closedBar: ['Регистрация', 'Закрыта'],
    connect: 'Подключите школу, чтобы рекомендовать классу',
    steps: { saved: 'Сохранено', applied: 'Заявка', participated: 'Участие' },
    save: 'Сохранить',
    saved: 'Сохранено',
    guestSave: 'Войти и сохранить',
    plan: 'Составить план',
    planOpen: 'Мой план',
    remind: 'Напомним на почту за неделю и за день до срока',
    about: 'О событии',
    factStart: 'Проведение',
    factPlace: 'Место',
    factGrades: 'Классы',
    factSubject: 'Предмет',
    factPrize: 'Что даёт участие',
    factCost: 'Стоимость',
    online: 'Онлайн',
    free: 'Бесплатно',
    paid: 'Платное участие',
    similar: 'Похожие события',
    allEvents: 'Вся афиша',
    gallery: 'Фото события',
    prevImage: 'Предыдущее фото',
    nextImage: 'Следующее фото',
    imageOf: (shown, total) => `${shown} из ${total}`,
    cityBuilds: (d) => `Строит в твоём городе: ${d}`,
    cityHow: 'Добавь результат в достижения. Когда его подтвердят, в 3D-городе вырастет здание.',
    cityOpen: 'Мой город',
  },
  kk: {
    crumbs: 'Афиша',
    notFoundTitle: 'Іс-шара табылмады',
    notFoundText: 'Жарияланым жойылған болуы мүмкін немесе сілтеме ескірген. Афишада қазір жүріп жатқанның бәрі бар.',
    back: 'Афишаны ашу',
    loadErrorTitle: 'Іс-шара жүктелмеді',
    edit: 'Өңдеу',
    editTitle: 'Іс-шараны өңдеу',
    editDone: 'Өзгерістер сақталды',
    editSent: 'Сақталды және тексеруге жіберілді',
    share: 'Бөлісу',
    copied: 'Сілтеме көшірілді',
    shareText: (title, date) => `${title}. Тіркелу ${kkUntil(date)}`,
    calendar: 'Күнтізбеге',
    register: 'Тіркелуге өту',
    registerShort: 'Тіркелу',
    deadlineDate: 'Тіркелу мерзімі',
    daysWord: () => 'күн',
    lastDay: 'Бүгін',
    lastDayText: 'тіркелудің соңғы күні',
    until: 'дейін',
    astana: 'Астана уақытымен',
    status: { open: 'Тіркелу ашық', 'closing-soon': 'Тіркелу жабылып жатыр', closed: 'Тіркелу жабық', past: 'Өтіп кетті' },
    noLink: 'Ұйымдастырушы тіркелу сілтемесін бермеген.',
    seeDescription: 'Шарттары сипаттамада болуы мүмкін.',
    pendingNote: 'Тексерілуде. Модератор мақұлдағанда іс-шараны бәрі көреді.',
    pendingStaff: 'Тексеруді күтіп тұр. Әзірге іс-шараны автор мен модераторлар ғана көреді.',
    review: 'Өтінімді тексеру',
    rejectedNote: 'Модератор іс-шараны қайтарды. Әзірге оны тек авторы көреді. Түзеткен соң қайта жіберуге болады.',
    rejectionReason: 'Себебі',
    source: 'Дереккөз',
    verified: (date) => `Мерзімдер тексерілді: ${date}`,
    markVerified: 'Бүгін тексерілді',
    verifyFailed: 'Тексеруді белгілеу мүмкін болмады',
    verifyDone: 'Белгіленді: мерзімдер бүгін тексерілді',
    myStatus: 'Менің мәртебем',
    statusHint: 'Ұйымдастырушы сайтында өтінім жібергенде «Өтінім» деп белгіле: еске салғыштар тоқтайды.',
    hints: {
      closed: 'Өтінім бердің бе? Белгіле, сонда іс-шараға дейінгі күндер осында шығады.',
      applied: 'Мерзім туралы еске салғыштар өшірілді. Іс-шарадан кейін қатысқаныңды сұраймыз.',
      held: '«Қатысу» деп белгіле, сонда іс-шара қалаңның тарихына енеді.',
      result: 'Диплом не сертификат бар ма? Нәтижені қос: тексерілген соң қалада ғимарат өседі.',
      took: 'Іс-шара өткен соң нәтижені осында қосуға болады.',
    },
    toStart: () => 'күн қалды',
    startToday: 'Бүгін',
    appliedTitle: 'Өтінім берілді',
    site: 'Ұйымдастырушы сайты',
    siteShort: 'Сайтты ашу',
    tookPart: 'Қатысуды белгілеу',
    addResult: 'Нәтиже қосу',
    result: { pending: 'Нәтиже тексерілуде', approved: 'Нәтиже расталды', rejected: 'Нәтижені түзету' },
    closedBar: ['Тіркелу', 'Жабық'],
    connect: 'Сыныпқа ұсыну үшін мектепті қосыңыз',
    steps: { saved: 'Сақталды', applied: 'Өтінім', participated: 'Қатысу' },
    save: 'Сақтау',
    saved: 'Сақталды',
    guestSave: 'Кіріп, сақтау',
    plan: 'Жоспар құру',
    planOpen: 'Менің жоспарым',
    remind: 'Мерзімге бір апта және бір күн қалғанда поштаға еске саламыз',
    about: 'Іс-шара туралы',
    factStart: 'Өтетін күні',
    factPlace: 'Орны',
    factGrades: 'Сыныптар',
    factSubject: 'Пән',
    factPrize: 'Не береді',
    factCost: 'Құны',
    online: 'Онлайн',
    free: 'Тегін',
    paid: 'Ақылы қатысу',
    similar: 'Ұқсас іс-шаралар',
    allEvents: 'Бүкіл афиша',
    gallery: 'Іс-шара суреттері',
    prevImage: 'Алдыңғы сурет',
    nextImage: 'Келесі сурет',
    imageOf: (shown, total) => `${total} суреттің ${shown}-і`,
    cityBuilds: (d) => `Қалаңда тұрғызады: ${d}`,
    cityHow: 'Нәтижеңді жетістіктерге қос. Расталған соң 3D-қалаңда ғимарат өседі.',
    cityOpen: 'Менің қалам',
  },
  en: {
    crumbs: 'Events',
    notFoundTitle: 'Event not found',
    notFoundText: 'The post may have been removed, or the link is out of date. The events page has everything running now.',
    back: 'Open events',
    loadErrorTitle: 'The event did not load',
    edit: 'Edit',
    editTitle: 'Edit event',
    editDone: 'Changes saved',
    editSent: 'Saved and sent for review',
    share: 'Share',
    copied: 'Link copied',
    shareText: (title, date) => `${title}. Register by ${date}`,
    calendar: 'Add to calendar',
    register: 'Go to registration',
    registerShort: 'Register',
    deadlineDate: 'Register by',
    daysWord: (n) => (n === 1 ? 'day' : 'days'),
    lastDay: 'Today',
    lastDayText: 'is the last day to register',
    until: 'by',
    astana: 'Astana time',
    status: { open: 'Registration open', 'closing-soon': 'Registration closing', closed: 'Registration closed', past: 'Already held' },
    noLink: 'The organiser gave no sign-up link.',
    seeDescription: 'The description may have the details.',
    pendingNote: 'Under review. Everyone will see the event once a moderator approves it.',
    pendingStaff: 'Waiting for review. For now only the author and moderators see this event.',
    review: 'Review submission',
    rejectedNote: 'A moderator sent this event back. For now only the author can see it. Fix it and submit it again.',
    rejectionReason: 'Reason',
    source: 'Source',
    verified: (date) => `Dates checked ${date}`,
    markVerified: 'Checked today',
    verifyFailed: 'Could not mark the dates as checked',
    verifyDone: 'Marked: dates checked today',
    myStatus: 'My status',
    statusHint: 'Mark “Applied” once you submit on the organiser’s site: reminders for this event will stop.',
    hints: {
      closed: 'Already applied? Mark it and the countdown to the event will appear here.',
      applied: 'Deadline reminders are off. After the event we’ll ask if you took part.',
      held: 'Mark “Took part” and the event joins the history of your city.',
      result: 'Got a diploma or a certificate? Add your result: once confirmed, a building rises in your city.',
      took: 'Once the event is over, you can add your result here.',
    },
    toStart: (n) => `${n === 1 ? 'day' : 'days'} to go`,
    startToday: 'Today',
    appliedTitle: 'You’ve applied',
    site: 'Organiser’s site',
    siteShort: 'Open the site',
    tookPart: 'I took part',
    addResult: 'Add my result',
    result: { pending: 'Result under review', approved: 'Result confirmed', rejected: 'Fix my result' },
    closedBar: ['Sign-up', 'Closed'],
    connect: 'Connect a school to recommend to a class',
    steps: { saved: 'Saved', applied: 'Applied', participated: 'Took part' },
    save: 'Save',
    saved: 'Saved',
    guestSave: 'Log in to save',
    plan: 'Make a plan',
    planOpen: 'My plan',
    remind: 'We’ll email you a week and a day before the deadline',
    about: 'About the event',
    factStart: 'Date',
    factPlace: 'Place',
    factGrades: 'Grades',
    factSubject: 'Subject',
    factPrize: 'What you get',
    factCost: 'Cost',
    online: 'Online',
    free: 'Free',
    paid: 'Paid entry',
    similar: 'Similar events',
    allEvents: 'All events',
    gallery: 'Event photos',
    prevImage: 'Previous photo',
    nextImage: 'Next photo',
    imageOf: (shown, total) => `${shown} of ${total}`,
    cityBuilds: (d) => `Builds in your city: ${d}`,
    cityHow: 'Add your result to achievements. Once confirmed, a building rises in your 3D city.',
    cityOpen: 'My city',
  },
};

/**
 * Строка published_events со всем, что видит автор и модератор.
 *
 * Разбирается здесь, а не общим хуком афиши: тому нужен список без автора,
 * а этой странице — ровно одна строка и обязательно с admin_id, по которому
 * решается, показывать ли правку. Сами поля события разбирает общий
 * rowToEvent: со своей копией форма правки однажды стёрла ссылку на
 * первоисточник, потому что копия про неё не знала.
 */
interface EventRow extends PublishedEventRow {
  admin_id: string | null;
  status: 'pending' | 'approved' | 'rejected';
  /** Появилась миграцией pilot_event_rejection_reason: видит автор отклонённого события. */
  rejection_reason?: string | null;
}

/** Пути обложек по порядку: форма правки кладёт обратно пути, а не публичные ссылки. */
function coverPathsOf(row: EventRow): string[] {
  return row.cover_paths?.length ? row.cover_paths : ([row.cover_path].filter(Boolean) as string[]);
}

export default function EventPage({ params }: PageProps<'/[lang]/events/[id]'>) {
  const { id } = use(params);
  const { state } = useStore();
  const { profile } = useSchoolAuth();
  const t = TEXT[state.language];
  const allEvents = usePublishedEvents();

  /*
    Три состояния, а не два: undefined — ещё грузим, null — такой строки нет.
    Свести их к одному null означало бы показывать «событие не найдено»
    каждому, кто открыл страницу, — на те полсекунды, пока идёт запрос.
  */
  const [row, setRow] = useState<EventRow | null | undefined>(() => (isUuid(id) ? undefined : null));
  const [refreshKey, setRefreshKey] = useState(0);
  // Из «Моих публикаций» отклонённое событие открывается сразу на правке.
  const [editing, setEditing] = useState(useSearchParams().get('edit') === '1');
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!isUuid(id)) return;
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

  const preview = allEvents?.find((event) => event.id === id);

  if (row === undefined) {
    /*
      Пока строка едет, показываем обложку и заголовок из уже загруженной
      афиши: картинка с карточки перетекает прямо на своё место.
    */
    return (
      <div className="mx-auto max-w-[1360px] px-4 pb-5 pt-2 sm:px-6 lg:pb-8 lg:pt-5">
        <BackLink href="/events">{t.crumbs}</BackLink>
        <div className="mt-1.5">
          {preview ? <EventCover event={preview} morph whole className={COVER} /> : <Skeleton className={COVER} />}
        </div>
        <div className="mt-6 lg:max-w-[calc(100%-420px)] lg:pt-2">
          {preview ? <h1 className={DETAIL_TITLE}>{glue(preview.title)}</h1> : <Skeleton className="h-10 w-2/3" />}
          <Skeleton className="mt-5 h-40 w-full !rounded-[var(--radius-card)]" />
        </div>
      </div>
    );
  }

  if (row === null) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 pb-5 pt-2 sm:px-6 lg:pb-8 lg:pt-5">
        <BackLink href="/events">{t.crumbs}</BackLink>
        <div className="mt-4">
          {loadFailed ? (
            <LoadFailed
              as="h1"
              title={t.loadErrorTitle}
              guestCasual
              onRetry={() => {
                setRow(undefined);
                setRefreshKey((key) => key + 1);
              }}
            />
          ) : (
            <EmptyState as="h1" icon="calendar" title={t.notFoundTitle} description={t.notFoundText} action={<ButtonLink href="/events">{t.back}</ButtonLink>} />
          )}
        </div>
      </div>
    );
  }

  // Форма длиннее страницы события: и туда, и обратно начинаем сверху.
  function showEditor(open: boolean) {
    setEditing(open);
    // Форма закрыта: перезагрузка не должна открыть её снова.
    if (!open && window.location.search) window.history.replaceState(null, '', window.location.pathname);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /*
    Правка доступна администратору и автору, пока событие на проверке или
    отклонено (исправленное уходит на проверку снова), — ровно тем, кого
    пропускает политика UPDATE в базе. Показать кнопку шире политики значило
    бы обещать действие, которое закончится отказом.
  */
  const canEdit =
    profile !== null &&
    (isStaff(profile.role) || (profile.id === row.admin_id && (row.status === 'pending' || row.status === 'rejected')));

  if (editing && canEdit) {
    const event = rowToEvent(row);
    return (
      <div className="mx-auto max-w-[1180px] px-4 pb-5 pt-5 sm:px-6 lg:py-10">
        <h1 className="aj-rise text-[32px] leading-tight text-ink sm:text-[44px]">{t.editTitle}</h1>
        <div className="mt-6">
          <EventForm
            profile={profile}
            edit={{ id: row.id, draft: eventDraft(event, coverPathsOf(row)), onCancel: () => showEditor(false) }}
            onDone={() => {
              toast(isStaff(profile.role) ? t.editDone : t.editSent);
              showEditor(false);
              setRefreshKey((key) => key + 1);
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <EventBody
      row={row}
      t={t}
      language={state.language}
      canEdit={canEdit}
      onEdit={() => showEditor(true)}
      onVerified={() => setRefreshKey((key) => key + 1)}
      similar={similarEvents(row, allEvents ?? [])}
    />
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

function EventBody({
  row,
  t,
  language,
  canEdit,
  onEdit,
  onVerified,
  similar,
}: {
  row: EventRow;
  t: PageText;
  language: Language;
  canEdit: boolean;
  onEdit: () => void;
  onVerified: () => void;
  similar: SchoolEvent[];
}) {
  const locale = useLocale();
  const router = useRouter();
  const { profile, isSignedIn, loading } = useSchoolAuth();
  // Сохранение — в базе (event_saves), см. useSavedEvents.
  const { ids: savedIds, statuses, toggle, setStatus } = useSavedEvents();
  const plans = usePlans();
  // Ссылка из «Моего пути» открывает нужную шторку сразу.
  const asked = useSearchParams();
  const [sheet, setSheet] = useState<'check' | 'plan' | null>(asked.get('check') === '1' ? 'check' : asked.get('plan') === '1' ? 'plan' : null);
  const guest = !loading && !isSignedIn;
  const leave = useLeaveToApply();
  const staff = isStaff(profile?.role);
  const student = profile?.role === 'student';
  const parent = profile?.role === 'parent';
  const approved = row.status === 'approved';
  const reviewHref = staff && row.status === 'pending' ? `/admin/moderation?item=${row.id}` : null;
  // Сохранять можно только одобренное: так же решает политика event_saves.
  const canSave = savedIds !== null && approved;
  const registered = savedIds?.has(row.id) ?? false;
  const step = registered ? STEP_ORDER.indexOf(statuses?.get(row.id) ?? 'saved') : -1;

  const event = rowToEvent(row);
  const status = eventStatus(event);
  const days = daysLeftUntil(event.registrationDeadline);
  const runs = status === 'open' || status === 'closing-soon';
  const held = status === 'past';
  // Заявка подана: важен уже не срок, а день события, и регистрация больше не главная кнопка.
  const applied = student && step >= 1;
  const key = keyDate(event, applied);
  const starts = key.kind === 'start';
  // Событие прошло, участие отмечено: следующий шаг ведёт к достижению и зданию в городе.
  const finished = student && held && step === 2;
  const resultOf = useEventResults(finished);
  const award = resultOf?.(event) ?? null;
  /*
    Учитель приходит сюда не подавать заявку, а рассказать классу: у него
    главная кнопка «Рекомендовать», а сайт организатора рядом. Модератор со
    своей школой рекомендует тоже, но главным остаётся проверить ссылку.
  */
  const recommend = useRecommendToClass(event, runs && approved);
  const teaching = recommend.can && !staff;
  /*
    Проверяется повторно здесь же, а не только при сохранении формы.
    Публикация события — прямая запись в Supabase, без серверного роута, и
    колонка уходит прямиком в href: источником правды считается момент
    показа, а не момент записи. То же у ссылок в профиле (parseSocialLinks).
  */
  const registerUrl = event.registrationUrl ? normalizeSocialUrl(event.registrationUrl) : null;
  const sourceUrl = row.source_url ? normalizeSocialUrl(row.source_url) : null;
  const source = sourceUrl && (
    <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="tap t-ul relative inline-flex max-w-full items-center gap-1 text-[14px] font-semibold text-brand-ink">
      <span className="truncate">{`${t.source}: ${shortenUrl(sourceUrl)}`}</span>
      <Icon name="external" size={13} />
    </a>
  );
  const meta = EVENT_TYPES.find((type) => type.id === event.type);
  const images = event.coverUrls ?? [];
  // Колонка grades может прийти пустой у записей, заведённых мимо формы.
  const grades = row.grades ?? [];
  const subject = eventSubjectTitle(event.subjectId, language);

  const pageUrl = `${SITE_URL}/${locale}/events/${event.id}`;
  const deadline = formatEventDate(event.registrationDeadline, language);
  const shortDeadline = formatShortDate(event.registrationDeadline, language);
  const shareText = t.shareText(event.title, deadline);
  const weekday = dateFormat(language, { weekday: 'long', timeZone: 'Asia/Almaty' }).format(new Date(`${key.date}T12:00:00+05:00`));
  const urgent = days <= 3;
  const caption = held ? t.status.past : starts ? t.factStart : runs ? (days === 0 ? t.lastDayText : t.deadlineDate) : t.status[status];
  const hint =
    runs && step <= 0
      ? `${step === 0 ? `${t.remind}. ` : ''}${t.statusHint}`
      : step === 2
        ? held
          ? award
            ? ''
            : t.hints.result
          : t.hints.took
        : held
          ? t.hints.held
          : step === 1
            ? t.hints.applied
            : t.hints.closed;

  // «Проверь себя» помогает решиться, поэтому стоит, пока ещё можно подать заявку или готовиться.
  const canCheck = approved && status !== 'past' && hasQuickCheck(event.subjectId);
  const saveStatus = statuses?.get(row.id) ?? 'saved';
  const canPlan = student && approved && registered && saveStatus !== 'participated' && plans.plans !== null && planActive(event, saveStatus === 'applied', almatyDateIso());
  const planned = plans.plans?.has(row.id) ?? false;

  function closeSheet() {
    setSheet(null);
    // Перезагрузка не должна открыть шторку снова.
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
  }

  const share = () => void shareLink({ url: pageUrl, title: event.title, text: shareText, copied: t.copied });

  function pickStep(index: number, button: HTMLElement) {
    const target = STEP_ORDER[index];
    if (index === step) {
      // Нажали на текущий шаг: снимаем его. «Сохранено» убирает событие совсем.
      if (index === 0) void toggle(row.id);
      else void setStatus(row.id, STEP_ORDER[index - 1]);
      return;
    }
    if (step < 0 && index === 0) {
      void toggle(row.id);
      return;
    }
    // Праздник только за шаг вперёд, не за исправление ошибки.
    if (index > step) {
      haptic();
      void celebrate(button);
    }
    void setStatus(row.id, target);
  }

  const resultButton = (className: string) => {
    if (!finished) return null;
    if (!resultOf) return <Skeleton className={`h-12 !rounded-[var(--radius-control)] ${className}`} />;
    return award ? (
      <ButtonLink size="lg" variant="secondary" href={`/city/submit?view=history#entry-${award.id}`} className={className}>
        {t.result[award.status]}
      </ButtonLink>
    ) : (
      <ButtonLink size="lg" href={`/city/submit?event=${row.id}`} className={className}>
        <Icon name="trophy" size={19} />
        {t.addResult}
      </ButtonLink>
    );
  };
  const tookPartButton = (className: string) => (
    <Button size="lg" onClick={(click) => pickStep(2, click.currentTarget)} className={className}>
      <Icon name="trophy" size={19} />
      {t.tookPart}
    </Button>
  );

  /* --- Карточка срока: справа на ПК, под заголовком на телефоне --- */
  const deadlineCard = (
    <div className="rounded-[28px] bg-surface p-5 sm:p-6 lg:max-h-[calc(100dvh-108px)] lg:overflow-y-auto lg:shadow-[var(--shadow-2)]">
      {key.ahead && (
        <p className={`flex items-end gap-3 ${urgent && !starts ? 'text-hot' : 'text-ink'}`}>
          {key.days === 0 ? (
            <span className="text-[44px] font-extrabold leading-[0.9] tracking-[-0.04em]">{starts ? t.startToday : t.lastDay}</span>
          ) : (
            <>
              <span className="text-[80px] font-extrabold leading-[0.8] tracking-[-0.05em]">{key.days}</span>
              <span className="pb-0.5 text-[20px] font-extrabold leading-[1.15] text-ink">{starts ? t.toStart(key.days) : t.daysWord(key.days)}</span>
            </>
          )}
        </p>
      )}
      {/* Конкурс работ: день события совпал со сроком, и после заявки ждать нечего. */}
      {applied && !held && !key.ahead && (
        <p className="flex items-center gap-3 text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ok-soft text-ok">
            <SuccessCheck size={22} />
          </span>
          {t.appliedTitle}
        </p>
      )}
      <p className={`text-[15px] text-ink-2 ${key.ahead || (applied && !held) ? 'mt-4' : ''}`}>
        {caption} <b className="font-bold text-ink">{formatEventDate(key.date, language)}</b>
        <span className="block text-[14px] text-ink-3">
          {weekday}, {t.astana}
        </span>
      </p>

      {recommend.sent && (
        <p className="aj-rise mt-4 flex items-start gap-2 text-[15px] font-bold leading-snug text-ok">
          <Icon name="check" size={19} strokeWidth={2.4} className="mt-px shrink-0" />
          {recommend.sent}
        </p>
      )}
      {teaching && (
        <div className="mt-5">
          <Button size="lg" onClick={recommend.ask} className="mb-3 min-h-14 w-full max-lg:hidden">
            <Icon name="megaphone" size={20} />
            {recommend.label}
          </Button>
          <p className="text-[14px] leading-snug text-ink-3">{recommend.hint}</p>
        </div>
      )}

      {(runs || (applied && !held)) &&
        (registerUrl ? (
          <ButtonLink
            href={registerUrl}
            external
            onClick={() => leave(event)}
            size="lg"
            variant={teaching || applied ? 'secondary' : 'primary'}
            className={`w-full ${teaching ? 'mt-4' : `mt-5 max-lg:hidden ${applied ? '' : 'min-h-14'}`}`}
          >
            {applied ? t.site : t.register}
            <Icon name="external" size={18} />
          </ButtonLink>
        ) : applied ? null : (
          <p className="mt-4 flex items-start gap-2.5 text-[14px] leading-snug text-ink-2">
            <Icon name="info" size={18} className="mt-px text-ink-3" />
            {event.description ? `${t.noLink} ${t.seeDescription}` : t.noLink}
          </p>
        ))}

      {parent && approved && <ChildrenStatus event={event} runs={runs} className="mt-6" />}

      {/* Статус — шаг к портфолио: сохранил, подал, участвовал. Это путь ученика, взрослым достаточно закладки. */}
      {((canSave && student) || (guest && approved)) && (
        <div className="mt-6">
          <h2 className="mb-3 text-[15px] font-bold tracking-normal text-ink">{t.myStatus}</h2>
          {guest ? (
            runs ? (
              <RemindButton event={event} variant="secondary" className="w-full" />
            ) : (
              <ButtonLink href={`/login?next=${encodeURIComponent(`/events/${event.id}`)}`} variant="secondary" className="w-full">
                <Icon name="bookmark" size={18} />
                {t.guestSave}
              </ButtonLink>
            )
          ) : (
            <>
              <StatusPath t={t} step={step} onPick={pickStep} />
              {hint && <p className="mt-3 text-[14px] leading-snug text-ink-3">{hint}</p>}
              {canPlan && (
                <Button
                  variant="soft"
                  className="mt-4 w-full"
                  onClick={() => (planned ? document.getElementById('plan')?.scrollIntoView({ behavior: smooth(), block: 'start' }) : setSheet('plan'))}
                >
                  <Icon name={planned ? 'list' : 'calendarPlus'} size={18} />
                  {planned ? t.planOpen : t.plan}
                </Button>
              )}
              {held && step === 1 && tookPartButton('mt-4 w-full max-lg:hidden')}
              {resultButton('mt-4 w-full max-lg:hidden')}
            </>
          )}
        </div>
      )}

      {canSave && !student && (runs || registered) && (
        // На телефоне закладка стоит внизу, рядом с главной кнопкой.
        <Button variant="secondary" aria-pressed={registered} onClick={() => void toggle(row.id)} className={`mt-5 w-full ${runs ? 'max-lg:hidden' : ''}`}>
          <Icon key={registered ? 'on' : 'off'} name="bookmark" size={18} className={registered ? 'aj-pop fill-gold text-gold-ink' : ''} />
          {registered ? t.saved : t.save}
        </Button>
      )}

      <div className={`flex gap-2 ${canSave && !student ? 'mt-5 lg:mt-2' : 'mt-5'}`}>
        {key.ahead && (
          <a
            href={`/api/events/${event.id}/calendar?lang=${locale}${starts ? '&day=start' : ''}`}
            data-press
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] bg-surface-2 px-3 text-[15px] font-bold text-ink outline-none hover:bg-line focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Icon name="calendarPlus" size={18} />
            {t.calendar}
          </a>
        )}
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${pageUrl}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          data-press
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] bg-surface-2 px-3 text-[15px] font-bold text-ink outline-none hover:bg-line focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Icon name="whatsapp" size={18} />
          WhatsApp
        </a>
      </div>

      {recommend.can && staff && (
        <Button variant="soft" onClick={recommend.ask} className="mt-2 w-full">
          <Icon name="megaphone" size={18} />
          {recommend.label}
        </Button>
      )}
      {recommend.alone && (
        <Link
          href="/school"
          data-press
          className="mt-4 flex min-h-11 items-center gap-3 rounded-[16px] bg-brand-soft px-3.5 py-2.5 text-[15px] font-bold leading-snug text-brand-ink outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Icon name="megaphone" size={20} className="shrink-0" />
          <span className="min-w-0 flex-1">{t.connect}</span>
          <Icon name="chevron-right" size={18} className="shrink-0" />
        </Link>
      )}
    </div>
  );

  return (
    <article className="mx-auto max-w-[1360px] px-4 pt-2 sm:px-6 md:max-lg:pb-16 lg:pb-8 lg:pt-5">
      <DetailBar back={<BackLink href="/events">{t.crumbs}</BackLink>}>
        {canEdit && approved && (
          <>
            <Button variant="secondary" size="sm" onClick={onEdit} className="max-sm:hidden">
              <Icon name="pencil" size={16} />
              {t.edit}
            </Button>
            <IconButton icon="pencil" label={t.edit} onClick={onEdit} className="sm:hidden" />
          </>
        )}
        {/* Автор может поправить свою заявку, но удаляет события только модератор: так решает база. */}
        {staff && (
          <OwnerActions
            compact
            table="published_events"
            id={row.id}
            authorId={null}
            onRemoved={() => {
              eventsChanged(row.id);
              queueChanged();
              startNav('/events');
              router.push('/events');
            }}
          />
        )}
        <IconButton icon="share" label={t.share} data-tip-align="end" onClick={share} className="-mr-2" />
      </DetailBar>

      {!approved && (
        <StatusNote
          tone={row.status === 'pending' ? 'pending' : 'rejected'}
          title={row.status === 'rejected' ? t.rejectedNote : staff ? t.pendingStaff : t.pendingNote}
          action={
            canEdit && (
              <span className="flex gap-2.5 max-lg:hidden">
                <Button variant="secondary" onClick={onEdit} className="!bg-surface">
                  <Icon name="pencil" size={17} />
                  {t.edit}
                </Button>
                {reviewHref && <ButtonLink href={reviewHref}>{t.review}</ButtonLink>}
              </span>
            )
          }
        >
          {row.status === 'rejected' && row.rejection_reason && `${t.rejectionReason}: ${row.rejection_reason}`}
        </StatusNote>
      )}

      {images.length > 1 ? <Gallery images={images} t={t} /> : <EventCover event={event} morph whole className={COVER} />}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-10">
        <div className="min-w-0 pt-6 lg:pt-8">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[15px] font-semibold text-ink-2">
            <span className="inline-flex items-center gap-1.5 text-brand-ink">
              {meta && <Icon name={meta.icon} size={18} />}
              {EVENT_KIND[event.type][language]}
            </span>
            {applied && !held ? (
              <span className="text-ok">{t.appliedTitle}</span>
            ) : (
              <span className={runs ? (urgent ? 'text-hot' : 'text-ok') : 'text-ink-3'}>{t.status[status]}</span>
            )}
          </p>

          <h1 className={`mt-3 ${DETAIL_TITLE}`}>{glue(event.title)}</h1>

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 empty:hidden">
            {event.organizer ? <Host name={event.organizer}>{source}</Host> : source}
            {row.verified_at && (
              <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-ok">
                <Icon name="shieldCheck" size={18} />
                {t.verified(formatEventDate(row.verified_at.slice(0, 10), language))}
              </span>
            )}
            {profile?.role === 'admin' && <MarkVerifiedButton eventId={row.id} t={t} onDone={onVerified} />}
          </div>

          <div className="mt-6 lg:hidden">{deadlineCard}</div>

          <Facts>
            <Fact icon="calendar" label={t.factStart} value={formatEventDate(event.startsAt, language)} />
            {(event.online || event.location) && <Fact icon={event.online ? 'monitor' : 'pin'} label={t.factPlace} value={event.online ? t.online : event.location} />}
            {grades.length > 0 && <Fact icon="users" label={t.factGrades} value={gradesLabel(grades, '').trim()} />}
            {subject && <Fact icon="book" label={t.factSubject} value={subject} />}
            <Fact icon="tag" label={t.factCost} value={event.free ? t.free : t.paid} />
            {event.prize && <Fact icon="trophy" label={t.factPrize} value={event.prize} tone="bg-gold-soft text-gold-ink" />}
          </Facts>

          {canPlan && planned && (
            <EventPlanSection event={event} plans={plans} status={saveStatus} setStatus={setStatus} lang={language} onCheck={() => setSheet('check')} onEdit={() => setSheet('plan')} />
          )}

          {canCheck && subject && <QuickCheckCard subject={subject} lang={language} onStart={() => setSheet('check')} />}

          {event.description && (
            <section className="mt-10">
              <h2 className={DETAIL_H2}>{t.about}</h2>
              <LongText text={event.description} />
            </section>
          )}

          {/* Связь события с 3D-городом: видно, какое здание построит результат. */}
          {(student || guest) && (
            <section className="mt-10 flex flex-col gap-4 rounded-[28px] bg-brand-soft p-3 sm:flex-row sm:items-center sm:gap-6">
              <CityArt shot={eventShot(event)} className="aspect-[16/9] w-full shrink-0 rounded-[20px] sm:aspect-[4/3] sm:w-56" />
              <div className="px-2 pb-2 sm:py-3 sm:pr-5">
                <h2 className="text-[19px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
                  {t.cityBuilds(cityCopy[language].sites[eventDistrict(event)])}
                </h2>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{t.cityHow}</p>
                {student && (
                  <Link
                    href="/city"
                    prefetch={false}
                    data-press
                    className="mt-1 inline-flex min-h-11 items-center gap-1 text-[15px] font-bold text-brand-ink outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    {t.cityOpen}
                    <Icon name="chevron-right" size={18} />
                  </Link>
                )}
              </div>
            </section>
          )}

          {similar.length > 0 && (
            <section className="mt-12">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className={DETAIL_H2}>{t.similar}</h2>
                <MoreLink href="/events">{t.allEvents}</MoreLink>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
                {similar.map((item) => (
                  <EventCard
                    key={item.id}
                    event={item}
                    lang={language}
                    saved={guest || !savedIds ? null : savedIds.has(item.id)}
                    onToggleSave={() => void toggle(item.id)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="sticky top-[92px] z-10 -mt-28 hidden lg:block">{deadlineCard}</aside>
      </div>

      {canCheck && (
        <QuickCheckSheet
          open={sheet === 'check'}
          onClose={closeSheet}
          eventId={row.id}
          lang={language}
          action={
            guest ? (
              <ButtonLink size="lg" href={`/login?next=${encodeURIComponent(`/events/${event.id}`)}`}>
                <Icon name="bookmark" size={18} />
                {t.guestSave}
              </ButtonLink>
            ) : canSave && !registered ? (
              <Button size="lg" onClick={() => void toggle(row.id)}>
                <Icon name="bookmark" size={18} />
                {t.save}
              </Button>
            ) : canPlan && !planned ? (
              <Button size="lg" onClick={() => setSheet('plan')}>
                <Icon name="calendarPlus" size={18} />
                {t.plan}
              </Button>
            ) : null
          }
        />
      )}
      {canPlan && <PlanSheet open={sheet === 'plan'} onClose={closeSheet} event={event} plans={plans} lang={language} />}

      {/* Телефон: срок и главная кнопка под пальцем. */}
      <ActionBar className={reviewHref ? '' : 'pl-5'}>
        {reviewHref ? (
          <>
            <Button size="lg" variant="secondary" onClick={onEdit} className="min-h-12 flex-1 !px-3">
              {t.edit}
            </Button>
            <ButtonLink href={reviewHref} size="lg" className="min-h-12 flex-[1.4] whitespace-nowrap !px-3">
              {t.review}
            </ButtonLink>
          </>
        ) : canEdit && !approved ? (
          <>
            <BarNote top={row.status === 'pending' ? undefined : t.rejectionReason} main={row.status === 'pending' ? t.edit : (row.rejection_reason ?? '')} hidden={row.status === 'pending' || !row.rejection_reason} />
            <Button size="lg" onClick={onEdit} className="min-h-12 flex-1 !px-3">
              <Icon name="pencil" size={18} />
              {t.edit}
            </Button>
          </>
        ) : runs || (applied && !held) ? (
          <>
            <BarNote
              top={starts ? formatShortDate(key.date, language) : language === 'kk' ? kkUntil(shortDeadline) : `${t.until} ${shortDeadline}`}
              main={!key.ahead ? t.appliedTitle : key.days === 0 ? (starts ? t.startToday : t.lastDay) : `${key.days} ${t.daysWord(key.days)}`}
              hot={urgent && key.ahead && !starts}
            />
            {teaching ? (
              <Button size="lg" onClick={recommend.ask} className="min-h-12 min-w-0 flex-1 !px-3">
                <Icon name="megaphone" size={18} className="max-[359px]:hidden" />
                {recommend.short}
              </Button>
            ) : registerUrl ? (
              <ButtonLink href={registerUrl} external onClick={() => leave(event)} size="lg" variant={applied ? 'secondary' : 'primary'} className="min-h-12 min-w-0 flex-1 !px-3">
                {applied ? t.siteShort : t.registerShort}
                <Icon name="external" size={17} className="max-[339px]:hidden" />
              </ButtonLink>
            ) : applied ? (
              <ButtonLink href="/events" size="lg" variant="secondary" className="min-h-12 flex-1 !px-3">
                {t.allEvents}
              </ButtonLink>
            ) : canSave ? (
              <Button size="lg" variant={registered ? 'secondary' : 'primary'} aria-pressed={registered} onClick={() => void toggle(row.id)} className="min-h-12 flex-1 !px-3">
                <Icon name="bookmark" size={18} className={registered ? 'fill-gold text-gold-ink' : ''} />
                {registered ? t.saved : t.save}
              </Button>
            ) : (
              <RemindButton event={event} className="min-h-12 flex-1 !px-3" />
            )}
            {(registerUrl || teaching) && (canSave || guest) && !applied && (
              <SaveSquare saved={guest ? null : registered} onToggle={() => void toggle(row.id)} event={event} t={t} />
            )}
          </>
        ) : held && applied ? (
          <>
            <BarNote top={formatShortDate(event.startsAt, language)} main={t.status.past} />
            {step === 1 ? tookPartButton('min-h-12 min-w-0 flex-1 !px-3') : resultButton('min-h-12 min-w-0 flex-1 !px-3')}
          </>
        ) : (
          <>
            <BarNote top={held ? formatEventDate(event.startsAt, language) : t.closedBar[0]} main={held ? t.status.past : t.closedBar[1]} />
            <ButtonLink href="/events" size="lg" variant="secondary" className="min-h-12 flex-1 !px-3">
              {t.allEvents}
            </ButtonLink>
          </>
        )}
      </ActionBar>
      {recommend.sheet}
    </article>
  );
}

/** «Сохранить» квадратом рядом с кнопкой регистрации; гостю предлагает, как напомнить. */
function SaveSquare({ saved, onToggle, event, t }: { saved: boolean | null; onToggle: () => void; event: SchoolEvent; t: PageText }) {
  const { ask, sheet } = useGuestReminder(event);
  const look = 'grid h-12 w-12 shrink-0 place-items-center rounded-[var(--radius-control)] outline-none [--press:.9] focus-visible:ring-2 focus-visible:ring-brand';
  if (saved === null) {
    return (
      <>
        <button type="button" onClick={ask} aria-haspopup="dialog" aria-label={t.save} className={`${look} bg-surface-2 text-ink-2`}>
          <Icon name="bookmark" size={21} />
        </button>
        {sheet}
      </>
    );
  }
  return (
    <button type="button" onClick={onToggle} aria-pressed={saved} aria-label={saved ? t.saved : t.save} className={`${look} ${saved ? 'bg-gold-soft text-gold-ink' : 'bg-surface-2 text-ink-2'}`}>
      <Icon key={saved ? 'on' : 'off'} name="bookmark" size={21} className={saved ? 'aj-pop fill-gold' : ''} />
    </button>
  );
}

const STEP_ORDER: SaveStatus[] = ['saved', 'applied', 'participated'];
const STEP_ICON: IconName[] = ['bookmark', 'send', 'trophy'];

/** Три шага события одной дорожкой: линия дорастает до текущего. */
function StatusPath({ t, step, onPick }: { t: PageText; step: number; onPick: (step: number, button: HTMLElement) => void }) {
  return (
    <div role="group" aria-label={t.myStatus} className="relative grid grid-cols-3">
      <span aria-hidden className="absolute left-[16.67%] right-[16.67%] top-[22px] h-[3px] overflow-hidden rounded-full bg-surface-2">
        <motion.span
          className="block h-full origin-left rounded-full bg-brand"
          initial={false}
          animate={{ scaleX: Math.max(0, step) / 2 }}
          transition={SPRING}
        />
      </span>
      {STEP_ORDER.map((id, index) => {
        const done = index < step;
        const current = index === step;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={index <= step}
            onClick={(click) => onPick(index, click.currentTarget)}
            className="group relative flex flex-col items-center gap-2 rounded-2xl outline-none [--press:.93]"
          >
            <motion.span
              initial={false}
              animate={{ scale: current ? 1.08 : 1 }}
              transition={SPRING}
              className={`grid h-12 w-12 place-items-center rounded-full ring-4 ring-surface transition-colors duration-300 group-focus-visible:ring-brand ${
                current ? 'bg-gold text-[#3a2500]' : done ? 'bg-brand text-on-brand' : 'bg-surface-2 text-ink-2 group-hover:bg-brand-soft group-hover:text-brand-ink'
              }`}
            >
              {done ? <SuccessCheck size={19} /> : <Icon name={STEP_ICON[index]} size={20} />}
            </motion.span>
            <span className={`text-[14px] font-bold leading-tight ${current ? 'text-ink' : 'text-ink-2'}`}>
              {step < 0 && index === 0 ? t.save : t.steps[id]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Галерея события: обычная прокрутка с остановкой на каждом кадре, поэтому
 * на телефоне листается пальцем с родной инерцией. Стрелки — под мышь.
 */
function Gallery({ images, t }: { images: string[]; t: PageText }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  // После правки фото могло стать меньше: номер всегда внутри списка.
  const shown = Math.min(index, images.length - 1);

  function go(next: number) {
    const node = track.current;
    if (!node) return;
    node.scrollTo({ left: ((next + images.length) % images.length) * node.clientWidth, behavior: smooth() });
  }

  const arrow = (side: 'left' | 'right', label: string, step: number): ReactNode => (
    <button
      type="button"
      aria-label={label}
      onClick={() => go(shown + step)}
      className={`absolute top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-glass text-ink outline-none backdrop-blur-md [--press:.9] focus-visible:ring-2 focus-visible:ring-brand pointer-coarse:hidden ${side === 'left' ? 'left-4' : 'right-4'}`}
    >
      <Icon name={side === 'left' ? 'chevron-left' : 'chevron-right'} size={22} />
    </button>
  );

  return (
    <div className="relative">
      <div
        ref={track}
        role="region"
        aria-label={t.gallery}
        tabIndex={0}
        onScroll={(scroll) => setIndex(Math.round(scroll.currentTarget.scrollLeft / Math.max(1, scroll.currentTarget.clientWidth)))}
        className={`flex snap-x snap-mandatory overflow-x-auto bg-surface-2 outline-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-brand [&::-webkit-scrollbar]:hidden ${COVER}`}
      >
        {images.map((image, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- фото лежат в Storage, размеры неизвестны
          <img key={image} src={image} alt={t.imageOf(i + 1, images.length)} loading={i ? 'lazy' : 'eager'} className="h-full w-full shrink-0 snap-center snap-always object-cover" />
        ))}
      </div>
      {arrow('left', t.prevImage, -1)}
      {arrow('right', t.nextImage, 1)}
      <div aria-hidden className="absolute bottom-3 left-1/2 flex h-7 -translate-x-1/2 items-center gap-1.5 rounded-full bg-glass px-2.5 backdrop-blur-md">
        {images.map((image, i) => (
          <span key={image} className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${i === shown ? 'w-5 bg-brand' : 'w-1.5 bg-ink-3/50'}`} />
        ))}
      </div>
    </div>
  );
}

/**
 * «Сверено сегодня» — админ подтверждает, что сроки совпадают с
 * первоисточником. Ставить дату может только админ (триггер в базе).
 */
function MarkVerifiedButton({ eventId, t, onDone }: { eventId: string; t: PageText; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        // Отказ RLS (нет второго фактора, не та роль) — ноль строк без ошибки.
        const { data, error } = await createClient()
          .from('published_events')
          .update({ verified_at: almatyDateIso() })
          .eq('id', eventId)
          .select('id');
        setBusy(false);
        if (error || !data?.length) {
          toast.error(t.verifyFailed);
          return;
        }
        toast(t.verifyDone);
        eventsChanged();
        onDone();
      }}
    >
      <Icon name="shieldCheck" size={16} />
      {t.markVerified}
    </Button>
  );
}

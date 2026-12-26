/**
 * Афиша: олимпиады, конкурсы и школьные события.
 *
 * Зачем это в учебной платформе. Персональный план отвечает на вопрос «что
 * учить», но не отвечает на вопрос «ради чего». Ученику из области сложнее
 * всего не выучить материал, а вовремя узнать, что олимпиада вообще идёт и
 * что регистрация закрывается в пятницу. Афиша закрывает именно этот разрыв.
 */

import { dateFormat } from '@/lib/dateFormat';
import type { Dict } from './i18n';
import type { Grade, Language } from './types';
import type { IconName } from '@/components/Icon';
import { almatyDateIso, daysBetween } from './date';

export type EventType = 'olympiad' | 'contest' | 'school' | 'course';

export const EVENT_TYPES: {
  id: EventType;
  icon: IconName;
  title: Record<Language, string>;
}[] = [
  { id: 'olympiad', icon: 'trophy', title: { ru: 'Олимпиады', kk: 'Олимпиадалар', en: 'Olympiads' } },
  { id: 'contest', icon: 'flag', title: { ru: 'Конкурсы', kk: 'Байқаулар', en: 'Contests' } },
  { id: 'school', icon: 'school', title: { ru: 'Школьные', kk: 'Мектептік', en: 'School' } },
  { id: 'course', icon: 'video', title: { ru: 'Курсы', kk: 'Курстар', en: 'Courses' } },
];

/** Вид события в единственном числе — для подписи на обложке и в строке карточки. */
export const EVENT_KIND: Record<EventType, Record<Language, string>> = {
  olympiad: { ru: 'Олимпиада', kk: 'Олимпиада', en: 'Olympiad' },
  contest: { ru: 'Конкурс', kk: 'Байқау', en: 'Contest' },
  school: { ru: 'Школьное', kk: 'Мектептік', en: 'School' },
  course: { ru: 'Курс', kk: 'Курс', en: 'Course' },
};

/**
 * Предметы событий. Отдельный короткий список, а не учебные SUBJECTS:
 * у олимпиад свои направления (информатика, робототехника), а тянуть в
 * афишу весь банк заданий ради шести названий незачем.
 */
export const EVENT_SUBJECTS: { id: string; title: Record<Language, string> }[] = [
  { id: 'math', title: { ru: 'Математика', kk: 'Математика', en: 'Maths' } },
  { id: 'informatics', title: { ru: 'Информатика', kk: 'Информатика', en: 'Computer science' } },
  { id: 'physics', title: { ru: 'Физика', kk: 'Физика', en: 'Physics' } },
  { id: 'chemistry', title: { ru: 'Химия', kk: 'Химия', en: 'Chemistry' } },
  { id: 'biology', title: { ru: 'Биология', kk: 'Биология', en: 'Biology' } },
  { id: 'robotics', title: { ru: 'Робототехника', kk: 'Робототехника', en: 'Robotics' } },
  { id: 'languages', title: { ru: 'Языки', kk: 'Тілдер', en: 'Languages' } },
  { id: 'english', title: { ru: 'Английский', kk: 'Ағылшын тілі', en: 'English' } },
  { id: 'kazakh-history', title: { ru: 'История Казахстана', kk: 'Қазақстан тарихы', en: 'History of Kazakhstan' } },
  { id: 'geography', title: { ru: 'География', kk: 'География', en: 'Geography' } },
  { id: 'literature', title: { ru: 'Литература', kk: 'Әдебиет', en: 'Literature' } },
  { id: 'economics', title: { ru: 'Экономика', kk: 'Экономика', en: 'Economics' } },
  { id: 'art', title: { ru: 'Искусство', kk: 'Өнер', en: 'Arts' } },
  { id: 'sport', title: { ru: 'Спорт', kk: 'Спорт', en: 'Sport' } },
];

export function eventSubjectTitle(id: string | undefined, language: Language): string | null {
  if (!id) return null;
  return EVENT_SUBJECTS.find((subject) => subject.id === id)?.title[language] ?? null;
}

export interface SchoolEvent {
  id: string;
  type: EventType;
  title: string;
  organizer: string;
  description: string;
  /** Дата проведения в формате «ГГГГ-ММ-ДД». */
  startsAt: string;
  /** Последний день регистрации. */
  registrationDeadline: string;
  location: string;
  online: boolean;
  grades: Grade[];
  subjectId?: string;
  /** Награда или что даёт участие. */
  prize?: string;
  free: boolean;
  /** Готовые ссылки на изображения от организатора. Пусто — шапка без фото. */
  coverUrls?: string[];
  /**
   * Настоящий адрес записи, который дал организатор. Нет — на странице
   * события остаётся только личная отметка «иду», без перехода куда-либо.
   */
  registrationUrl?: string | null;
  /** Когда событие добавили — для сортировки «сначала новые». */
  createdAt?: string;
  /** Дата, когда модератор сверил сроки с источником. Нет — не сверено. */
  verifiedAt?: string | null;
  /** Официальная страница, откуда взяты сроки. */
  sourceUrl?: string | null;
}

/**
 * Состояние события относительно сегодняшнего дня.
 * Считается по времени Астаны — иначе вечером последнего дня регистрации
 * сервер по UTC решил бы, что срок ещё не истёк.
 */
export type EventStatus = 'open' | 'closing-soon' | 'closed' | 'past';

export function eventStatus(event: SchoolEvent, today: string = almatyDateIso()): EventStatus {
  if (daysBetween(today, event.startsAt) < 0) return 'past';

  const daysLeft = daysBetween(today, event.registrationDeadline);
  if (daysLeft < 0) return 'closed';
  if (daysLeft <= 3) return 'closing-soon';
  return 'open';
}

/** Регистрация ещё идёт. */
export function isRunning(event: SchoolEvent): boolean {
  const status = eventStatus(event);
  return status === 'open' || status === 'closing-soon';
}

/**
 * О какой дате говорить про событие.
 *
 * Пока заявки нет, важен срок регистрации. Когда заявка подана или всё уже
 * прошло, важен день самого события: «Уже прошло 8 октября» про турнир
 * 19 декабря звучало как ошибка. У конкурсов работ день события совпадает со
 * сроком, и ждать после заявки там нечего.
 */
export interface KeyDate {
  kind: 'deadline' | 'start';
  date: string;
  days: number;
  /** Есть чего ждать: срок неподанной заявки или день события. */
  ahead: boolean;
}

export function keyDate(
  event: Pick<SchoolEvent, 'startsAt' | 'registrationDeadline'>,
  applied = false,
  today: string = almatyDateIso(),
): KeyDate {
  const held = daysBetween(today, event.startsAt) < 0;
  const start = held || (applied && event.startsAt > event.registrationDeadline);
  const date = start ? event.startsAt : event.registrationDeadline;
  const days = daysBetween(today, date);
  return { kind: start ? 'start' : 'deadline', date, days, ahead: days >= 0 && (start || !applied) };
}

/** Порядок своих событий: сначала то, чего ещё ждём, ближайшее сверху. Прошедшее ниже, последнее сверху. */
export function byKeyDate(a: KeyDate, b: KeyDate): number {
  if (a.ahead !== b.ahead) return a.ahead ? -1 : 1;
  return a.ahead ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
}

/** Порядок списка: куда ещё можно успеть — по сроку, остальное ниже, свежее сверху. */
export function byUrgency(a: SchoolEvent, b: SchoolEvent): number {
  const [first, second] = [isRunning(a), isRunning(b)];
  if (first !== second) return first ? -1 : 1;
  const order = a.registrationDeadline.localeCompare(b.registrationDeadline);
  return first ? order : -order;
}

/** Сколько дней осталось до даты. Отрицательное — дата уже прошла. */
export function daysLeftUntil(dateIso: string, today: string = almatyDateIso()): number {
  return daysBetween(today, dateIso);
}

/** Дата в читаемом виде: «12 октября». */
export function formatEventDate(dateIso: string, language: Language): string {
  return dateFormat(language, {
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Almaty',
  }).format(new Date(`${dateIso}T12:00:00+05:00`));
}

/**
 * Казахское «до даты»: «20 желтоқсанға дейін».
 *
 * «Дейін» требует дательного падежа, а Intl отдаёт месяц в именительном
 * («20 желтоқсан»), поэтому склеивать дату и «дейін» напрямую нельзя.
 * Принимает полную («20 желтоқсан») и короткую («20 жел.», «20 жел») форму:
 * у сокращения падежа нет, поэтому месяц пишется полностью.
 */
const KK_MONTHS: readonly (readonly [string, string])[] = [
  ['қаңтар', 'қаңтарға'],
  ['ақпан', 'ақпанға'],
  ['наурыз', 'наурызға'],
  ['сәуір', 'сәуірге'],
  ['мамыр', 'мамырға'],
  ['маусым', 'маусымға'],
  ['шілде', 'шілдеге'],
  ['тамыз', 'тамызға'],
  ['қыркүйек', 'қыркүйекке'],
  ['қазан', 'қазанға'],
  ['қараша', 'қарашаға'],
  ['желтоқсан', 'желтоқсанға'],
];

export function kkUntil(dateText: string): string {
  const match = /^(\d{1,2})\s+(\S+?)\.?$/u.exec(dateText.trim());
  if (match) {
    const [, day, word] = match;
    const lower = word.toLocaleLowerCase('kk');
    const month =
      KK_MONTHS.find(([name]) => name === lower) ?? KK_MONTHS.find(([name]) => name.startsWith(lower) && lower.length >= 3);
    if (month) return `${day} ${month[1]} дейін`;
  }
  return `${dateText} дейін`;
}

/** Короткая дата для строк: «18 фев» или с днём недели «чт, 18 фев». Месяц в три буквы: у Intl он то «дек.», то «февр.». */
export function formatShortDate(dateIso: string, language: Language, weekday = false): string {
  return dateFormat(language, { ...(weekday && { weekday: 'short' }), day: 'numeric', month: 'short', timeZone: 'Asia/Almaty' })
    .format(new Date(`${dateIso}T12:00:00+05:00`))
    .replace(/(\p{L}{3})\p{L}*\.?$/u, '$1');
}

/** «5–9 кл», «11 кл» или пусто, если классы не указаны (значит — для всех). */
export function gradesLabel(grades: number[], suffix: string): string {
  const list = [...new Set(grades)].sort((a, b) => a - b);
  if (list.length === 0) return '';
  // Неразрывный пробел и невидимый соединитель после тире: «9–12 кл» не
  // должно разъезжаться по строкам.
  if (list.length === 1) return `${list[0]}\u00a0${suffix}`;
  const contiguous = list.every((grade, i) => i === 0 || grade === list[i - 1] + 1);
  return contiguous ? `${list[0]}–\u2060${list[list.length - 1]}\u00a0${suffix}` : `${list.join(', ')}\u00a0${suffix}`;
}

/** Ближайший открытый дедлайн: сначала среди сохранённых, затем среди всех. */
export function pickNearestDeadline(
  events: SchoolEvent[],
  savedIds: Set<string> | null,
  today: string = almatyDateIso(),
): { event: SchoolEvent; fromSaved: boolean } | null {
  const open = events
    .filter((event) => {
      const status = eventStatus(event, today);
      return status === 'open' || status === 'closing-soon';
    })
    .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline));

  const saved = savedIds ? open.find((event) => savedIds.has(event.id)) : undefined;
  if (saved) return { event: saved, fromSaved: true };
  return open[0] ? { event: open[0], fromSaved: false } : null;
}

/**
 * Файл календаря (.ics) для кнопки «В календарь»: последний день регистрации
 * или, когда заявка подана, день самого события.
 *
 * Напоминание в телефоне ученика срабатывает без нашей почты и без
 * интернета: событие на весь день плюс сигналы за неделю и за день, как и
 * обещает сайт. Сигнал приходит в девять утра, а не в полночь: отсчёт идёт
 * от начала дня, поэтому время до него записано часами.
 * Строки экранируются по RFC 5545 (запятая, точка с запятой, перенос).
 */
const ICS_TEXT: Dict<Record<KeyDate['kind'], { title?: string; week: string; tomorrow: string }>> = {
  ru: {
    deadline: { title: 'Последний день регистрации', week: 'Через неделю последний день регистрации', tomorrow: 'Завтра последний день регистрации' },
    start: { week: 'Через неделю', tomorrow: 'Завтра' },
  },
  kk: {
    deadline: { title: 'Тіркелудің соңғы күні', week: 'Бір аптадан кейін тіркелудің соңғы күні', tomorrow: 'Ертең тіркелудің соңғы күні' },
    start: { week: 'Бір аптадан кейін', tomorrow: 'Ертең' },
  },
  en: {
    deadline: { title: 'Last day to register', week: 'One week left to register', tomorrow: 'Tomorrow is the last day to register' },
    start: { week: 'In a week', tomorrow: 'Tomorrow' },
  },
};
const ICS_HEAD = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AltynJol//RU'];

export function deadlineIcs(event: Pick<SchoolEvent, 'id' | 'title' | 'registrationDeadline'>, url: string, language: Language = 'ru'): string {
  return dayIcs('deadline', event, event.registrationDeadline, url, language);
}

/** Тот же файл про день события: его берут, когда заявка уже подана. */
export function startIcs(event: Pick<SchoolEvent, 'id' | 'title' | 'startsAt'>, url: string, language: Language = 'ru'): string {
  return dayIcs('start', event, event.startsAt, url, language);
}

function dayIcs(kind: KeyDate['kind'], event: Pick<SchoolEvent, 'id' | 'title'>, date: string, url: string, language: Language): string {
  const t = ICS_TEXT[language][kind];
  const escape = (value: string) =>
    value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const day = date.replace(/-/g, '');
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const dayAfter = next.toISOString().slice(0, 10).replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const alarm = (trigger: string, text: string) => [
    'BEGIN:VALARM',
    `TRIGGER:${trigger}`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${escape(`${text}: ${event.title}`)}`,
    'END:VALARM',
  ];

  return [
    ...ICS_HEAD,
    'BEGIN:VEVENT',
    `UID:${kind}-${event.id}@tanym`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day}`,
    `DTEND;VALUE=DATE:${dayAfter}`,
    `SUMMARY:${escape(t.title ? `${t.title}: ${event.title}` : event.title)}`,
    `DESCRIPTION:${escape(url)}`,
    `URL:${url}`,
    // Осталось меньше недели: сигнал за неделю уже прошёл бы.
    ...(daysLeftUntil(date) >= 7 ? alarm('-P6DT15H', t.week) : []),
    ...alarm('-PT15H', t.tomorrow),
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

/**
 * Все сохранённые дедлайны одним файлом: «добавить мои сроки в календарь».
 * Собирается из тех же VEVENT, что и одиночный файл, — без второй реализации
 * экранирования.
 */
export function deadlinesIcs(
  events: Pick<SchoolEvent, 'id' | 'title' | 'registrationDeadline'>[],
  urlFor: (id: string) => string,
  language: Language = 'ru',
): string {
  const bodies = events.map((event) => {
    const lines = deadlineIcs(event, urlFor(event.id), language).split('\r\n');
    return lines.slice(lines.indexOf('BEGIN:VEVENT'), lines.indexOf('END:VEVENT') + 1).join('\r\n');
  });
  return [...ICS_HEAD, ...bodies, 'END:VCALENDAR'].join('\r\n');
}

/**
 * Классы из поля формы: «9,10,11», «9-11», «9–11», «5 6 7». Только 1–11.
 *
 * Раньше «9-11» превращалось в пустой список, а пустой список значит «для
 * всех» — событие для старшеклассников уходило пятиклассникам в афишу и
 * дайджест.
 */
export function parseGrades(input: string): number[] {
  const result = new Set<number>();
  for (const part of input.split(/[,;\s]+/).filter(Boolean)) {
    const range = part.match(/^(\d{1,2})\s*[-–—]\s*(\d{1,2})$/);
    if (range) {
      const [from, to] = [Number(range[1]), Number(range[2])].sort((a, b) => a - b);
      for (let grade = from; grade <= to; grade += 1) if (grade >= 1 && grade <= 11) result.add(grade);
      continue;
    }
    const grade = Number(part);
    if (Number.isInteger(grade) && grade >= 1 && grade <= 11) result.add(grade);
  }
  return [...result].sort((a, b) => a - b);
}

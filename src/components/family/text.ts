import type { Dict } from '@/lib/i18n';
import { kkUntil } from '@/lib/events';
import { pluralEn, pluralRu } from '@/lib/plural';
import type { SaveStatus } from '@/lib/supabase/events';

/** Тексты страницы родителя: их делят карточка ребёнка, его окно и список сроков. */
export const FAMILY_TEXT: Dict<{
  title: string;
  add: string;
  week: (deadlines: number, events: number) => string;
  weekFree: string;
  grade: (n: number) => string;
  events: (n: number) => string;
  steps: Record<SaveStatus, string>;
  today: string;
  lastDay: string;
  /** Заявка подана, ждём само событие. */
  eventDay: string;
  /** Строка в датах: заявка подана, и это уже сам день события. */
  appliedDay: string;
  heldOn: (date: string) => string;
  days: (n: number) => string;
  until: (date: string) => string;
  remind: string;
  remindTo: (name: string) => string;
  reminder: (name: string, title: string, date: string, url: string) => string;
  openEvent: string;
  allLabel: (name: string) => string;
  nothing: string;
  nothingOpen: string;
  picks: (grade: number | null, n: number) => string;
  sendPicks: string;
  picksMessage: (name: string, lines: string, url: string) => string;
  toEvents: string;
  linked: (date: string) => string;
  sheetEmpty: string;
  friends: string;
  unlink: string;
  unlinkTitle: string;
  unlinkText: (name: string) => string;
  unlinked: string;
  unlinkFailed: string;
  order: string;
  whose: string;
  everyone: string;
  buckets: [string, string, string];
  see: string;
  seeYes: string;
  seeNo: string;
  first: string;
  failed: string;
  notParent: string;
  notParentText: string;
}> = {
  ru: {
    title: 'Дети',
    add: 'Добавить ребёнка',
    week: (deadlines, events) => `На этой неделе ${[deadlines && `${deadlines} ${pluralRu(deadlines, 'срок', 'срока', 'сроков')}`, events && `${events} ${pluralRu(events, 'событие', 'события', 'событий')}`].filter(Boolean).join(' и ')}.`,
    weekFree: 'На этой неделе сроков нет.',
    grade: (n) => `${n} класс`,
    events: (n) => `${n} ${pluralRu(n, 'событие', 'события', 'событий')}`,
    steps: { saved: 'Заявки ещё нет', applied: 'Заявка подана', participated: 'Участие' },
    today: 'Сегодня',
    lastDay: 'последний день регистрации',
    eventDay: 'день события',
    appliedDay: 'День события, заявка подана',
    heldOn: (date) => `проведение ${date}`,
    days: (n) => pluralRu(n, 'день', 'дня', 'дней'),
    until: (date) => `до ${date}`,
    remind: 'Напомнить',
    remindTo: (name) => `Напомнить в WhatsApp: ${name}`,
    reminder: (name, title, date, url) => `${name}, напоминаю: «${title}», регистрация до ${date}. Заявка уже подана? ${url}`,
    openEvent: 'Открыть событие',
    allLabel: (name) => `${name}: события, друзья и доступ`,
    nothing: 'Пока ничего не сохранено',
    nothingOpen: 'Открытых сроков сейчас нет',
    picks: (grade, n) =>
      `${grade ? `Для ${grade} класса сейчас` : 'Сейчас'} ${pluralRu(n, 'открыто', 'открыты', 'открыто')} ${n} ${pluralRu(n, 'событие', 'события', 'событий')}. Отправьте подборку, а выбор оставьте ребёнку.`,
    sendPicks: 'Отправить подборку',
    picksMessage: (name, lines, url) => `${name}, посмотри, что сейчас открыто:\n${lines}\nВся афиша: ${url}`,
    toEvents: 'Вся афиша',
    linked: (date) => `связь с ${date}`,
    sheetEmpty: 'Здесь появятся события, которые ребёнок сохранит в афише.',
    friends: 'Друзья',
    unlink: 'Отвязать',
    unlinkTitle: 'Отвязать ребёнка?',
    unlinkText: (name) => `${name}: события и сроки перестанут быть вам видны. Вернуть доступ можно новым кодом.`,
    unlinked: 'Аккаунты больше не связаны',
    unlinkFailed: 'Не получилось отвязать. Проверьте связь и попробуйте ещё раз.',
    order: 'Ближайшие даты',
    whose: 'Чьи сроки показать',
    everyone: 'Все',
    buckets: ['Эта неделя', 'Следующая неделя', 'Позже'],
    see: 'Что вам видно',
    seeYes: 'Сохранённые события, статусы заявок и сроки',
    seeNo: 'Ответы в архиве, контакты и переписка скрыты. Статусы отмечает сам ребёнок',
    first: 'Свяжите аккаунт с ребёнком',
    failed: 'Список детей не загрузился',
    notParent: 'Страница для родителей',
    notParentText: 'Здесь родитель видит события и сроки своих детей.',
  },
  kk: {
    title: 'Балалар',
    add: 'Бала қосу',
    week: (deadlines, events) => `Осы аптада ${[deadlines && `${deadlines} мерзім`, events && `${events} іс-шара`].filter(Boolean).join(' және ')} бар.`,
    weekFree: 'Осы аптада мерзім жоқ.',
    grade: (n) => `${n}-сынып`,
    events: (n) => `${n} іс-шара`,
    steps: { saved: 'Өтінім әлі жоқ', applied: 'Өтінім берілді', participated: 'Қатысу' },
    today: 'Бүгін',
    lastDay: 'тіркеудің соңғы күні',
    eventDay: 'іс-шара күні',
    appliedDay: 'Іс-шара күні, өтінім берілді',
    heldOn: (date) => `өтетін күні ${date}`,
    days: () => 'күн',
    until: (date) => kkUntil(date),
    remind: 'Еске салу',
    remindTo: (name) => `WhatsApp-та еске салу: ${name}`,
    reminder: (name, title, date, url) => `${name}, еске саламын: «${title}», тіркелу ${kkUntil(date)}. Өтінім бердің бе? ${url}`,
    openEvent: 'Іс-шараны ашу',
    allLabel: (name) => `${name}: іс-шаралар, достар және қолжетімділік`,
    nothing: 'Әзірге ештеңе сақталмаған',
    nothingOpen: 'Қазір ашық мерзім жоқ',
    picks: (grade, n) => `Қазір ${grade ? `${grade}-сыныпқа ` : ''}${n} іс-шара ашық. Таңдаманы жіберіңіз, бала өзі таңдасын.`,
    sendPicks: 'Таңдаманы жіберу',
    picksMessage: (name, lines, url) => `${name}, қара, қазір мыналар ашық:\n${lines}\nБүкіл афиша: ${url}`,
    toEvents: 'Бүкіл афиша',
    linked: (date) => `байланысқан күні: ${date}`,
    sheetEmpty: 'Бала афишада сақтаған іс-шаралар осында шығады.',
    friends: 'Достары',
    unlink: 'Ажырату',
    unlinkTitle: 'Баланы ажырату керек пе?',
    unlinkText: (name) => `${name}: іс-шаралары мен мерзімдері сізге көрінбейді. Қолжетімділікті жаңа кодпен қайтаруға болады.`,
    unlinked: 'Аккаунттар енді байланыспаған',
    unlinkFailed: 'Ажыратылмады. Байланысты тексеріп, қайталап көріңіз.',
    order: 'Жақын күндер',
    whose: 'Кімнің мерзімдері көрсетілсін',
    everyone: 'Барлығы',
    buckets: ['Осы апта', 'Келесі апта', 'Кейінірек'],
    see: 'Сізге не көрінеді',
    seeYes: 'Сақталған іс-шаралар, өтінім мәртебесі мен мерзімдер',
    seeNo: 'Мұрағаттағы жауаптар, байланыстар мен хаттар жасырын. Мәртебені баланың өзі белгілейді',
    first: 'Аккаунтты баламен байланыстырыңыз',
    failed: 'Балалар тізімі жүктелмеді',
    notParent: 'Ата-аналарға арналған бет',
    notParentText: 'Мұнда ата-ана балаларының іс-шаралары мен мерзімдерін көреді.',
  },
  en: {
    title: 'Children',
    add: 'Add a child',
    week: (deadlines, events) => `${[deadlines && `${deadlines} ${pluralEn(deadlines, 'deadline', 'deadlines')}`, events && `${events} ${pluralEn(events, 'event', 'events')}`].filter(Boolean).join(' and ')} this week.`,
    weekFree: 'No deadlines this week.',
    grade: (n) => `Grade ${n}`,
    events: (n) => `${n} ${pluralEn(n, 'event', 'events')}`,
    steps: { saved: 'No application yet', applied: 'Applied', participated: 'Took part' },
    today: 'Today',
    lastDay: 'is the last day to register',
    eventDay: 'is the event day',
    appliedDay: 'Event day, applied',
    heldOn: (date) => `until the event on ${date}`,
    days: (n) => pluralEn(n, 'day', 'days'),
    until: (date) => `by ${date}`,
    remind: 'Remind',
    remindTo: (name) => `Remind on WhatsApp: ${name}`,
    reminder: (name, title, date, url) => `${name}, a reminder: “${title}”, register by ${date}. Have you applied yet? ${url}`,
    openEvent: 'Open the event',
    allLabel: (name) => `${name}: events, friends and access`,
    nothing: 'Nothing saved yet',
    nothingOpen: 'No open deadlines right now',
    picks: (grade, n) => `${n} ${pluralEn(n, 'event is', 'events are')} open${grade ? ` for grade ${grade}` : ''} right now. Send a selection and let your child choose.`,
    sendPicks: 'Send a selection',
    picksMessage: (name, lines, url) => `${name}, look what is open right now:\n${lines}\nAll events: ${url}`,
    toEvents: 'All events',
    linked: (date) => `linked since ${date}`,
    sheetEmpty: 'Events your child saves will appear here.',
    friends: 'Friends',
    unlink: 'Unlink',
    unlinkTitle: 'Unlink this child?',
    unlinkText: (name) => `${name}: you will no longer see their events and deadlines. A new code brings access back.`,
    unlinked: 'The accounts are no longer linked',
    unlinkFailed: 'Could not unlink. Check your connection and try again.',
    order: 'Coming up',
    whose: 'Whose deadlines to show',
    everyone: 'All',
    buckets: ['This week', 'Next week', 'Later'],
    see: 'What you can see',
    seeYes: 'Saved events, application statuses and deadlines',
    seeNo: 'Archive answers, contacts and messages are hidden. Your child marks the statuses',
    first: 'Link your account with your child',
    failed: 'The list of children did not load',
    notParent: 'A page for parents',
    notParentText: 'Parents see their children’s events and deadlines here.',
  },
};

export type FamilyText = (typeof FAMILY_TEXT)['ru'];

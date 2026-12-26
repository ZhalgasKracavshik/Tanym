import type { Dict } from '@/lib/i18n';
import { pluralEn, pluralRu } from '@/lib/plural';
import type { Kind } from './queue';

/** Четыре пункта, без которых событие не одобрить. */
export const CHECKS = ['deadline', 'link', 'price', 'content'] as const;
export type Check = (typeof CHECKS)[number];

interface Text {
  title: string;
  kinds: Record<Kind, string>;
  one: Record<Kind, string>;
  all: string;
  filter: string;
  /** Сколько ждёт и с какого дня. */
  waiting: (n: number, ago: string) => string;
  sent: (kind: string, ago: string) => string;
  /** Запись на событие скоро закроется: такую заявку лучше разобрать первой. */
  closing: (days: number) => string;
  position: (index: number, total: number) => string;
  today: (approved: number, rejected: number) => string;
  refresh: string;
  refreshFailed: string;
  /** Ответ на «Обновить»: сколько заявок появилось. */
  fresh: (n: number) => string;
  empty: string;
  emptyText: string;
  toContent: string;

  approve: string;
  decline: string;
  left: (n: number) => string;
  openPage: string;
  author: string;
  noAuthor: string;

  checks: Record<Check, string>;
  /** Под пунктом, который пропустили. */
  tick: string;
  grades: string;
  deadline: string;
  startsAt: string;
  daysLeft: (n: number) => string;
  source: string;
  noSource: string;
  noPlace: string;
  organizer: string;
  registration: string;
  noRegistration: string;
  price: string;
  free: string;
  paid: string;
  prize: string;
  where: string;
  online: string;
  description: string;
  noDescription: string;
  photo: (n: number) => string;
  more: string;
  less: string;

  when: string;
  topic: string;
  spots: string;
  contact: string;
  link: string;
  verified: string;
  verifiedHint: string;

  file: string;
  tasks: (n: number) => string;
  noTasks: string;
  answer: string;
  allTasks: (n: number) => string;
  extraction: Record<string, string>;
  extract: string;
  extracting: string;
  extracted: (n: number) => string;
  extractFailed: string;

  student: string;
  noStudent: string;
  result: string;
  happened: string;
  /** Достижение за событие из афиши: сверить день и источник можно, не открывая файл. */
  listed: string;
  listedSame: string;
  listedOther: (date: string) => string;
  listedSource: string;
  proof: string;
  proofHint: string;
  noProof: string;
  points: (n: number) => string;
  grows: (site: string) => string;
  achievementGone: string;

  declineTitle: Record<Kind, string>;
  declineText: Record<Kind, string>;
  reasons: Record<'event' | 'achievement', string[]>;
  reason: string;
  comment: string;
  commentHint: string;
  reasonMissing: string;
  confirmTitle: string;
  confirmText: (points: string) => string;
  confirm: string;

  approved: Record<Kind, string>;
  rejected: Record<Kind, string>;
  gone: Record<'changed' | 'reviewed', string>;
  failed: string;
}

const days = (n: number) => pluralRu(n, 'день', 'дня', 'дней');

export const TEXT: Dict<Text> = {
  ru: {
    title: 'Модерация',
    kinds: { event: 'События', listing: 'Объявления', material: 'Материалы', achievement: 'Достижения' },
    one: { event: 'Событие', listing: 'Объявление', material: 'Материал', achievement: 'Достижение' },
    all: 'Все',
    filter: 'Что показать',
    waiting: (n, ago) =>
      n === 1 ? `Ждёт решения 1 заявка, отправлена ${ago}.` : `${pluralRu(n, 'Ждёт', 'Ждут', 'Ждут')} решения ${n} ${pluralRu(n, 'заявка', 'заявки', 'заявок')}, самая давняя отправлена ${ago}.`,
    sent: (kind, ago) => `${kind}, ${ago}`,
    closing: (n) => (n < 0 ? 'Срок уже прошёл' : n === 0 ? 'Сегодня последний день записи' : n === 1 ? 'Запись до завтра' : `Запись ещё ${n} ${days(n)}`),
    position: (index, total) => `Заявка ${index} из ${total}`,
    today: (approved, rejected) => `Сегодня одобрено событий: ${approved}, отклонено: ${rejected}.`,
    refresh: 'Обновить',
    refreshFailed: 'Обновить не получилось. Проверьте связь.',
    fresh: (n) => (n ? `Новых заявок: ${n}` : 'Новых заявок нет'),
    empty: 'Всё проверено',
    emptyText: 'Новые заявки появятся здесь и числом в меню.',
    toContent: 'Открыть контент',

    approve: 'Одобрить',
    decline: 'Отклонить',
    left: (n) => (n === 4 ? 'Отметьте 4 пункта' : `${pluralRu(n, 'Остался', 'Осталось', 'Осталось')} ${n} ${pluralRu(n, 'пункт', 'пункта', 'пунктов')}`),
    openPage: 'Открыть страницу',
    author: 'Автор',
    noAuthor: 'Автор не указан',

    checks: {
      deadline: 'Срок совпадает с источником',
      link: 'Ссылка открывается и ведёт к организатору',
      price: 'Нет оплаты вперёд и подозрительных контактов',
      content: 'Текст и обложка без нарушений',
    },
    tick: 'Отметьте, когда проверите',
    grades: 'Классы',
    deadline: 'Регистрация до',
    startsAt: 'Проведение',
    daysLeft: (n) => (n < 0 ? 'срок уже прошёл' : n === 0 ? 'последний день' : `через ${n} ${days(n)}`),
    source: 'Источник',
    noSource: 'не указан',
    noPlace: 'не указано',
    organizer: 'Организатор',
    registration: 'Запись',
    noRegistration: 'ссылки нет',
    price: 'Участие',
    free: 'Бесплатно',
    paid: 'Платно',
    prize: 'Награда',
    where: 'Где',
    online: 'Онлайн',
    description: 'Описание',
    noDescription: 'Описания нет.',
    photo: (n) => `Открыть фото ${n}`,
    more: 'Читать полностью',
    less: 'Свернуть',

    when: 'Когда',
    topic: 'Направление',
    spots: 'Мест',
    contact: 'Контакт',
    link: 'Ссылка',
    verified: 'Проверено школой',
    verifiedHint: 'Включайте, если школа знает автора. На карточке появится зелёный щит.',

    file: 'Открыть файл',
    tasks: (n) => `${n} ${pluralRu(n, 'задание', 'задания', 'заданий')} для наставника`,
    noTasks: 'Заданий для наставника нет: ученики смогут открыть файл.',
    answer: 'Ответ',
    allTasks: (n) => `Показать все ${n}`,
    extraction: {
      pending: 'Файл ещё читается.',
      done: 'Задания найдены в файле.',
      empty: 'В файле не нашлось заданий с коротким ответом.',
      failed: 'Прочитать файл не получилось.',
      unavailable: 'Чтение файлов сейчас выключено.',
    },
    extract: 'Прочитать файл заново',
    extracting: 'Читаем файл',
    extracted: (n) => `Нашлось заданий: ${n}`,
    extractFailed: 'Прочитать файл не получилось',

    student: 'Ученик',
    noStudent: 'Имя недоступно',
    result: 'Результат',
    happened: 'Дата',
    listed: 'Событие есть в афише',
    listedSame: 'День совпадает.',
    listedOther: (date) => `День не совпадает: в афише ${date}.`,
    listedSource: 'Сайт организатора',
    proof: 'Подтверждение',
    proofHint: 'Сверьте имя, дату, уровень и место.',
    noProof: 'Нет ни файла, ни рабочей ссылки. Одобрить нельзя: попросите приложить подтверждение.',
    points: (n) => `${n} ${pluralRu(n, 'балл', 'балла', 'баллов')}`,
    grows: (site) => `В городе вырастет: ${site}`,
    achievementGone: 'Эту заявку уже рассмотрели.',

    declineTitle: { event: 'Отклонить событие?', listing: 'Отклонить объявление?', material: 'Отклонить материал?', achievement: 'Отклонить достижение?' },
    declineText: {
      event: 'Автор увидит причину, сможет исправить и отправить снова.',
      listing: 'Заявка удалится. Автор сможет исправить её и отправить новую.',
      material: 'Он не появится в архиве. Автор увидит, что материал не опубликован.',
      achievement: 'Ученик увидит причину и сможет отправить заявку снова.',
    },
    reasons: {
      event: ['Срок не подтверждён', 'Нет источника', 'Нарушены правила', 'Дубликат', 'Платное, не указано'],
      achievement: ['Подтверждение не открывается', 'Не видно имени', 'Не видно результата', 'Не тот уровень или место', 'Дубликат'],
    },
    reason: 'Причина',
    comment: 'Комментарий',
    commentHint: 'Что исправить или приложить',
    reasonMissing: 'Выберите причину или напишите свою: без неё автор не поймёт, что исправить.',
    confirmTitle: 'Подтвердить достижение?',
    confirmText: (points) => `Ученик получит ${points}, и его город вырастет.`,
    confirm: 'Подтвердить',

    approved: { event: 'Событие в афише', listing: 'Объявление опубликовано', material: 'Материал в архиве', achievement: 'Достижение подтверждено' },
    rejected: { event: 'Событие отклонено', listing: 'Объявление отклонено', material: 'Материал отклонён', achievement: 'Достижение отклонено' },
    gone: { changed: 'Автор изменил событие. Показываем новую версию, проверьте её ещё раз.', reviewed: 'Эту заявку уже рассмотрели.' },
    failed: 'Решение не сохранилось. Проверьте связь и вход с кодом из приложения.',
  },
  kk: {
    title: 'Модерация',
    kinds: { event: 'Іс-шаралар', listing: 'Хабарландырулар', material: 'Материалдар', achievement: 'Жетістіктер' },
    one: { event: 'Іс-шара', listing: 'Хабарландыру', material: 'Материал', achievement: 'Жетістік' },
    all: 'Бәрі',
    filter: 'Нені көрсету керек',
    waiting: (n, ago) => (n === 1 ? `1 өтінім шешім күтіп тұр, ${ago} жіберілген.` : `${n} өтінім шешім күтіп тұр, ең ескісі ${ago} жіберілген.`),
    sent: (kind, ago) => `${kind}, ${ago}`,
    closing: (n) => (n < 0 ? 'Мерзімі өтіп кеткен' : n === 0 ? 'Тіркелудің соңғы күні бүгін' : n === 1 ? 'Тіркелу ертеңге дейін' : `Тіркелуге ${n} күн қалды`),
    position: (index, total) => `${index}-өтінім, барлығы ${total}`,
    today: (approved, rejected) => `Бүгін мақұлданған іс-шара: ${approved}, қабылданбағаны: ${rejected}.`,
    refresh: 'Жаңарту',
    refreshFailed: 'Жаңарту мүмкін болмады. Байланысты тексеріңіз.',
    fresh: (n) => (n ? `Жаңа өтінім: ${n}` : 'Жаңа өтінім жоқ'),
    empty: 'Бәрі тексерілді',
    emptyText: 'Жаңа өтінімдер осында және мәзірдегі санмен көрінеді.',
    toContent: 'Контентті ашу',

    approve: 'Мақұлдау',
    decline: 'Қабылдамау',
    left: (n) => (n === 4 ? '4 тармақты белгілеңіз' : `Тағы ${n} тармақ қалды`),
    openPage: 'Бетті ашу',
    author: 'Авторы',
    noAuthor: 'Авторы көрсетілмеген',

    checks: {
      deadline: 'Мерзім дереккөзбен сәйкес келеді',
      link: 'Сілтеме ашылады және ұйымдастырушыға апарады',
      price: 'Алдын ала төлем де, күмәнді байланыс та жоқ',
      content: 'Мәтін мен мұқабада бұзушылық жоқ',
    },
    tick: 'Тексерген соң белгілеңіз',
    grades: 'Сыныптар',
    deadline: 'Тіркелудің соңғы күні',
    startsAt: 'Өтетін күні',
    daysLeft: (n) => (n < 0 ? 'мерзімі өтіп кеткен' : n === 0 ? 'соңғы күн' : `${n} күннен кейін`),
    source: 'Дереккөз',
    noSource: 'көрсетілмеген',
    noPlace: 'көрсетілмеген',
    organizer: 'Ұйымдастырушы',
    registration: 'Тіркелу',
    noRegistration: 'сілтеме жоқ',
    price: 'Қатысу',
    free: 'Тегін',
    paid: 'Ақылы',
    prize: 'Марапат',
    where: 'Қайда',
    online: 'Онлайн',
    description: 'Сипаттама',
    noDescription: 'Сипаттама жоқ.',
    photo: (n) => `${n}-фотоны ашу`,
    more: 'Толық оқу',
    less: 'Жию',

    when: 'Қашан',
    topic: 'Бағыты',
    spots: 'Орын саны',
    contact: 'Байланыс',
    link: 'Сілтеме',
    verified: 'Мектеп тексерген',
    verifiedHint: 'Мектеп авторды білсе ғана қосыңыз. Карточкада жасыл қалқан пайда болады.',

    file: 'Файлды ашу',
    tasks: (n) => `Тәлімгерге арналған ${n} тапсырма`,
    noTasks: 'Тәлімгерге арналған тапсырма жоқ: оқушылар файлды аша алады.',
    answer: 'Жауабы',
    allTasks: (n) => `Барлығын көрсету: ${n}`,
    extraction: {
      pending: 'Файл әлі оқылып жатыр.',
      done: 'Тапсырмалар файлдан табылды.',
      empty: 'Файлда қысқа жауабы бар тапсырма табылмады.',
      failed: 'Файлды оқу мүмкін болмады.',
      unavailable: 'Файлдарды оқу қазір өшірулі.',
    },
    extract: 'Файлды қайта оқу',
    extracting: 'Файл оқылып жатыр',
    extracted: (n) => `Табылған тапсырма: ${n}`,
    extractFailed: 'Файлды оқу мүмкін болмады',

    student: 'Оқушы',
    noStudent: 'Аты қолжетімсіз',
    result: 'Нәтиже',
    happened: 'Күні',
    listed: 'Іс-шара афишада бар',
    listedSame: 'Күні сәйкес келеді.',
    listedOther: (date) => `Күні сәйкес емес: афишада ${date}.`,
    listedSource: 'Ұйымдастырушы сайты',
    proof: 'Растама',
    proofHint: 'Атын, күнін, деңгейі мен орнын салыстырыңыз.',
    noProof: 'Файл да, жұмыс істейтін сілтеме де жоқ. Мақұлдауға болмайды: растама қосуын сұраңыз.',
    points: (n) => `${n} балл`,
    grows: (site) => `Қалада өседі: ${site}`,
    achievementGone: 'Бұл өтінім қаралып қойған.',

    declineTitle: { event: 'Іс-шараны қабылдамау керек пе?', listing: 'Хабарландыруды қабылдамау керек пе?', material: 'Материалды қабылдамау керек пе?', achievement: 'Жетістікті қабылдамау керек пе?' },
    declineText: {
      event: 'Автор себебін көреді, түзетіп, қайта жібере алады.',
      listing: 'Өтінім өшіріледі. Автор түзетіп, жаңасын жібере алады.',
      material: 'Ол мұрағатта шықпайды. Автор материалдың жарияланбағанын көреді.',
      achievement: 'Оқушы себебін көреді және өтінімді қайта жібере алады.',
    },
    reasons: {
      event: ['Мерзімі расталмаған', 'Дереккөзі жоқ', 'Ережелер бұзылған', 'Қайталанған', 'Ақылы екені көрсетілмеген'],
      achievement: ['Растама ашылмайды', 'Аты көрінбейді', 'Нәтижесі көрінбейді', 'Деңгейі немесе орны басқа', 'Қайталанған'],
    },
    reason: 'Себебі',
    comment: 'Түсініктеме',
    commentHint: 'Нені түзету немесе қосу керек',
    reasonMissing: 'Себебін таңдаңыз немесе өзіңіз жазыңыз: онсыз автор нені түзету керегін түсінбейді.',
    confirmTitle: 'Жетістікті растау керек пе?',
    confirmText: (points) => `Оқушы ${points} алады, қаласы өседі.`,
    confirm: 'Растау',

    approved: { event: 'Іс-шара афишада', listing: 'Хабарландыру жарияланды', material: 'Материал мұрағатта', achievement: 'Жетістік расталды' },
    rejected: { event: 'Іс-шара қабылданбады', listing: 'Хабарландыру қабылданбады', material: 'Материал қабылданбады', achievement: 'Жетістік қабылданбады' },
    gone: { changed: 'Автор іс-шараны өзгертті. Жаңа нұсқасын көрсетіп тұрмыз, қайта тексеріңіз.', reviewed: 'Бұл өтінім қаралып қойған.' },
    failed: 'Шешім сақталмады. Байланысты және қосымшадағы кодпен кіргеніңізді тексеріңіз.',
  },
  en: {
    title: 'Moderation',
    kinds: { event: 'Events', listing: 'Listings', material: 'Materials', achievement: 'Achievements' },
    one: { event: 'Event', listing: 'Listing', material: 'Material', achievement: 'Achievement' },
    all: 'All',
    filter: 'What to show',
    waiting: (n, ago) => (n === 1 ? `1 submission is waiting, sent ${ago}.` : `${n} submissions are waiting, the oldest was sent ${ago}.`),
    sent: (kind, ago) => `${kind}, ${ago}`,
    closing: (n) => (n < 0 ? 'The deadline has passed' : n === 0 ? 'Last day to register' : n === 1 ? 'Registration closes tomorrow' : `Registration closes in ${n} days`),
    position: (index, total) => `Submission ${index} of ${total}`,
    today: (approved, rejected) => `Events today: ${approved} approved, ${rejected} declined.`,
    refresh: 'Refresh',
    refreshFailed: 'Could not refresh. Check the connection.',
    fresh: (n) => (n ? `New submissions: ${n}` : 'No new submissions'),
    empty: 'All checked',
    emptyText: 'New submissions will appear here and as a number in the menu.',
    toContent: 'Open content',

    approve: 'Approve',
    decline: 'Decline',
    left: (n) => (n === 4 ? 'Tick all 4 checks' : `${n} ${pluralEn(n, 'check', 'checks')} left`),
    openPage: 'Open the page',
    author: 'Author',
    noAuthor: 'No author',

    checks: {
      deadline: 'The deadline matches the source',
      link: 'The link opens and leads to the organiser',
      price: 'No upfront payment or suspicious contacts',
      content: 'The text and cover follow the rules',
    },
    tick: 'Tick this once you have checked it',
    grades: 'Grades',
    deadline: 'Register by',
    startsAt: 'Takes place',
    daysLeft: (n) => (n < 0 ? 'already passed' : n === 0 ? 'last day' : `in ${n} ${pluralEn(n, 'day', 'days')}`),
    source: 'Source',
    noSource: 'not given',
    noPlace: 'not given',
    organizer: 'Organiser',
    registration: 'Sign-up',
    noRegistration: 'no link',
    price: 'Entry',
    free: 'Free',
    paid: 'Paid',
    prize: 'Prize',
    where: 'Where',
    online: 'Online',
    description: 'Description',
    noDescription: 'No description.',
    photo: (n) => `Open photo ${n}`,
    more: 'Read more',
    less: 'Show less',

    when: 'When',
    topic: 'Topic',
    spots: 'Places',
    contact: 'Contact',
    link: 'Link',
    verified: 'Checked by school',
    verifiedHint: 'Turn on if the school knows the author. The card gets a green shield.',

    file: 'Open the file',
    tasks: (n) => `${n} ${pluralEn(n, 'task', 'tasks')} for the mentor`,
    noTasks: 'No tasks for the mentor: students can still open the file.',
    answer: 'Answer',
    allTasks: (n) => `Show all ${n}`,
    extraction: {
      pending: 'The file is still being read.',
      done: 'The tasks were found in the file.',
      empty: 'There were no tasks with a short answer in the file.',
      failed: 'The file could not be read.',
      unavailable: 'Reading files is switched off for now.',
    },
    extract: 'Read the file again',
    extracting: 'Reading the file',
    extracted: (n) => `Tasks found: ${n}`,
    extractFailed: 'The file could not be read',

    student: 'Student',
    noStudent: 'Name unavailable',
    result: 'Result',
    happened: 'Date',
    listed: 'The event is on the site',
    listedSame: 'The day matches.',
    listedOther: (date) => `The day does not match: the event page says ${date}.`,
    listedSource: 'Organiser’s site',
    proof: 'Proof',
    proofHint: 'Compare the name, date, level and place.',
    noProof: 'There is no file and no working link. It cannot be approved: ask for proof.',
    points: (n) => `${n} ${pluralEn(n, 'point', 'points')}`,
    grows: (site) => `Will grow in the city: ${site}`,
    achievementGone: 'This submission has already been reviewed.',

    declineTitle: { event: 'Decline this event?', listing: 'Decline this listing?', material: 'Decline this material?', achievement: 'Decline this achievement?' },
    declineText: {
      event: 'The author will see the reason, can fix the event and send it again.',
      listing: 'The submission will be deleted. The author can fix it and send a new one.',
      material: 'It will not appear in the archive. The author will see that it was not published.',
      achievement: 'The student will see the reason and can send it again.',
    },
    reasons: {
      event: ['Deadline not confirmed', 'No source', 'Breaks the rules', 'Duplicate', 'Paid, but not stated'],
      achievement: ['The proof does not open', 'The name is not visible', 'The result is not visible', 'Wrong level or place', 'Duplicate'],
    },
    reason: 'Reason',
    comment: 'Comment',
    commentHint: 'What to fix or attach',
    reasonMissing: 'Pick a reason or write your own, so the author knows what to fix.',
    confirmTitle: 'Approve this achievement?',
    confirmText: (points) => `The student gets ${points} and their city grows.`,
    confirm: 'Approve',

    approved: { event: 'The event is live', listing: 'The listing is live', material: 'The material is in the archive', achievement: 'Achievement approved' },
    rejected: { event: 'Event declined', listing: 'Listing declined', material: 'Material declined', achievement: 'Achievement declined' },
    gone: { changed: 'The author has changed the event. This is the new version, please check it again.', reviewed: 'This submission has already been reviewed.' },
    failed: 'The decision was not saved. Check the connection and that you signed in with the app code.',
  },
};

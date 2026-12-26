/** Тексты лендинга на трёх языках: первый экран, путь ученика, учителю и родителю, архив и подвал. */

import { kkUntil } from '@/lib/events';
import type { Dict } from '@/lib/i18n';
import { pluralRu } from '@/lib/plural';

export type Copy = {
  title: string[];
  lead: string;
  ctaEvents: string;
  ctaTeacher: string;
  trust: string;

  /** Направления в порядке районов города (lib/city.ts), коротко: для подписей над зданиями. */
  subjects: string[];
  subjectLabel: string;
  all: string;
  gradeLabel: string;
  anyGrade: string;
  grade: (n: number) => string;
  /** После списка классов: «7–11 кл». */
  gradeUnit: string;
  wholeCity: string;
  deck: string;
  prev: string;
  next: string;
  days: (n: number) => string;
  today: string;
  until: (date: string) => string;
  details: string;
  allEvents: string;
  allEventsText: (n: number) => string;
  emptyTitle: string;
  emptyText: string;
  emptyFilter: string;
  resetFilter: string;
  failTitle: string;
  suggest: string;

  howTitle: string;
  steps: { title: string; text: string }[];
  notify: { title: string; text: string };
  grown: { title: string; text: string };
  /** Событие и предметы для примеров, когда в афише ничего нет. */
  sampleTitle: string;
  sampleSubjects: string[];
  cityCta: string;
  cityAlt: string;

  adults: {
    title: string;
    who: string;
    note: string;
    again: string;
    teacher: {
      tab: string;
      title: string;
      text: string;
      cta: string;
      code: string;
      whom: string;
      send: (whom: string) => string;
      sent: (whom: string) => string;
      from: string;
      fromText: string;
      words: string;
      seen: string;
    };
    parent: { tab: string; title: string; text: string; cta: string; child: string; sent: string; message: (title: string, date: string) => string };
  };

  archiveTitle: string;
  archiveText: string;
  archiveCta: string;
  task: string;
  taskText: string;
  hint: string;
  suggestTitle: string;
  suggestText: string;

  footAbout: string;
  footCols: { title: string; links: { label: string; href: string }[] }[];
  langs: string;
};

export const TEXT: Dict<Copy> = {
  ru: {
    title: ['Не пропусти', 'ни одного', 'срока заявки'],
    lead: 'У каждого события в афише есть дата, до которой нужно подать заявку. Сохрани его, и мы напомним за неделю и за день.',
    ctaEvents: 'Открыть афишу',
    ctaTeacher: 'Я учитель',
    trust: 'Бесплатно. Русский, қазақша и English. Сроки проверяет модератор.',

    subjects: ['Учёба', 'Наука', 'Технологии', 'Творчество', 'Спорт', 'Экология', 'Волонтёрство'],
    subjectLabel: 'Направление',
    all: 'Все',
    gradeLabel: 'Класс',
    anyGrade: 'Любой класс',
    grade: (n) => `${n} класс`,
    gradeUnit: 'кл',
    wholeCity: 'Весь город',
    deck: 'Ближайшие сроки',
    prev: 'Предыдущие сроки',
    next: 'Следующие сроки',
    days: (n) => pluralRu(n, 'день', 'дня', 'дней'),
    today: 'сегодня',
    until: (date) => `Заявки до ${date}`,
    details: 'Подробнее',
    allEvents: 'Вся афиша',
    allEventsText: (n) => `${n} ${pluralRu(n, 'открытое событие', 'открытых события', 'открытых событий')}`,
    emptyTitle: 'Открытых событий пока нет',
    emptyText: 'Модераторы добавляют олимпиады по мере того, как организаторы открывают регистрацию. Знаешь событие, которого нет? Добавь его.',
    emptyFilter: 'Здесь открытых событий пока нет. Выбери другое направление или класс.',
    resetFilter: 'Показать все',
    failTitle: 'Афиша не загрузилась',
    suggest: 'Предложить событие',

    howTitle: 'От первой заявки до своего города',
    cityCta: 'Начать свой город',
    cityAlt: '3D-город ученика с башней Байтерек у моря',
    steps: [
      { title: 'Укажи класс и предметы', text: 'Афиша сама отберёт то, куда тебя допустят.' },
      { title: 'Сохрани событие', text: 'Оно появится в «Моём пути» с отсчётом до закрытия заявок.' },
      { title: 'Получи напоминание', text: 'За неделю и за день до срока. Родителю можно отправить в WhatsApp.' },
      { title: 'Построй свой город', text: 'Модератор подтвердил твой результат, и в 3D-городе выросло новое здание: за физику обсерватория, за код башни.' },
    ],
    notify: { title: 'AltynJol · завтра закрывается', text: 'Олимпиада по математике. Заявка ещё не подана.' },
    grown: { title: 'Результат подтверждён', text: 'В городе новое здание.' },
    sampleTitle: 'Олимпиада по математике',
    sampleSubjects: ['Математика', 'Физика'],

    adults: {
      title: 'Взрослые видят, что срок не пропущен',
      who: 'Кто вы',
      note: 'Это пример, его можно нажимать.',
      again: 'Ещё раз',
      teacher: {
        tab: 'Учителю',
        title: 'Одно нажатие, и событие видит весь класс',
        text: 'Создайте школу и отправьте ученикам ссылку, класс они выберут сами. Потом видно, сколько человек в классе сохранили событие и сколько подали заявку.',
        cta: 'Подключить школу',
        code: 'У меня есть код',
        whom: 'Кому рекомендовать',
        send: (whom) => `Рекомендовать ${whom}`,
        sent: (whom) => `Рекомендовано ${whom}`,
        from: 'От учителя',
        fromText: 'Рекомендовано твоему классу',
        words: 'Учитель физики: «Кто готов участвовать, подойдите ко мне».',
        seen: 'Так событие стоит наверху «Моего пути» у каждого ученика класса.',
      },
      parent: {
        tab: 'Родителю',
        title: 'Видно, подана ли заявка',
        text: 'Ребёнок даёт вам код, и его сроки появляются у вас. Менять за него ничего нельзя, зато можно вовремя напомнить готовым сообщением.',
        cta: 'Открыть кабинет родителя',
        child: 'Ваш ребёнок',
        sent: 'Отправлено',
        message: (title, date) => `Напоминаю: «${title}», регистрация до ${date}. Заявка уже подана?`,
      },
    },

    archiveTitle: 'Задания прошлых лет с разбором',
    archiveText: 'ЕНТ, олимпиады, SAT, IELTS, СОР и СОЧ. Наставник не выдаёт ответ, а задаёт наводящие вопросы.',
    archiveCta: 'Открыть архив',
    task: 'Задача · математика 9 кл',
    taskText: 'Сумма трёх последовательных чётных чисел равна 78. Найди наибольшее.',
    hint: 'Подсказка: обозначь среднее число как x. Чему тогда равны соседние?',
    suggestTitle: 'Знаешь олимпиаду, которой нет в афише?',
    suggestText: 'Предложи её. Модератор сверит срок, и событие увидят все, кто иначе узнал бы о нём слишком поздно.',

    footAbout: 'Афиша олимпиад и конкурсов для школьников Казахстана с датой закрытия заявок.',
    footCols: [
      { title: 'Ученикам', links: [{ label: 'Афиша', href: '/events' }, { label: 'Архив заданий', href: '/archive' }, { label: 'Мой путь', href: '/dashboard' }] },
      { title: 'Школам', links: [{ label: 'Подключить школу', href: '/school' }, { label: 'Предложить событие', href: '/publish' }, { label: 'Родителям', href: '/register?role=parent' }] },
      { title: 'Проект', links: [{ label: 'Конфиденциальность', href: '/privacy' }, { label: 'Войти', href: '/login' }] },
    ],
    langs: 'Русский · Қазақша · English',
  },
  kk: {
    title: ['Өтінім', 'мерзімін', 'өткізіп алма'],
    lead: 'Афишадағы әр іс-шараның өтінім беру мерзімі бар. Оны сақта, біз бір апта және бір күн бұрын еске саламыз.',
    ctaEvents: 'Афишаны ашу',
    ctaTeacher: 'Мен мұғаліммін',
    trust: 'Тегін. Русский, қазақша және English. Мерзімдерді модератор тексереді.',

    subjects: ['Оқу', 'Ғылым', 'Технология', 'Шығармашылық', 'Спорт', 'Экология', 'Еріктілік'],
    subjectLabel: 'Бағыт',
    all: 'Барлығы',
    gradeLabel: 'Сынып',
    anyGrade: 'Кез келген сынып',
    grade: (n) => `${n}-сынып`,
    gradeUnit: 'сын',
    wholeCity: 'Бүкіл қала',
    deck: 'Ең жақын мерзімдер',
    prev: 'Алдыңғы мерзімдер',
    next: 'Келесі мерзімдер',
    days: () => 'күн',
    today: 'бүгін',
    until: (date) => `Өтінім ${kkUntil(date)}`,
    details: 'Толығырақ',
    allEvents: 'Бүкіл афиша',
    allEventsText: (n) => `${n} ашық іс-шара`,
    emptyTitle: 'Әзірге ашық іс-шаралар жоқ',
    emptyText: 'Модераторлар олимпиадаларды ұйымдастырушылар тіркеуді ашқан сайын қосады. Афишада жоқ іс-шараны білесің бе? Қос.',
    emptyFilter: 'Мұнда әзірге ашық іс-шара жоқ. Басқа бағытты немесе сыныпты таңда.',
    resetFilter: 'Барлығын көрсету',
    failTitle: 'Афиша жүктелмеді',
    suggest: 'Іс-шара ұсыну',

    howTitle: 'Алғашқы өтінімнен өз қалаңа дейін',
    cityCta: 'Қаламды бастау',
    cityAlt: 'Теңіз жағасындағы Бәйтерегі бар оқушының 3D-қаласы',
    steps: [
      { title: 'Сынып пен пәндерді көрсет', text: 'Афиша өзің қатыса алатын іс-шараларды өзі іріктейді.' },
      { title: 'Іс-шараны сақта', text: 'Ол «Менің жолымда» өтінім жабылғанға дейінгі санақпен шығады.' },
      { title: 'Еске салу ал', text: 'Мерзімнен бір апта және бір күн бұрын. Ата-анаға WhatsApp арқылы жіберуге болады.' },
      { title: 'Өз қалаңды тұрғыз', text: 'Модератор нәтижеңді растаса, 3D-қалаңда жаңа ғимарат өседі: физика үшін обсерватория, код үшін мұнаралар.' },
    ],
    notify: { title: 'AltynJol · ертең жабылады', text: 'Математика олимпиадасы. Өтінім әлі берілмеген.' },
    grown: { title: 'Нәтиже расталды', text: 'Қалада жаңа ғимарат бар.' },
    sampleTitle: 'Математика олимпиадасы',
    sampleSubjects: ['Математика', 'Физика'],

    adults: {
      title: 'Мерзімнің өтіп кетпегенін ересектер де көреді',
      who: 'Сіз кімсіз',
      note: 'Бұл үлгі, батырмаларын басып көруге болады.',
      again: 'Қайтадан',
      teacher: {
        tab: 'Мұғалімге',
        title: 'Бір рет бассаңыз, іс-\u2060шараны бүкіл сынып көреді',
        text: 'Мектеп ашып, оқушыларға сілтеме жіберіңіз, сыныбын олар өздері таңдайды. Сосын сыныпта қанша оқушы іс-шараны сақтағаны және қаншасы өтінім бергені көрінеді.',
        cta: 'Мектепті қосу',
        code: 'Менде код бар',
        whom: 'Кімге ұсынасыз',
        send: (whom) => `Ұсыну: ${whom}`,
        sent: (whom) => `Ұсынылды: ${whom}`,
        from: 'Мұғалімнен',
        fromText: 'Сыныбыңа ұсынылған',
        words: 'Физика мұғалімі: «Қатысқысы келгендер маған келсін».',
        seen: 'Іс-шара сыныптағы әр оқушының «Менің жолымның» басында осылай тұрады.',
      },
      parent: {
        tab: 'Ата-анаға',
        title: 'Өтінім берілгені көрініп тұрады',
        text: 'Балаңыз сізге код береді, сонда оның мерзімдері сізде де шығады. Оның орнына ештеңе өзгертілмейді, бірақ дайын хабарламамен дер кезінде еске сала аласыз.',
        cta: 'Ата-ана кабинетін ашу',
        child: 'Сіздің балаңыз',
        sent: 'Жіберілді',
        message: (title, date) => `Еске саламын: «${title}», тіркеу ${kkUntil(date)}. Өтінім бердің бе?`,
      },
    },

    archiveTitle: 'Өткен жылдардың тапсырмалары талдауымен',
    archiveText: 'ҰБТ, олимпиадалар, SAT, IELTS, БЖБ және ТЖБ. Тәлімгер жауапты бермейді, жетелейтін сұрақтар қояды.',
    archiveCta: 'Мұрағатты ашу',
    task: 'Есеп · математика, 9-сынып',
    taskText: 'Қатарынан келген үш жұп санның қосындысы 78. Ең үлкенін тап.',
    hint: 'Кеңес: ортаңғы санды x деп белгіле. Сонда көршілері неге тең?',
    suggestTitle: 'Афишада жоқ олимпиаданы білесің бе?',
    suggestText: 'Ұсын. Модератор мерзімді тексереді, сосын оны кеш білуі мүмкін оқушылардың бәрі көреді.',

    footAbout: 'Қазақстан оқушыларына арналған олимпиадалар мен байқаулар афишасы, өтінім мерзімімен.',
    footCols: [
      { title: 'Оқушыларға', links: [{ label: 'Афиша', href: '/events' }, { label: 'Тапсырмалар мұрағаты', href: '/archive' }, { label: 'Менің жолым', href: '/dashboard' }] },
      { title: 'Мектептерге', links: [{ label: 'Мектепті қосу', href: '/school' }, { label: 'Іс-шара ұсыну', href: '/publish' }, { label: 'Ата-аналарға', href: '/register?role=parent' }] },
      { title: 'Жоба', links: [{ label: 'Құпиялылық', href: '/privacy' }, { label: 'Кіру', href: '/login' }] },
    ],
    langs: 'Русский · Қазақша · English',
  },
  en: {
    title: ['Never miss', 'a single', 'deadline'],
    lead: 'Every event in the list shows the date you must apply by. Save it and we will remind you a week and a day before.',
    ctaEvents: 'Open events',
    ctaTeacher: 'I am a teacher',
    trust: 'Free. Русский, қазақша and English. Deadlines are checked by a moderator.',

    subjects: ['Study', 'Science', 'Technology', 'Arts', 'Sport', 'Environment', 'Volunteering'],
    subjectLabel: 'Subject area',
    all: 'All',
    gradeLabel: 'Grade',
    anyGrade: 'Any grade',
    grade: (n) => `Grade ${n}`,
    gradeUnit: 'gr.',
    wholeCity: 'Whole city',
    deck: 'Nearest deadlines',
    prev: 'Previous deadlines',
    next: 'Next deadlines',
    days: (n) => (n === 1 ? 'day' : 'days'),
    today: 'today',
    until: (date) => `Apply by ${date}`,
    details: 'Details',
    allEvents: 'All events',
    allEventsText: (n) => `${n} open ${n === 1 ? 'event' : 'events'}`,
    emptyTitle: 'No open events yet',
    emptyText: 'Moderators add olympiads as organisers open registration. Know an event that is missing? Add it.',
    emptyFilter: 'Nothing open here yet. Pick another subject or grade.',
    resetFilter: 'Show all',
    failTitle: 'Events did not load',
    suggest: 'Suggest an event',

    howTitle: 'From your first application to a city of your own',
    cityCta: 'Start my city',
    cityAlt: 'A student’s 3D city by the sea with the Baiterek tower',
    steps: [
      { title: 'Pick your grade and subjects', text: 'The list keeps only what you are eligible for.' },
      { title: 'Save the event', text: 'It appears in “My path” with a countdown to the deadline.' },
      { title: 'Get a reminder', text: 'A week and a day before. You can send it to a parent on WhatsApp.' },
      { title: 'Build your city', text: 'Once a moderator confirms your result, a new building rises in your 3D city: an observatory for physics, towers for code.' },
    ],
    notify: { title: 'AltynJol · closes tomorrow', text: 'Maths olympiad. You have not applied yet.' },
    grown: { title: 'Result confirmed', text: 'There is a new building in the city.' },
    sampleTitle: 'Maths olympiad',
    sampleSubjects: ['Maths', 'Physics'],

    adults: {
      title: 'Adults can see that no deadline slips by',
      who: 'Who you are',
      note: 'This is an example, go ahead and press it.',
      again: 'Once more',
      teacher: {
        tab: 'For teachers',
        title: 'One tap and the whole class sees the event',
        text: 'Create your school and send students a link, they pick their class themselves. Then you can see how many in each class saved an event and how many applied.',
        cta: 'Connect a school',
        code: 'I have a code',
        whom: 'Who to recommend it to',
        send: (whom) => `Recommend to ${whom}`,
        sent: (whom) => `Recommended to ${whom}`,
        from: 'From your teacher',
        fromText: 'Recommended to your class',
        words: 'Physics teacher: “If you want to take part, come and see me.”',
        seen: 'This is how the event sits at the top of “My path” for every student in the class.',
      },
      parent: {
        tab: 'For parents',
        title: 'See whether the application is in',
        text: 'Your child gives you a code and their deadlines show up on your side. You cannot change anything for them, but you can remind them in time with a ready message.',
        cta: 'Open the parent page',
        child: 'Your child',
        sent: 'Sent',
        message: (title, date) => `A reminder: “${title}”, registration closes on ${date}. Have you applied yet?`,
      },
    },

    archiveTitle: 'Past tasks with solutions',
    archiveText: 'UNT, olympiads, SAT, IELTS and term tests. The mentor asks guiding questions instead of giving the answer.',
    archiveCta: 'Open the archive',
    task: 'Task · maths grade 9',
    taskText: 'Three consecutive even numbers add up to 78. Find the largest.',
    hint: 'Hint: call the middle number x. What are its neighbours then?',
    suggestTitle: 'Know an olympiad that is not listed?',
    suggestText: 'Suggest it. A moderator checks the deadline and everyone who would have heard too late gets to see it.',

    footAbout: 'Olympiads and contests for school students in Kazakhstan, with application deadlines.',
    footCols: [
      { title: 'Students', links: [{ label: 'Events', href: '/events' }, { label: 'Task archive', href: '/archive' }, { label: 'My path', href: '/dashboard' }] },
      { title: 'Schools', links: [{ label: 'Connect a school', href: '/school' }, { label: 'Suggest an event', href: '/publish' }, { label: 'Parents', href: '/register?role=parent' }] },
      { title: 'Project', links: [{ label: 'Privacy', href: '/privacy' }, { label: 'Log in', href: '/login' }] },
    ],
    langs: 'Русский · Қазақша · English',
  },
};

import type { Dict } from '@/lib/i18n';
import { pluralEn, pluralRu } from '@/lib/plural';

/** Ученику «ты», учителю «вы». */
export type Step = 'classcode' | 'grade' | 'subjects' | 'goal' | 'interests' | 'classname' | 'teachsubjects';

export const TEXT: Dict<{
  steps: Record<Step, { title: string; hint: string }>;
  stepOf: (n: number, total: number) => string;
  back: string;
  next: string;
  finish: string;
  later: string;
  signOut: string;
  grade: string;
  gradeName: (n: number) => string;
  topics: (n: number) => string;
  className: string;
  classNamePh: string;
  studentCode: string;
  ownGoal: string;
  ownGoalPh: string;
  /** Подписи к числу подходящих событий: само число рисуется отдельно. */
  open: (n: number) => string;
  fits: (n: number) => string;
  none: string;
  doneTitle: (name: string) => string;
  doneStudent: string;
  doneClosest: string;
  doneEmpty: string;
  doneTeacher: string;
  doneRedirect: string;
  toEvents: string;
  toHome: string;
  toTeacher: string;
  copy: string;
  copied: string;
  share: string;
  shareText: (name: string, code: string) => string;
  cityTitle: string;
  cityText: string;
  errNoClass: string;
  errJoin: string;
  errSubjects: string;
  errRename: string;
  errSession: string;
  errSave: string;
}> = {
  ru: {
    steps: {
      grade: { title: 'В каком ты классе?', hint: 'Покажем олимпиады и конкурсы, куда можно подать заявку в твоём классе.' },
      interests: { title: 'Что тебе интересно?', hint: 'Выбери пару тем, по ним подберём события. Поменять можно в профиле.' },
      classcode: { title: 'Код класса', hint: 'Шесть символов от классного руководителя: по ним учитель увидит твой прогресс. Кода нет? Его можно ввести позже в профиле.' },
      subjects: { title: 'Какие предметы тебе нужны?', hint: 'Можно выбрать несколько, план построится по каждому.' },
      goal: { title: 'Чего хочешь добиться?', hint: 'Цель задаёт темп: подготовка к экзамену и повторение темы идут по-разному.' },
      classname: { title: 'Как называется ваш класс?', hint: 'Ученики увидят это название, когда подключатся по коду. Например: 9А или «Физика, 11 класс».' },
      teachsubjects: { title: 'Какие предметы вы ведёте?', hint: 'Панель класса откроется сразу на них.' },
    },
    stepOf: (n, total) => `Шаг ${n} из ${total}`,
    back: 'Назад',
    next: 'Далее',
    finish: 'Готово',
    later: 'Пропустить',
    signOut: 'Выйти',
    grade: 'класс',
    gradeName: (n) => `${n} класс`,
    topics: (n) => `${n} ${pluralRu(n, 'тема', 'темы', 'тем')}`,
    className: 'Название класса',
    classNamePh: 'Например: 9А',
    studentCode: 'Код для учеников',
    ownGoal: 'К чему готовишься?',
    ownGoalPh: 'Например: пересдать геометрию за 9 класс',
    open: (n) => `${pluralRu(n, 'событие открыто', 'события открыты', 'событий открыто')} для тебя`,
    fits: (n) => `${pluralRu(n, 'событие подходит', 'события подходят', 'событий подходит')}`,
    none: 'По таким темам открытых событий сейчас нет. Можно добавить ещё пару тем.',
    doneTitle: (name) => (name ? `Готово, ${name}!` : 'Готово!'),
    doneStudent: 'Сохрани то, что нравится: напомним письмом за неделю и за день до срока.',
    doneClosest: 'Точно по твоим темам сейчас пусто, поэтому вот ближайшие события для твоего класса.',
    doneEmpty: 'Открытых событий для твоего класса сейчас нет. Новые появляются в афише.',
    doneTeacher: 'Отправьте код ученикам: они введут его в профиле и появятся в вашем классе.',
    doneRedirect: 'Возвращаем на прежнюю страницу',
    toEvents: 'Открыть афишу',
    toHome: 'Мой путь',
    toTeacher: 'К панели класса',
    copy: 'Скопировать',
    copied: 'Код скопирован',
    share: 'Отправить в WhatsApp',
    shareText: (name, code) => `Подключайтесь к классу «${name}» в AltynJol: код ${code}`,
    cityTitle: 'Здесь вырастет твой город',
    cityText: 'Каждое подтверждённое достижение ставит в нём новое здание.',
    errNoClass: 'Класс с таким кодом не найден. Проверь код у учителя.',
    errJoin: 'Не получилось присоединиться к классу. Попробуй ещё раз.',
    errSubjects: 'Предметы не сохранились. Проверьте связь и попробуйте ещё раз.',
    errRename: 'Предметы сохранены, а название класса нет. Его можно задать позже в профиле.',
    errSession: 'Вход устарел. Войди заново.',
    errSave: 'Не сохранилось. Проверь связь и нажми ещё раз.',
  },
  kk: {
    steps: {
      grade: { title: 'Нешінші сыныпта оқисың?', hint: 'Сыныбыңа сай олимпиадалар мен байқауларды көрсетеміз.' },
      interests: { title: 'Саған не қызық?', hint: 'Бірнеше тақырып таңда, солар бойынша іс-шара іріктейміз. Профильде өзгертуге болады.' },
      classcode: { title: 'Сынып коды', hint: 'Сынып жетекшісі берген алты таңба: сол арқылы мұғалім үлгеріміңді көреді. Код жоқ па? Кейін профильде енгізуге болады.' },
      subjects: { title: 'Саған қай пәндер керек?', hint: 'Бірнешеуін таңдауға болады, жоспар әрқайсысы бойынша құрылады.' },
      goal: { title: 'Қандай мақсатың бар?', hint: 'Мақсат қарқынды белгілейді: емтиханға дайындық пен тақырыпты қайталау әртүрлі жүреді.' },
      classname: { title: 'Сыныбыңыз қалай аталады?', hint: 'Оқушылар кодпен қосылғанда осы атауды көреді. Мысалы: 9А немесе «Физика, 11-сынып».' },
      teachsubjects: { title: 'Қай пәндерді жүргізесіз?', hint: 'Сынып панелі бірден осылармен ашылады.' },
    },
    stepOf: (n, total) => `${total} қадамның ${n}-і`,
    back: 'Артқа',
    next: 'Әрі қарай',
    finish: 'Дайын',
    later: 'Өткізіп жіберу',
    signOut: 'Шығу',
    grade: 'сынып',
    gradeName: (n) => `${n}-сынып`,
    topics: (n) => `${n} тақырып`,
    className: 'Сынып атауы',
    classNamePh: 'Мысалы: 9А',
    studentCode: 'Оқушыларға арналған код',
    ownGoal: 'Неге дайындалып жүрсің?',
    ownGoalPh: 'Мысалы: 9-сыныптың геометриясын қайта тапсыру',
    open: () => 'іс-шара саған ашық',
    fits: () => 'іс-шара сай келеді',
    none: 'Мұндай тақырыптар бойынша қазір ашық іс-шара жоқ. Тағы бірнеше тақырып қосуға болады.',
    doneTitle: (name) => (name ? `Дайын, ${name}!` : 'Дайын!'),
    doneStudent: 'Ұнағанын сақта: мерзіміне бір апта және бір күн қалғанда хатпен еске саламыз.',
    doneClosest: 'Дәл сенің тақырыптарың бойынша қазір бос, сондықтан сыныбыңа сай ең жақын іс-шаралар осы.',
    doneEmpty: 'Қазір сыныбыңа сай ашық іс-шара жоқ. Жаңалары афишада шығады.',
    doneTeacher: 'Кодты оқушыларға жіберіңіз: олар профильде енгізіп, сыныбыңызға қосылады.',
    doneRedirect: 'Алдыңғы бетке қайтарамыз',
    toEvents: 'Афишаны ашу',
    toHome: 'Жолым',
    toTeacher: 'Сынып панеліне',
    copy: 'Көшіру',
    copied: 'Код көшірілді',
    share: 'WhatsApp арқылы жіберу',
    shareText: (name, code) => `AltynJol-дағы «${name}» сыныбына қосылыңыз: код ${code}`,
    cityTitle: 'Мұнда сенің қалаң өседі',
    cityText: 'Әр расталған жетістік онда жаңа ғимарат салады.',
    errNoClass: 'Мұндай кодпен сынып табылмады. Кодты мұғалімнен тексер.',
    errJoin: 'Сыныпқа қосылу мүмкін болмады. Қайталап көр.',
    errSubjects: 'Пәндер сақталмады. Байланысты тексеріп, қайталап көріңіз.',
    errRename: 'Пәндер сақталды, бірақ сынып атауы сақталмады. Оны кейін профильде қоюға болады.',
    errSession: 'Кіру мерзімі өтті. Қайта кір.',
    errSave: 'Сақталмады. Байланысты тексеріп, қайта бас.',
  },
  en: {
    steps: {
      grade: { title: 'Which grade are you in?', hint: 'We will show olympiads and contests you can apply to in your grade.' },
      interests: { title: 'What are you into?', hint: 'Pick a few topics and we will match events to them. You can change this in your profile.' },
      classcode: { title: 'Class code', hint: 'Six characters from your form teacher, so they can see your progress. No code yet? Enter it later in your profile.' },
      subjects: { title: 'Which subjects do you need?', hint: 'Pick several if you like, the plan covers each one.' },
      goal: { title: 'What do you want to achieve?', hint: 'Your goal sets the pace: exam prep and revising a topic work differently.' },
      classname: { title: 'What is your class called?', hint: 'Students see this name when they join with the code. For example: 9A or “Physics, grade 11”.' },
      teachsubjects: { title: 'Which subjects do you teach?', hint: 'The class dashboard will open on these.' },
    },
    stepOf: (n, total) => `Step ${n} of ${total}`,
    back: 'Back',
    next: 'Next',
    finish: 'Done',
    later: 'Skip',
    signOut: 'Log out',
    grade: 'grade',
    gradeName: (n) => `Grade ${n}`,
    topics: (n) => `${n} ${pluralEn(n, 'topic', 'topics')}`,
    className: 'Class name',
    classNamePh: 'For example: 9A',
    studentCode: 'Code for students',
    ownGoal: 'What are you preparing for?',
    ownGoalPh: 'For example: retake grade 9 geometry',
    open: (n) => `${pluralEn(n, 'event is', 'events are')} open for you`,
    fits: (n) => `${pluralEn(n, 'event fits', 'events fit')}`,
    none: 'No open events match these topics right now. You can add a couple more.',
    doneTitle: (name) => (name ? `Done, ${name}!` : 'Done!'),
    doneStudent: 'Save what you like: we will email you a week and a day before the deadline.',
    doneClosest: 'Nothing matches your topics exactly right now, so here are the closest events for your grade.',
    doneEmpty: 'There are no open events for your grade right now. New ones appear in Events.',
    doneTeacher: 'Send the code to your students: they enter it in their profile and join your class.',
    doneRedirect: 'Taking you back to where you were',
    toEvents: 'Open events',
    toHome: 'My path',
    toTeacher: 'Class dashboard',
    copy: 'Copy',
    copied: 'Code copied',
    share: 'Send on WhatsApp',
    shareText: (name, code) => `Join the class “${name}” on AltynJol: code ${code}`,
    cityTitle: 'Your city will grow here',
    cityText: 'Every confirmed achievement adds a new building.',
    errNoClass: 'No class with this code. Check it with your teacher.',
    errJoin: 'Could not join the class. Please try again.',
    errSubjects: 'Subjects were not saved. Check your connection and try again.',
    errRename: 'Subjects are saved, the class name is not. You can set it later in your profile.',
    errSession: 'Your session has expired. Log in again.',
    errSave: 'Not saved. Check your connection and press again.',
  },
};

export type OnboardingText = (typeof TEXT)['ru'];

/**
 * Тексты страницы о данных. Написаны по тому, что лежит в базе, а не по
 * шаблону: каждая строка «Что хранится» — это таблица или группа колонок.
 * Меняется база или права доступа, меняется и этот файл.
 *
 *   Аккаунт      auth.users, auth.sessions, profiles.role
 *   Профиль      profiles
 *   События      event_saves
 *   Достижения   portfolio_achievements и закрытое хранилище файлов
 *   Школа        school_members
 *   Друзья       friendships, family_bonds, parent_invites
 *   Согласие     parent_consents, consent_requests
 *   Публикации   published_events, published_listings, archive_materials
 *   Письма       deadline_reminders, weekly_digests
 *   План         event_plans
 *   Уведомления  push_subscriptions
 *   Раньше       task_attempts, student_diagnostics, student_progress, chat_messages
 */

import type { Dict } from '@/lib/i18n';

/** Когда текст последний раз сверяли с базой. */
export const UPDATED = '2026-12-24';

export type Fact = [title: string, text: string];

export interface PrivacyText {
  metaTitle: string;
  metaText: string;
  title: string;
  lead: string;
  updated: string;
  promises: string[];
  contents: string;
  stored: string;
  storedList: Fact[];
  local: string;
  localText: string[];
  seen: string;
  seenList: Fact[];
  where: string;
  whereLead: string;
  whereList: Fact[];
  mentor: Fact;
  minors: string;
  minorsText: string[];
  remove: string;
  removeText: string[];
  removeContact: string;
  removeAdmin: string;
  removeMessage: string;
  settings: string;
}

export const TEXT: Dict<PrivacyText> = {
  ru: {
    metaTitle: 'Данные и приватность',
    metaText: 'Что AltynJol хранит об ученике, кто это видит, где это лежит и как удалить аккаунт.',
    title: 'Данные и приватность',
    lead: 'AltynJol пользуются школьники, поэтому здесь без общих слов: что лежит в базе, кто это видит и как это удалить.',
    updated: 'Обновлено',
    promises: ['Данные не продаются и не передаются рекламодателям', 'Нет рекламных сетей и счётчиков, которые следят за посетителями', 'ИИН, домашний адрес и геолокация не запрашиваются'],
    contents: 'На странице',
    stored: 'Что хранится',
    storedList: [
      ['Аккаунт', 'Имя, почта и роль. При входе через Google имя и почта приходят оттуда. Пароль хранится в виде хеша, прочитать его нельзя. Служба входа записывает время, IP-адрес и браузер.'],
      ['Профиль', 'Класс и интересы: по ним подбираются события. По желанию фото, рассказ о себе, время на команду, цель, уровень, ссылки на соцсети и телефон.'],
      ['События', 'Какие события сохранены и где отмечены заявка или участие. По ним приходят напоминания о сроках.'],
      ['План до старта', 'Удобные дни недели и отмеченные шаги. План видит только сам ученик.'],
      ['Достижения', 'Название, уровень, место, дата и файл с подтверждением, например фото грамоты.'],
      ['Школа', 'Школа, класс и дата, когда ученик присоединился.'],
      ['Друзья и семья', 'Список друзей, заявки и связь с аккаунтом родителя.'],
      ['Согласие родителя', 'Имя взрослого, который дал согласие, дата и способ.'],
      ['Публикации', 'События, объявления и материалы, которые человек отправил, вместе с контактом, указанным в объявлении.'],
      ['Письма', 'Какие напоминания уже отправлены, чтобы не прислать их дважды.'],
      ['Уведомления на телефон', 'Если их включить: адрес, который браузер выдал для уведомлений, язык и день последнего уведомления.'],
      ['Ранняя версия', 'Решённые задания, диагностика и сообщения помощнику у тех, кто пользовался сайтом раньше. Эти разделы закрыты, новое туда не записывается.'],
    ],
    local: 'Что остаётся в браузере',
    localText: [
      'Ответы на задания архива, разговор с наставником и черновики форм хранятся только на устройстве. На другом телефоне их не будет, а очистка данных браузера их сотрёт.',
      'Куки нужны для входа, языка и темы. Других нет.',
    ],
    seen: 'Кто это видит',
    seenList: [
      ['Друзья', 'Профиль без телефона, цели и уровня, а ещё сохранённые события. События можно скрыть в настройках.'],
      ['Другие ученики', 'Имя, фото, класс и интересы. Из поиска можно выйти в настройках.'],
      ['Родитель', 'После ввода кода от ребёнка: профиль, сохранённые события со сроками, имена и классы друзей. Друзей ребёнок может скрыть.'],
      ['Школа и учителя', 'Только числа по классам: сколько учеников, сколько сохранили события и подали заявку. Без имён.'],
      ['Модераторы', 'Публикации до одобрения и имена их авторов.'],
      ['Администраторы', 'Имя, почту, класс, роль и достижения с файлами, чтобы их подтвердить. Вход только со вторым фактором.'],
      ['Гости сайта', 'Только одобренные события афиши.'],
    ],
    where: 'Где это лежит',
    whereLead: 'Сайт собран из нескольких сервисов. Каждый получает только то, что нужно для его работы.',
    whereList: [
      ['Supabase', 'База данных, файлы и вход. Серверы в Сингапуре.'],
      ['Vercel', 'Показывает сам сайт и принимает запросы к нему.'],
      ['Resend', 'Отправляет письма с напоминаниями: получает имя, почту и список событий.'],
      ['Apple, Google, Mozilla, Microsoft', 'Доставляют уведомления на телефон, если они включены. Текст зашифрован, прочитать его может только браузер.'],
      ['Google', 'Вход через Google, если выбран этот способ.'],
    ],
    mentor: ['Google Gemini', 'Подсказки наставника в архиве: туда уходят задание и текст сообщения, без имени и почты.'],
    minors: 'Если ученику нет 18 лет',
    minorsText: [
      'На обработку данных нужно согласие родителя или законного представителя. Ученик отправляет ему ссылку, аккаунт для этого не нужен. Школа может собрать согласия на бумаге и отметить это сама.',
      'Согласие можно отозвать в любой момент. Тогда аккаунт ребёнка удаляется вместе с данными.',
    ],
    remove: 'Как исправить или удалить',
    removeText: ['Имя, класс, фото и остальное меняются в профиле, видимость в настройках приватности.'],
    removeContact: 'Чтобы удалить аккаунт целиком, напишите нам с той почты, на которую он зарегистрирован. Удалим профиль, события, достижения и файлы.',
    removeAdmin: 'Аккаунт целиком, вместе с событиями, достижениями и файлами, удаляет администратор AltynJol.',
    removeMessage: 'Здравствуйте! Хочу удалить аккаунт в AltynJol вместе с данными. Почта аккаунта: ',
    settings: 'Настройки приватности',
  },
  kk: {
    metaTitle: 'Деректер мен құпиялылық',
    metaText: 'AltynJol оқушы туралы не сақтайды, оны кім көреді, қайда сақталады және аккаунтты қалай жоюға болады.',
    title: 'Деректер мен құпиялылық',
    lead: 'AltynJol-ды оқушылар қолданады, сондықтан мұнда жалпы сөз жоқ: базада не жатыр, оны кім көреді және қалай жоюға болады.',
    updated: 'Жаңартылды:',
    promises: ['Деректер сатылмайды және жарнама берушілерге берілмейді', 'Келушілерді бақылайтын жарнама желілері мен есептегіштер жоқ', 'ЖСН, үй мекенжайы және геолокация сұралмайды'],
    contents: 'Осы бетте',
    stored: 'Не сақталады',
    storedList: [
      ['Аккаунт', 'Аты, поштасы және рөлі. Google арқылы кіргенде аты мен поштасы сол жақтан келеді. Құпия сөз хеш түрінде сақталады, оны оқу мүмкін емес. Кіру қызметі уақытты, IP мекенжайды және браузерді жазады.'],
      ['Профиль', 'Сынып пен қызығушылықтар: іс-шаралар солар бойынша іріктеледі. Қалауы бойынша фото, өзі туралы әңгіме, командаға уақыты, мақсат, деңгей, әлеуметтік желі сілтемелері және телефон.'],
      ['Іс-шаралар', 'Қай іс-шаралар сақталғаны, өтінім не қатысу қайда белгіленгені. Мерзім туралы еске салулар солар бойынша келеді.'],
      ['Басталғанға дейінгі жоспар', 'Ыңғайлы апта күндері мен белгіленген қадамдар. Жоспарды тек оқушының өзі көреді.'],
      ['Жетістіктер', 'Атауы, деңгейі, орны, күні және растайтын файл, мысалы грамотаның фотосы.'],
      ['Мектеп', 'Мектеп, сынып және оқушы қосылған күн.'],
      ['Достар мен отбасы', 'Достар тізімі, өтінімдер және ата-ана аккаунтымен байланыс.'],
      ['Ата-ананың келісімі', 'Келісім берген ересек адамның аты, күні және тәсілі.'],
      ['Жарияланымдар', 'Адам жіберген іс-шаралар, хабарландырулар мен материалдар, хабарландыруда көрсетілген байланыспен бірге.'],
      ['Хаттар', 'Қай еске салулар жіберілгені: екі рет жібермеу үшін.'],
      ['Телефонға хабарландыру', 'Қосылған болса: браузер хабарландыру үшін берген мекенжай, тіл және соңғы хабарландыру күні.'],
      ['Бұрынғы нұсқа', 'Сайтты ертерек қолданғандардың шешкен тапсырмалары, диагностикасы және көмекшіге жазған хабарлары. Бұл бөлімдер жабық, оған жаңа ештеңе жазылмайды.'],
    ],
    local: 'Браузерде не қалады',
    localText: [
      'Мұрағат тапсырмаларының жауаптары, тәлімгермен әңгіме және форма нобайлары тек құрылғыда сақталады. Басқа телефонда олар болмайды, ал браузер деректерін тазалау оларды өшіреді.',
      'Кукилер кіру, тіл және тақырып үшін керек. Басқалары жоқ.',
    ],
    seen: 'Мұны кім көреді',
    seenList: [
      ['Достар', 'Телефон, мақсат пен деңгейден басқа бүкіл профиль және сақталған іс-шаралар. Іс-шараларды баптауларда жасыруға болады.'],
      ['Басқа оқушылар', 'Аты, фотосы, сыныбы және қызығушылықтары. Іздеуден баптауларда шығуға болады.'],
      ['Ата-ана', 'Баладан алған кодты енгізгеннен кейін: профиль, мерзімдерімен сақталған іс-шаралар, достарының аты мен сыныбы. Достарын бала жасыра алады.'],
      ['Мектеп пен мұғалімдер', 'Тек сынып бойынша сандар: қанша оқушы, қаншасы іс-шара сақтап, өтінім бергені. Аттары жоқ.'],
      ['Модераторлар', 'Мақұлданғанға дейінгі жарияланымдар және авторларының аты.'],
      ['Әкімшілер', 'Аты, поштасы, сыныбы, рөлі және растау үшін файлдарымен жетістіктер. Кіру тек екінші фактормен.'],
      ['Сайт қонақтары', 'Тек афишаның мақұлданған іс-шаралары.'],
    ],
    where: 'Қайда сақталады',
    whereLead: 'Сайт бірнеше қызметтен құралған. Әрқайсысы өз жұмысына керегін ғана алады.',
    whereList: [
      ['Supabase', 'Дерекқор, файлдар және кіру. Серверлер Сингапурда.'],
      ['Vercel', 'Сайттың өзін көрсетеді және оған келген сұрауларды қабылдайды.'],
      ['Resend', 'Еске салу хаттарын жібереді: атын, поштасын және іс-шаралар тізімін алады.'],
      ['Apple, Google, Mozilla, Microsoft', 'Қосылған болса, телефонға хабарландыру жеткізеді. Мәтіні шифрланған, оны тек браузер оқи алады.'],
      ['Google', 'Осы тәсіл таңдалса, Google арқылы кіру.'],
    ],
    mentor: ['Google Gemini', 'Мұрағаттағы тәлімгердің кеңестері: оған тапсырма мен хабар мәтіні жіберіледі, аты мен поштасы жіберілмейді.'],
    minors: 'Оқушы 18 жасқа толмаса',
    minorsText: [
      'Деректерді өңдеуге ата-ананың не заңды өкілдің келісімі керек. Оқушы оған сілтеме жібереді, ол үшін аккаунт қажет емес. Мектеп келісімдерді қағазға жинап, өзі белгілей алады.',
      'Келісімді кез келген уақытта қайтарып алуға болады. Сонда баланың аккаунты деректерімен бірге жойылады.',
    ],
    remove: 'Қалай түзетуге не жоюға болады',
    removeText: ['Аты, сыныбы, фотосы және қалғаны профильде, көрінуі құпиялылық баптауларында өзгереді.'],
    removeContact: 'Аккаунтты толық жою үшін ол тіркелген поштадан бізге жазыңыз. Профильді, іс-шараларды, жетістіктерді және файлдарды жоямыз.',
    removeAdmin: 'Аккаунтты іс-шараларымен, жетістіктерімен және файлдарымен бірге AltynJol әкімшісі толық жояды.',
    removeMessage: 'Сәлеметсіз бе! AltynJol аккаунтымды деректерімен бірге жойғым келеді. Аккаунт поштасы: ',
    settings: 'Құпиялылық баптаулары',
  },
  en: {
    metaTitle: 'Data and privacy',
    metaText: 'What AltynJol stores about a student, who can see it, where it is kept and how to delete an account.',
    title: 'Data and privacy',
    lead: 'AltynJol is used by school students, so this page is specific: what is in the database, who can see it and how to delete it.',
    updated: 'Updated',
    promises: ['Data is never sold or passed to advertisers', 'No ad networks and no counters that follow visitors', 'We never ask for an ID number, home address or location'],
    contents: 'On this page',
    stored: 'What is stored',
    storedList: [
      ['Account', 'Name, email and role. With Google sign-in the name and email come from Google. The password is stored as a hash and cannot be read. The sign-in service records the time, IP address and browser.'],
      ['Profile', 'Grade and interests: events are matched to them. If you choose to add them: photo, bio, time for a team, goal, level, social links and phone.'],
      ['Events', 'Which events are saved and where an application or participation is marked. Deadline reminders are based on this.'],
      ['Plan until the start', 'Convenient weekdays and ticked steps. Only the student sees the plan.'],
      ['Achievements', 'Title, level, place, date and a file that proves it, for example a photo of a certificate.'],
      ['School', 'School, class and the date the student joined.'],
      ['Friends and family', 'The friends list, requests and the connection to a parent account.'],
      ['Parent consent', 'The name of the adult who agreed, the date and the way it was given.'],
      ['Posts', 'Events, listings and materials a person has sent, together with the contact written in the listing.'],
      ['Emails', 'Which reminders have already been sent, so that none is sent twice.'],
      ['Phone notifications', 'If switched on: the address your browser issued for notifications, the language and the day of the last one.'],
      ['Earlier version', 'Solved tasks, diagnostics and messages to the assistant from people who used the site before. These sections are closed and nothing new is written there.'],
    ],
    local: 'What stays in the browser',
    localText: [
      'Answers to archive tasks, the talk with the mentor and form drafts are kept on the device only. They will not appear on another phone, and clearing browser data removes them.',
      'Cookies are needed for sign-in, language and theme. There are no others.',
    ],
    seen: 'Who can see it',
    seenList: [
      ['Friends', 'The profile without the phone number, goal and level, and also saved events. Events can be hidden in settings.'],
      ['Other students', 'Name, photo, grade and interests. You can leave the search in settings.'],
      ['Parent', 'After entering the child’s code: the profile, saved events with deadlines, names and grades of friends. The child can hide friends.'],
      ['School and teachers', 'Only numbers by class: how many students there are, how many saved events and applied. No names.'],
      ['Moderators', 'Posts before approval and the names of their authors.'],
      ['Administrators', 'Name, email, grade, role and achievements with files, to confirm them. They sign in with a second factor only.'],
      ['Site visitors', 'Only approved events.'],
    ],
    where: 'Where it is kept',
    whereLead: 'The site is built from several services. Each one gets only what it needs to work.',
    whereList: [
      ['Supabase', 'Database, files and sign-in. The servers are in Singapore.'],
      ['Vercel', 'Serves the site itself and receives requests to it.'],
      ['Resend', 'Sends reminder emails: it gets the name, the email and the list of events.'],
      ['Apple, Google, Mozilla, Microsoft', 'Deliver phone notifications if they are on. The text is encrypted, only the browser can read it.'],
      ['Google', 'Google sign-in, if you choose it.'],
    ],
    mentor: ['Google Gemini', 'Hints from the archive mentor: it gets the task and the text of the message, without a name or email.'],
    minors: 'If the student is under 18',
    minorsText: [
      'Processing data requires the consent of a parent or legal guardian. The student sends them a link, no account is needed. A school can collect consents on paper and mark this itself.',
      'Consent can be withdrawn at any time. The child’s account is then deleted together with the data.',
    ],
    remove: 'How to correct or delete it',
    removeText: ['Name, grade, photo and the rest are changed in the profile, visibility in the privacy settings.'],
    removeContact: 'To delete the whole account, write to us from the email it is registered with. We will delete the profile, events, achievements and files.',
    removeAdmin: 'The whole account, with its events, achievements and files, is deleted by the AltynJol administrator.',
    removeMessage: 'Hello! I would like to delete my AltynJol account together with its data. Account email: ',
    settings: 'Privacy settings',
  },
};

'use client';

/**
 * Лендинг AltynJol, направление «Город у моря».
 *
 * Пилот собран вокруг одной проблемы: ученик узнаёт об олимпиаде, когда
 * регистрация уже закрылась. Первый экран обещает не пропустить срок и сразу
 * показывает ближайший из живой афиши с выбором класса. Дальше события,
 * которые закрываются скоро, путь ученика (за прокруткой растёт город),
 * подключение школы, архив заданий и «предложить событие».
 *
 * Данные только настоящие. Если в афише нет открытых событий, экран честно
 * говорит об этом и предлагает добавить событие, а не рисует пример.
 * Макеты уведомления и страницы школы подписаны как пример интерфейса.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from '@/lib/navigation';
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { Icon } from '@/components/Icon';
import { useLoadFailedText } from '@/components/LoadFailed';
import { Logo } from '@/components/Logo';
import { EventCard } from '@/components/EventCard';
import { Reveal } from '@/components/motion';
import { CityArt, type CityShot } from '@/components/city/CityArt';
import { LiveCity } from '@/components/city/LiveCity';
import { Wave } from '@/components/city/Wave';
import { EventCover } from '@/components/EventCover';
import { Button, ButtonLink, MoreLink, Skeleton } from '@/components/ui';
import { Segmented } from '@/components/ui/Segmented';
import { useLang, type Dict, type Language } from '@/lib/i18n';
import { usePublishedEventsState, useSavedEvents } from '@/lib/supabase/events';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { EVENT_SUBJECTS, eventStatus, formatEventDate, gradesLabel, kkUntil, type SchoolEvent } from '@/lib/events';
import { almatyDateIso, daysBetween } from '@/lib/date';
import { pluralRu } from '@/lib/plural';
import { SPRING } from '@/lib/motion-config';
import { SITE_NAME } from '@/lib/site';
import { glue } from '@/lib/typo';
import { safeExternalUrl } from '@/lib/safeUrl';

type Copy = {
  title: string[];
  lead: string;
  ctaEvents: string;
  ctaTeacher: string;
  trust: string;
  nearestFor: (grade: number | null) => string;
  allGrades: string;
  days: (n: number) => string;
  hours: (n: number) => string;
  today: string;
  openFor: (done: number, total: number) => string;
  until: (date: string) => string;
  apply: string;
  remind: string;
  reminded: string;
  emptyTitle: string;
  failTitle: string;
  emptyText: string;
  emptyGrade: string;
  suggest: string;
  openEvents: string;
  weekTitle: string;
  soonTitle: string;
  allEvents: string;
  howTitle: string;
  steps: { title: string; text: string }[];
  example: string;
  notify: { title: string; text: string };
  schoolTitle: string;
  schoolText: string;
  schoolCta: string;
  schoolCode: string;
  schoolName: string;
  schoolNote: string;
  studentLink: string;
  copy: string;
  copied: string;
  waiting: string;
  teachers: { name: string; role: string }[];
  accept: string;
  accepted: string;
  cityCta: string;
  cityAlt: string;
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

const TEXT: Dict<Copy> = {
  ru: {
    title: ['Не пропусти', 'ни одного', 'срока заявки'],
    lead: 'У каждого события в афише есть дата, до которой нужно подать заявку. Сохрани его, и мы напомним за неделю и за день.',
    ctaEvents: 'Открыть афишу',
    ctaTeacher: 'Я учитель',
    trust: 'Бесплатно. Русский, қазақша и English. Сроки проверяет модератор.',
    nearestFor: (g) => (g ? `Ближайший срок для ${g} класса` : 'Ближайший срок'),
    allGrades: 'Все',
    days: (n) => pluralRu(n, 'день', 'дня', 'дней'),
    hours: (n) => `и ${n} ${pluralRu(n, 'час', 'часа', 'часов')}`,
    today: 'последний день',
    openFor: (d, t) => `Регистрация открыта ${d} из ${t} ${pluralRu(t, 'дня', 'дней', 'дней')}`,
    until: (date) => `до ${date}`,
    apply: 'Подать заявку',
    remind: 'Напомнить',
    reminded: 'Напомним',
    emptyTitle: 'Открытых событий пока нет',
    failTitle: 'Афиша не загрузилась',
    emptyText: 'Модераторы добавляют олимпиады по мере того, как организаторы открывают регистрацию. Знаешь событие, которого нет? Добавь его.',
    emptyGrade: 'Для этого класса открытых событий нет. Выбери другой класс или открой всю афишу.',
    suggest: 'Предложить событие',
    openEvents: 'Открыть афишу',
    weekTitle: 'Ещё закрываются на этой неделе',
    soonTitle: 'Следующие сроки',
    allEvents: 'Вся афиша',
    howTitle: 'От первой заявки до своего города',
    cityCta: 'Начать свой город',
    cityAlt: '3D-город ученика с башней Байтерек у моря',
    steps: [
      { title: 'Укажи класс и предметы', text: 'Афиша сама отберёт то, куда тебя допустят.' },
      { title: 'Сохрани событие', text: 'Оно появится в «Моём пути» с отсчётом до закрытия заявок.' },
      { title: 'Получи напоминание', text: 'За неделю и за день до срока. Родителю можно отправить в WhatsApp.' },
      { title: 'Построй свой город', text: 'Модератор подтвердил твой результат, и в 3D-городе выросло новое здание: за физику обсерватория, за код башни.' },
    ],
    example: 'пример напоминания',
    notify: { title: 'AltynJol · завтра закрывается', text: 'Олимпиада по математике. Заявка ещё не подана.' },
    schoolTitle: 'Подключите школу за одну минуту',
    schoolText: 'Учитель создаёт школу и получает две ссылки, для учеников и для коллег. Ученик открывает свою, входит и сам выбирает класс. Списки собирать не нужно.',
    schoolCta: 'Подключить школу',
    schoolCode: 'У меня есть код',
    schoolName: 'Ваша школа',
    schoolNote: 'так выглядит страница школы',
    studentLink: 'Ссылка для учеников',
    copy: 'Скопировать',
    copied: 'Скопировано',
    waiting: 'Учителя ждут подтверждения',
    teachers: [
      { name: 'Учитель математики', role: 'перешёл по ссылке для коллег' },
      { name: 'Учитель физики', role: 'перешёл по ссылке для коллег' },
    ],
    accept: 'Принять',
    accepted: 'Принят',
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
    nearestFor: (g) => (g ? `${g}-сыныпқа ең жақын мерзім` : 'Ең жақын мерзім'),
    allGrades: 'Барлығы',
    days: () => 'күн',
    hours: (n) => `және ${n} сағат`,
    today: 'соңғы күн',
    openFor: (d, t) => `Тіркеудің ${d}-күні, барлығы ${t} күн`,
    until: (date) => kkUntil(date),
    apply: 'Өтінім беру',
    remind: 'Еске салу',
    reminded: 'Еске саламыз',
    emptyTitle: 'Әзірге ашық іс-шаралар жоқ',
    failTitle: 'Афиша жүктелмеді',
    emptyText: 'Модераторлар олимпиадаларды ұйымдастырушылар тіркеуді ашқан сайын қосады. Афишада жоқ іс-шараны білесің бе? Қос.',
    emptyGrade: 'Бұл сыныпқа ашық іс-шаралар жоқ. Басқа сыныпты таңда немесе бүкіл афишаны аш.',
    suggest: 'Іс-шара ұсыну',
    openEvents: 'Афишаны ашу',
    weekTitle: 'Осы аптада тағы жабылады',
    soonTitle: 'Келесі мерзімдер',
    allEvents: 'Бүкіл афиша',
    howTitle: 'Алғашқы өтінімнен өз қалаңа дейін',
    cityCta: 'Қаламды бастау',
    cityAlt: 'Теңіз жағасындағы Бәйтерегі бар оқушының 3D-қаласы',
    steps: [
      { title: 'Сынып пен пәндерді көрсет', text: 'Афиша өзің қатыса алатын іс-шараларды өзі іріктейді.' },
      { title: 'Іс-шараны сақта', text: 'Ол «Менің жолымда» өтінім жабылғанға дейінгі санақпен шығады.' },
      { title: 'Еске салу ал', text: 'Мерзімнен бір апта және бір күн бұрын. Ата-анаға WhatsApp арқылы жіберуге болады.' },
      { title: 'Өз қалаңды тұрғыз', text: 'Модератор нәтижеңді растаса, 3D-қалаңда жаңа ғимарат өседі: физика үшін обсерватория, код үшін мұнаралар.' },
    ],
    example: 'еске салу үлгісі',
    notify: { title: 'AltynJol · ертең жабылады', text: 'Математика олимпиадасы. Өтінім әлі берілмеген.' },
    schoolTitle: 'Мектепті бір минутта қосыңыз',
    schoolText: 'Мұғалім мектеп ашып, екі сілтеме алады: оқушыларға және әріптестерге. Оқушы өз сілтемесін ашып, кіреді де, сыныбын өзі таңдайды. Тізім жинаудың қажеті жоқ.',
    schoolCta: 'Мектепті қосу',
    schoolCode: 'Менде код бар',
    schoolName: 'Сіздің мектебіңіз',
    schoolNote: 'мектеп беті осылай көрінеді',
    studentLink: 'Оқушыларға сілтеме',
    copy: 'Көшіру',
    copied: 'Көшірілді',
    waiting: 'Мұғалімдер растауды күтуде',
    teachers: [
      { name: 'Математика мұғалімі', role: 'әріптестер сілтемесімен кірді' },
      { name: 'Физика мұғалімі', role: 'әріптестер сілтемесімен кірді' },
    ],
    accept: 'Қабылдау',
    accepted: 'Қабылданды',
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
    nearestFor: (g) => (g ? `Nearest deadline for grade ${g}` : 'Nearest deadline'),
    allGrades: 'All',
    days: (n) => (n === 1 ? 'day' : 'days'),
    hours: (n) => `and ${n} ${n === 1 ? 'hour' : 'hours'}`,
    today: 'last day',
    openFor: (d, t) => `Registration open ${d} of ${t} days`,
    until: (date) => `by ${date}`,
    apply: 'Apply',
    remind: 'Remind me',
    reminded: 'Reminder set',
    emptyTitle: 'No open events yet',
    failTitle: 'Events did not load',
    emptyText: 'Moderators add olympiads as organisers open registration. Know an event that is missing? Add it.',
    emptyGrade: 'No open events for this grade. Pick another grade or open the full list.',
    suggest: 'Suggest an event',
    openEvents: 'Open events',
    weekTitle: 'Also closing this week',
    soonTitle: 'Next deadlines',
    allEvents: 'All events',
    howTitle: 'From your first application to a city of your own',
    cityCta: 'Start my city',
    cityAlt: 'A student’s 3D city by the sea with the Baiterek tower',
    steps: [
      { title: 'Pick your grade and subjects', text: 'The list keeps only what you are eligible for.' },
      { title: 'Save the event', text: 'It appears in “My path” with a countdown to the deadline.' },
      { title: 'Get a reminder', text: 'A week and a day before. You can send it to a parent on WhatsApp.' },
      { title: 'Build your city', text: 'Once a moderator confirms your result, a new building rises in your 3D city: an observatory for physics, towers for code.' },
    ],
    example: 'example reminder',
    notify: { title: 'AltynJol · closes tomorrow', text: 'Maths olympiad. You have not applied yet.' },
    schoolTitle: 'Connect your school in a minute',
    schoolText: 'A teacher creates the school and gets two links, one for students and one for colleagues. A student opens theirs, signs in and picks their class. No lists to collect.',
    schoolCta: 'Connect a school',
    schoolCode: 'I have a code',
    schoolName: 'Your school',
    schoolNote: 'this is how the school page looks',
    studentLink: 'Link for students',
    copy: 'Copy',
    copied: 'Copied',
    waiting: 'Teachers awaiting approval',
    teachers: [
      { name: 'Maths teacher', role: 'joined via the colleagues link' },
      { name: 'Physics teacher', role: 'joined via the colleagues link' },
    ],
    accept: 'Accept',
    accepted: 'Accepted',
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

const GRADES = [7, 8, 9, 10, 11] as const;

/** Подходит ли событие классу. Классы не указаны — значит, для всех. */
const fitsGrade = (event: SchoolEvent, grade: number) => event.grades.length === 0 || event.grades.includes(grade as never);

/** Секунды тикают незачем: отсчёт обновляется раз в минуту. До монтирования null, чтобы сервер и браузер отрисовали одно и то же. */
function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);
  return now;
}

/** Полностью построенный город: то, к чему идёт ученик. */
const FULL_CITY = [3, 3, 3, 3, 3, 3, 3, 3];
/** Тот же ракурс, с которого снята картинка hero: 3D проявляется без скачка. */
const HERO_VIEW = { angle: 0.39, incline: 0.6, zoom: 0.95, aim: [-7.2, 2.4, 3] as [number, number, number] };

export default function HomePage() {
  const lang = useLang();
  const t = TEXT[lang];
  const { events, error: eventsFailed, retry } = usePublishedEventsState();
  const { profile } = useSchoolAuth();
  const { ids: savedIds, toggle } = useSavedEvents();
  const signedIn = Boolean(profile);

  // Только то, куда ещё можно успеть, ближайшие сроки первыми.
  const upcoming = useMemo(
    () =>
      (events ?? [])
        .filter((event) => ['open', 'closing-soon'].includes(eventStatus(event)))
        .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline)),
    [events],
  );

  const studentGrade = profile?.role === 'student' && profile.grade && profile.grade >= 7 ? profile.grade : null;
  const [grade, setGrade] = useState<number | null | undefined>(undefined);
  // «Все» — тоже выбор: класс ученика подставляется, только пока он ничего не нажимал.
  const activeGrade = grade === undefined ? studentGrade : grade;
  const nearest = (activeGrade ? upcoming.filter((event) => fitsGrade(event, activeGrade)) : upcoming)[0] ?? null;

  return (
    <div className="overflow-x-clip">
      <div className="t-progress" aria-hidden />

      {/* --- Первый экран: город и море на всю ширину --- */}
      <section className="relative isolate overflow-hidden bg-sea">
        <div aria-hidden className="absolute inset-0 -z-10">
          <CityArt shot="hero" priority className="absolute inset-0 max-md:hidden" imgClassName="object-[70%_50%]" />
          <CityArt shot="hero-m" priority className="absolute inset-0 md:hidden" imgClassName="object-bottom" />
          <LiveCity tiers={FULL_CITY} view={HERO_VIEW} />
          {/* Дымка под текстом: тёмный заголовок читается на дневной воде. */}
          <span className="aj-haze absolute inset-0" />
        </div>
        <div className="mx-auto flex min-h-[800px] max-w-[1360px] flex-col px-4 pt-24 sm:px-6 md:min-h-[max(660px,min(92dvh,860px))] md:justify-center md:pb-40 md:pt-24">
          <Reveal immediate>
            <h1 className="font-display text-[clamp(42px,11.5vw,64px)] font-extrabold leading-[0.96] tracking-[-0.04em] text-ink md:text-[clamp(48px,5.5vw,84px)]">
              {t.title.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </h1>
          </Reveal>
          <Reveal immediate index={1}>
            <p className="mt-4 max-w-[32ch] text-[16px] font-medium leading-relaxed text-ink sm:max-w-[36ch] sm:text-[20px]">{t.lead}</p>
          </Reveal>
          <Reveal immediate index={2} className="mt-6 flex flex-wrap items-center gap-2.5 max-sm:*:grow sm:gap-3">
            <ButtonLink href="/events" size="lg" className="min-h-14 rounded-full px-5 text-[16px] sm:px-7 sm:text-[17px]">
              {t.ctaEvents}
              <Icon name="arrow-right" size={19} />
            </ButtonLink>
            <ButtonLink href="/school" variant="secondary" size="lg" className="min-h-14 rounded-full !bg-surface px-5 text-[16px] sm:px-6 sm:text-[17px] hover:!bg-surface-2">
              {t.ctaTeacher}
            </ButtonLink>
          </Reveal>
        </div>
        <Wave />
      </section>

      {/* --- Ближайший срок: карточка заходит на море --- */}
      <div className="relative z-10 mx-auto -mt-24 max-w-[1360px] px-4 sm:px-6 md:-mt-24">
        <Reveal immediate index={3}>
          <NearestCard
            events={upcoming}
            event={nearest}
            loaded={events !== null}
            failed={eventsFailed}
            onRetry={retry}
            grade={activeGrade}
            onGrade={setGrade}
            saved={signedIn && nearest && savedIds ? savedIds.has(nearest.id) : null}
            onToggle={toggle}
            t={t}
            lang={lang}
          />
        </Reveal>
        <p className="mt-4 text-center text-sm text-ink-3">{t.trust}</p>
      </div>

      <WeekSection
        upcoming={upcoming.filter((event) => event.id !== nearest?.id)}
        loaded={events !== null}
        t={t}
        lang={lang}
        savedIds={signedIn ? savedIds : null}
        onToggle={toggle}
      />

      <JourneySection t={t} cta={signedIn ? (profile?.role === 'student' ? '/city' : null) : '/register'} />

      {/* --- Для школ --- */}
      <section id="schools" className="scroll-mt-20 px-4 sm:px-6">
        <div className="mx-auto grid max-w-[1312px] grid-cols-1 items-center gap-12 rounded-[36px] bg-sage px-5 py-14 sm:px-12 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-20">
          <Reveal>
            <h2 className="font-display text-[clamp(32px,4vw,52px)] font-extrabold leading-[1.05] tracking-[-0.035em] text-ink">{t.schoolTitle}</h2>
            <p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed text-ink-2 sm:text-lg">{t.schoolText}</p>
            <div className="mt-8 flex flex-wrap gap-2.5 max-sm:*:grow sm:gap-3">
              <ButtonLink href="/school" size="lg" className="px-6">
                {t.schoolCta}
                <Icon name="arrow-right" size={18} />
              </ButtonLink>
              <ButtonLink href="/school" variant="secondary" size="lg" className="!bg-surface px-6">
                {t.schoolCode}
              </ButtonLink>
            </div>
          </Reveal>
          <Reveal index={2}>
            <SchoolMock t={t} />
          </Reveal>
        </div>
      </section>

      {/* --- Архив и «предложить» --- */}
      <section className="mx-auto grid max-w-[1360px] grid-cols-1 gap-5 px-4 py-20 sm:px-6 lg:grid-cols-[1.4fr_1fr] lg:py-28">
        <Reveal className="h-full">
          <Link
            href="/archive"
            className="aj-card grid h-full grid-cols-1 gap-7 rounded-[28px] bg-surface p-7 outline-none focus-visible:ring-2 focus-visible:ring-brand sm:p-10 md:grid-cols-2"
          >
            <span className="flex flex-col">
              <span className="font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[34px]">{t.archiveTitle}</span>
              <span className="mt-4 text-base leading-relaxed text-ink-2">{t.archiveText}</span>
              <span className="mt-6 inline-flex items-center gap-2 font-bold text-brand-ink md:mt-auto">
                {t.archiveCta}
                <Icon name="arrow-right" size={18} />
              </span>
            </span>
            <span aria-hidden className="self-center rounded-[22px] bg-brand-soft p-5 text-sm text-ink">
              <span className="block text-[13px] font-semibold text-brand-ink">{t.task}</span>
              <span className="mt-2 block text-[15px] font-semibold leading-relaxed">{t.taskText}</span>
              <span className="mt-4 block rounded-[14px] bg-surface px-3.5 py-3 text-ink-2">{t.hint}</span>
            </span>
          </Link>
        </Reveal>
        <Reveal index={2} className="h-full">
          <Link
            href="/publish"
            className="aj-card relative isolate flex h-full min-h-[380px] flex-col justify-end overflow-hidden rounded-[28px] p-7 text-white outline-none focus-visible:ring-2 focus-visible:ring-brand sm:p-9"
          >
            <CityArt shot="d61" className="absolute inset-0 -z-20" imgClassName="aj-zoom" />
            <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(3_38_52/.05)_15%,rgb(3_38_52/.9)_72%)]" />
            <span className="font-display text-[26px] font-extrabold leading-[1.15] tracking-[-0.03em]">{t.suggestTitle}</span>
            <span className="mt-3 text-[15px] leading-relaxed text-white/85">{t.suggestText}</span>
            <span className="mt-6 inline-flex h-12 items-center gap-2 self-start rounded-[var(--radius-control)] bg-gold px-6 font-bold text-[#3a2500]">{t.suggest}</span>
          </Link>
        </Reveal>
      </section>

      <Footer t={t} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Путь ученика: город растёт вместе с прокруткой                     */
/* ------------------------------------------------------------------ */

const GROW: CityShot[] = ['grow0', 'grow1', 'grow2', 'grow3'];

function JourneySection({ t, cta }: { t: Copy; cta: string | null }) {
  const steps = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);
  // Активен шаг, который дошёл до читаемой части экрана: на телефоне она под картинкой.
  const { scrollYProgress } = useScroll({ target: steps, offset: ['start 0.62', 'end 0.62'] });
  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    setActive(Math.min(GROW.length - 1, Math.max(0, Math.floor(value * GROW.length))));
  });

  return (
    <section className="mx-auto max-w-[1360px] px-4 pb-20 sm:px-6 lg:pb-28">
      <Reveal>
        <h2 className="max-w-[16ch] font-display text-[clamp(32px,4.6vw,60px)] font-extrabold leading-[1.02] tracking-[-0.035em] text-ink">{t.howTitle}</h2>
      </Reveal>
      <div className="mt-6 grid grid-cols-1 lg:mt-0 lg:grid-cols-[1.35fr_1fr] lg:gap-16">
        {/*
          Картинка стоит на месте, а шаги проезжают мимо: город достраивается
          на глазах. На телефоне она прилипает под шапкой, поэтому под ней
          полоса фона, чтобы текст уходил за край, а не поверх.
        */}
        <div className="sticky top-14 z-10 -mx-4 bg-bg px-4 pb-4 pt-3 sm:-mx-6 sm:px-6 lg:static lg:z-auto lg:mx-0 lg:bg-transparent lg:p-0">
          <div className="lg:sticky lg:top-[14vh] lg:mt-12 lg:h-[72vh] lg:max-h-[680px]">
            <div className="relative aspect-[16/10] overflow-hidden rounded-[28px] bg-sea sm:aspect-[2/1] lg:aspect-auto lg:h-full lg:rounded-[36px]" role="img" aria-label={t.cityAlt}>
              {GROW.map((shot, index) => (
                <CityArt
                  key={shot}
                  shot={shot}
                  className={`absolute inset-0 transition-opacity duration-700 ${index <= active ? 'opacity-100' : 'opacity-0'}`}
                  imgClassName="aj-drift"
                />
              ))}
              {/* Сколько шагов пройдено. */}
              <span aria-hidden className="absolute inset-x-4 bottom-4 flex gap-1.5 lg:inset-x-6 lg:bottom-6">
                {GROW.map((shot, index) => (
                  <span key={shot} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/35">
                    <span className={`block h-full origin-left rounded-full bg-white transition-[scale] duration-500 ease-(--ease-out-expo) ${index <= active ? 'scale-x-100' : 'scale-x-0'}`} />
                  </span>
                ))}
              </span>
            </div>
            <AnimatePresence>
              {active === 2 && (
                <motion.div
                  initial={{ opacity: 0, y: 24, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -14 }}
                  transition={SPRING}
                  className="absolute inset-x-7 top-6 lg:inset-x-auto lg:left-6 lg:w-[340px]"
                >
                  <NotifyMock t={t} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <ol ref={steps} className="flex flex-col pt-2 lg:pt-0">
          {t.steps.map((step, index) => (
            <li key={step.title} className="flex min-h-[38svh] flex-col last:min-h-[24svh] lg:min-h-[52vh] lg:justify-center lg:last:min-h-[52vh]">
              <div className={`transition-opacity duration-500 ${index === active ? '' : 'opacity-35'}`}>
                <h3 className="font-display text-[26px] font-extrabold leading-[1.12] tracking-[-0.03em] text-ink sm:text-[34px]">{step.title}</h3>
                <p className="mt-3 max-w-[40ch] text-[17px] leading-relaxed text-ink-2">{step.text}</p>
                {index === t.steps.length - 1 && cta && (
                  <ButtonLink href={cta} size="lg" className="mt-6">
                    {t.cityCta}
                    <Icon name="arrow-right" size={18} />
                  </ButtonLink>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Карточка ближайшего срока                                          */
/* ------------------------------------------------------------------ */

function NearestCard({
  events,
  event,
  loaded,
  failed,
  onRetry,
  grade,
  onGrade,
  saved,
  onToggle,
  t,
  lang,
}: {
  events: SchoolEvent[];
  event: SchoolEvent | null;
  loaded: boolean;
  failed: boolean;
  onRetry: () => void;
  grade: number | null;
  onGrade: (grade: number | null) => void;
  /** null: гость, напоминание поставить некому. */
  saved: boolean | null;
  onToggle: (id: string) => void;
  t: Copy;
  lang: Language;
}) {
  const now = useNow();
  const problem = useLoadFailedText(true);

  return (
    <div className="rounded-[32px] bg-surface p-3 shadow-[var(--shadow-2)] sm:p-4">
      <div className="flex flex-col gap-3 px-1 pt-1 sm:flex-row sm:items-center sm:justify-between sm:px-3">
        <h2 className="flex items-center gap-2.5 px-1 text-[17px] font-bold text-ink sm:px-0">
          <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${event ? 't-live-dot bg-hot' : 'bg-ink-3'}`} />
          {t.nearestFor(grade)}
        </h2>
        <Segmented
          fill
          label={t.nearestFor(null)}
          value={String(grade ?? 'all')}
          onChange={(value) => onGrade(value === 'all' ? null : Number(value))}
          options={[{ value: 'all', label: t.allGrades }, ...GRADES.map((g) => ({ value: String(g), label: g }))]}
          className="sm:!w-[400px]"
        />
      </div>

      <div className="mt-3 sm:mt-4">
        {!loaded ? (
          <div className="grid gap-5 md:grid-cols-[300px_1fr]" aria-hidden>
            <Skeleton className="h-48 !rounded-[24px]" />
            <div className="space-y-3 px-2 py-4 md:px-0">
              <Skeleton className="h-14 w-40" />
              <Skeleton className="h-5 w-4/5 !rounded-full" />
              <Skeleton className="h-4 w-3/5 !rounded-full" />
            </div>
          </div>
        ) : event ? (
          <div key={event.id} className="aj-rise">
            <EventCountdown event={event} now={now} saved={saved} onToggle={onToggle} t={t} lang={lang} />
          </div>
        ) : failed ? (
          <div role="alert" className="grid items-center gap-5 md:grid-cols-[300px_1fr]">
            <CityArt shot="grow0" className="aspect-[3/2] rounded-[24px]" />
            <div className="px-2 pb-3 sm:px-3">
              <p className="font-display text-[26px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink">{t.failTitle}</p>
              <p className="mt-3 max-w-[60ch] text-[15px] leading-relaxed text-ink-2">{problem.text}</p>
              <Button className="mt-5" onClick={onRetry}>
                {problem.retry}
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid items-center gap-5 md:grid-cols-[300px_1fr]">
            <CityArt shot="grow0" className="aspect-[3/2] rounded-[24px]" />
            <div className="px-2 pb-3 sm:px-3">
              <p className="font-display text-[26px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink">{t.emptyTitle}</p>
              <p className="mt-3 max-w-[60ch] text-[15px] leading-relaxed text-ink-2">{events.length ? t.emptyGrade : t.emptyText}</p>
              <div className="mt-5 flex flex-wrap gap-2.5 max-sm:*:grow">
                <ButtonLink href="/publish">{t.suggest}</ButtonLink>
                <ButtonLink href="/events" variant="secondary">
                  {t.openEvents}
                </ButtonLink>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function EventCountdown({
  event,
  now,
  saved,
  onToggle,
  t,
  lang,
}: {
  event: SchoolEvent;
  now: number | null;
  saved: boolean | null;
  onToggle: (id: string) => void;
  t: Copy;
  lang: Language;
}) {
  const today = almatyDateIso();
  // Конец последнего дня регистрации по Астане (UTC+5).
  const end = Date.parse(`${event.registrationDeadline.slice(0, 10)}T23:59:59+05:00`);
  const left = now === null ? null : Math.max(0, end - now);
  const days = left === null ? daysBetween(today, event.registrationDeadline.slice(0, 10)) : Math.floor(left / 86_400_000);
  const hours = left === null ? null : Math.floor((left % 86_400_000) / 3_600_000);

  const opened = event.createdAt ? event.createdAt.slice(0, 10) : null;
  const total = opened ? daysBetween(opened, event.registrationDeadline.slice(0, 10)) : 0;
  const done = opened ? Math.min(total, Math.max(0, daysBetween(opened, today))) : 0;
  const grades = gradesLabel(event.grades, lang === 'en' ? 'gr.' : lang === 'kk' ? 'сын' : 'класс');
  const meta = [event.organizer, event.free ? (lang === 'en' ? 'free' : lang === 'kk' ? 'тегін' : 'бесплатно') : null, grades]
    .filter(Boolean)
    .join(' · ');
  const applyHref = safeExternalUrl(event.registrationUrl);

  return (
    <div className="grid items-center gap-4 md:grid-cols-[300px_auto_1fr] md:gap-8">
      <Link href={`/events/${event.id}`} tabIndex={-1} aria-hidden className="aj-card block rounded-[24px]">
        <EventCover event={event} className="aspect-[2/1] rounded-[24px] md:aspect-[3/2]" />
      </Link>
      <div className="flex items-end gap-3 px-2 md:block md:px-0">
        <span className="block font-display text-[76px] font-extrabold leading-[0.85] tracking-[-0.05em] text-ink md:text-[104px]">{days}</span>
        <span className="block pb-1 text-lg font-bold leading-tight text-ink md:mt-3 md:pb-0">
          {days === 0 ? t.today : t.days(days)}
          {hours !== null && days > 0 && <span className="block text-[15px] font-semibold text-ink-3">{t.hours(hours)}</span>}
        </span>
      </div>
      <div className="min-w-0 px-2 pb-2 md:pr-4">
        <Link href={`/events/${event.id}`} className="line-clamp-3 text-[20px] font-extrabold leading-[1.22] tracking-[-0.02em] text-ink hover:text-brand-ink sm:text-[24px]">
          {glue(event.title)}
        </Link>
        {meta && <p className="mt-2 text-[15px] text-ink-2">{meta}</p>}
        {total > 0 && (
          <div className="mt-4 max-w-[520px]">
            <div className="h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="t-grow h-full rounded-full bg-gold" style={{ width: `${Math.max(6, Math.round((done / total) * 100))}%` }} />
            </div>
            <div className="mt-2 flex justify-between gap-3 text-[13px] text-ink-3">
              <span>{t.openFor(done, total)}</span>
              <span className="shrink-0">{t.until(formatEventDate(event.registrationDeadline, lang))}</span>
            </div>
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-2.5 max-sm:*:grow">
          <ButtonLink href={applyHref ?? `/events/${event.id}`} external={Boolean(applyHref)} size="lg">
            {t.apply}
            <Icon name="arrow-right" size={18} />
          </ButtonLink>
          {/* Напоминание — это сохранённое событие. Гостю сначала нужен вход. */}
          {saved === null ? (
            <ButtonLink href={`/login?next=${encodeURIComponent(`/events/${event.id}`)}`} variant="secondary" size="lg" className="px-5">
              <Icon name="bell" size={18} />
              {t.remind}
            </ButtonLink>
          ) : (
            <Button variant="secondary" size="lg" aria-pressed={saved} onClick={() => onToggle(event.id)} className="px-5">
              <Icon key={saved ? 'on' : 'off'} name={saved ? 'check' : 'bell'} size={18} className={saved ? 'aj-draw text-ok' : ''} />
              {saved ? t.reminded : t.remind}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Закрываются скоро                                                  */
/* ------------------------------------------------------------------ */

function WeekSection({
  upcoming,
  loaded,
  t,
  lang,
  savedIds,
  onToggle,
}: {
  /** Без события, которое уже показано крупно в карточке выше. */
  upcoming: SchoolEvent[];
  loaded: boolean;
  t: Copy;
  lang: Language;
  savedIds: Set<string> | null;
  onToggle: (id: string) => void;
}) {
  const today = almatyDateIso();
  const thisWeek = upcoming.filter((event) => daysBetween(today, event.registrationDeadline.slice(0, 10)) <= 7);
  const list = (thisWeek.length ? thisWeek : upcoming).slice(0, 6);
  // Показывать нечего: раздел с одним заголовком только растягивал бы страницу.
  if (loaded && !list.length) return <div className="h-20 lg:h-28" />;

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-20 sm:px-6 lg:py-28">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 className="max-w-[18ch] font-display text-[clamp(32px,4.6vw,60px)] font-extrabold leading-[1.02] tracking-[-0.035em] text-ink">
          {thisWeek.length ? t.weekTitle : t.soonTitle}
        </h2>
        <MoreLink href="/events">{t.allEvents}</MoreLink>
      </div>

      <div className="aj-rail -mx-4 mt-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {EVENT_SUBJECTS.slice(0, 8).map((subject) => (
          <Link
            key={subject.id}
            href={`/events?subject=${subject.id}`}
            data-press
            className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full bg-surface px-4 text-[15px] font-semibold text-ink-2 outline-none hover:bg-brand-soft hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
          >
            {subject.title[lang]}
          </Link>
        ))}
      </div>

      {!loaded ? (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-80 !rounded-[var(--radius-card)]" />
          ))}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {list.map((event, index) => (
            <Reveal key={event.id} index={index % 3} className="h-full">
              <EventCard
                event={event}
                lang={lang}
                variant={list.length > 1 ? 'auto' : 'card'}
                morph
                saved={savedIds ? savedIds.has(event.id) : null}
                onToggleSave={() => onToggle(event.id)}
              />
            </Reveal>
          ))}
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Макеты: уведомления и страница школы                               */
/* ------------------------------------------------------------------ */

function NotifyMock({ t }: { t: Copy }) {
  return (
    <div className="rounded-[22px] bg-raised p-4 shadow-[var(--shadow-2)]">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gold text-[#3a2500]">
          <Icon name="bell" size={20} />
        </span>
        <span className="min-w-0">
          <b className="block text-[15px] text-ink">{t.notify.title}</b>
          <span className="block text-sm text-ink-2">{t.notify.text}</span>
        </span>
      </div>
      <p className="mt-2.5 text-xs text-ink-3">{t.example}</p>
    </div>
  );
}

/**
 * Как выглядит страница школы. Это картинка, а не форма: программа чтения
 * видит одну подпись, а «нажатия» сменяются сами, пока блок на экране.
 */
function SchoolMock({ t }: { t: Copy }) {
  const box = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const node = box.current;
    if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer = 0;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        window.clearInterval(timer);
        if (entry?.isIntersecting) timer = window.setInterval(() => setStage((current) => (current + 1) % 5), 1500);
      },
      { threshold: 0.4 },
    );
    watcher.observe(node);
    return () => {
      watcher.disconnect();
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div ref={box} role="img" aria-label={t.schoolNote} className="select-none rounded-[28px] bg-surface p-5 sm:p-7">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-brand text-on-brand">
          <Icon name="school" size={24} />
        </span>
        <span>
          <b className="block text-lg text-ink">{t.schoolName}</b>
          <span className="text-sm text-ink-3">{t.schoolNote}</span>
        </span>
      </div>
      <p className="mt-5 text-[13px] font-semibold text-ink-3">{t.studentLink}</p>
      <div className="mt-2 flex items-center gap-2.5 rounded-[18px] bg-surface-2 py-2 pl-4 pr-2 font-bold text-ink">
        <Icon name="link" size={18} className="shrink-0 text-ink-3" />
        <span className="min-w-0 flex-1 truncate">altynjol.kz/s/••••</span>
        <MockButton done={stage >= 1} idle={t.copy} ready={t.copied} strong />
      </div>
      <p className="mt-5 text-[13px] font-semibold text-ink-3">{t.waiting}</p>
      <ul className="mt-2 space-y-2">
        {t.teachers.map((teacher, index) => (
          <li key={teacher.name} className="flex items-center gap-3 rounded-2xl bg-bg px-3.5 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-ink">
              <Icon name="user" size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-ink">{teacher.name}</b>
              <span className="block truncate text-[13px] text-ink-3">{teacher.role}</span>
            </span>
            <MockButton done={stage >= index + 2} idle={t.accept} ready={t.accepted} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function MockButton({ done, idle, ready, strong = false }: { done: boolean; idle: string; ready: string; strong?: boolean }) {
  const look = done ? 'bg-ok-soft text-ok' : strong ? 'bg-marker text-on-marker' : 'bg-brand-soft text-brand-ink';
  return (
    <span className={`grid shrink-0 rounded-[12px] px-3.5 py-2 text-center text-sm font-bold transition-colors duration-300 ${look}`}>
      <span className={`col-start-1 row-start-1 transition-opacity duration-200 ${done ? 'opacity-0' : ''}`}>{idle}</span>
      <span className={`col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5 transition-opacity duration-200 ${done ? '' : 'opacity-0'}`}>
        {done && <Icon name="check" size={15} strokeWidth={2.8} className="aj-draw" />}
        {ready}
      </span>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Подвал                                                             */
/* ------------------------------------------------------------------ */

function Footer({ t }: { t: Copy }) {
  return (
    <footer className="relative isolate overflow-hidden text-white" style={{ ['--ink' as string]: '#ffffff' }}>
      <CityArt shot="wide" sizes="200vw" className="absolute inset-0 -z-20" imgClassName="object-bottom" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(3_38_52/.55),rgb(3_38_52/.93)_45%)]" />
      <div className="mx-auto max-w-[1360px] px-4 pb-10 pt-44 sm:px-6">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <Logo size={28} className="text-white" />
            <p className="mt-4 max-w-[32ch] leading-relaxed text-white/75">{t.footAbout}</p>
          </div>
          {t.footCols.map((col) => (
            <div key={col.title} className="flex flex-col">
              <b className="mb-1.5 text-white">{col.title}</b>
              {col.links.map((link) => (
                <Link key={link.href} href={link.href} className="group inline-flex min-h-10 items-center self-start text-white/85 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white pointer-coarse:min-h-11">
                  <span className="t-ul">{link.label}</span>
                </Link>
              ))}
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap justify-between gap-3 border-t border-white/20 pt-5 text-sm text-white/75">
          <span>
            © {new Date().getFullYear()} {SITE_NAME}
          </span>
          <span>{t.langs}</span>
        </div>
      </div>
    </footer>
  );
}

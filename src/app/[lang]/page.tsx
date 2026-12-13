'use client';

/**
 * Лендинг AltynJol, направление «Сочный».
 *
 * Пилот собран вокруг одной проблемы: ученик узнаёт об олимпиаде, когда
 * регистрация уже закрылась. Поэтому первый экран показывает сам продукт:
 * ближайший срок из живой афиши с отсчётом и выбором класса. Дальше идут
 * билеты событий, которые закрываются скоро, как работают напоминания,
 * подключение школы, архив заданий и «предложить событие».
 *
 * Данные только настоящие. Если в афише нет открытых событий, экран честно
 * говорит об этом и предлагает добавить событие, а не рисует пример.
 * Макеты уведомлений и страницы школы подписаны как пример интерфейса.
 */

import { useEffect, useMemo, useState } from 'react';
import Link from '@/lib/navigation';
import { motion } from 'framer-motion';
import { Icon, type IconName } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { EventCard } from '@/components/EventCard';
import { Spotlight, StaggerGroup, StaggerItem } from '@/components/motion';
import { ButtonLink } from '@/components/ui';
import { useLang, type Dict, type Language } from '@/lib/i18n';
import { usePublishedEvents } from '@/lib/supabase/events';
import { useSavedEvents } from '@/lib/supabase/events';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { EVENT_SUBJECTS, eventStatus, formatEventDate, gradesLabel, type SchoolEvent } from '@/lib/events';
import { almatyDateIso, daysBetween } from '@/lib/date';
import { pluralRu } from '@/lib/plural';
import { HERO, RISE, SPRING, STAGGER } from '@/lib/motion-config';
import { SITE_NAME } from '@/lib/site';

type Copy = {
  eyebrow: string;
  title: string[];
  lead: string;
  ctaEvents: string;
  ctaTeacher: string;
  trust: string;
  nearestFor: (grade: number | null) => string;
  allGrades: string;
  live: string;
  days: (n: number) => string;
  hours: (n: number) => string;
  today: string;
  openFor: (done: number, total: number) => string;
  until: (date: string) => string;
  apply: string;
  remind: string;
  emptyTitle: string;
  emptyText: string;
  emptyGrade: string;
  suggest: string;
  openEvents: string;
  weekEyebrow: string;
  weekTitle: string;
  soonTitle: string;
  weekEmpty: string;
  allEvents: string;
  allSubjects: string;
  howTitle: string;
  steps: { title: string; text: string }[];
  example: string;
  notify: { title: string; text: string }[];
  done: string;
  schoolEyebrow: string;
  schoolTitle: string;
  schoolText: string;
  schoolCta: string;
  schoolCode: string;
  schoolName: string;
  schoolNote: string;
  studentLink: string;
  copy: string;
  waiting: string;
  teachers: { name: string; role: string }[];
  accept: string;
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
    eyebrow: 'Олимпиады, конкурсы и курсы для 7–11 классов Казахстана',
    title: ['Не пропусти', 'ни одного', 'срока заявки'],
    lead: 'У каждого события в афише есть дата, до которой нужно подать заявку. Сохрани его, и мы напомним за неделю и за день.',
    ctaEvents: 'Открыть афишу',
    ctaTeacher: 'Я учитель',
    trust: 'Бесплатно. Русский, қазақша и English. Сроки проверяет модератор.',
    nearestFor: (g) => (g ? `Ближайший срок для ${g} класса` : 'Ближайший срок'),
    allGrades: 'Все',
    live: 'из афиши',
    days: (n) => pluralRu(n, 'день', 'дня', 'дней'),
    hours: (n) => `и ${n} ${pluralRu(n, 'час', 'часа', 'часов')}`,
    today: 'последний день',
    openFor: (d, t) => `Регистрация открыта ${d} из ${t} ${pluralRu(t, 'дня', 'дней', 'дней')}`,
    until: (date) => `до ${date}`,
    apply: 'Подать заявку',
    remind: 'Напомнить',
    emptyTitle: 'Открытых событий пока нет',
    emptyText: 'Модераторы добавляют олимпиады по мере того, как организаторы открывают регистрацию. Знаешь событие, которого нет? Добавь его.',
    emptyGrade: 'Для этого класса открытых событий нет. Выбери другой класс или открой всю афишу.',
    suggest: 'Предложить событие',
    openEvents: 'Открыть афишу',
    weekEyebrow: 'Афиша',
    weekTitle: 'Закрываются на этой неделе',
    soonTitle: 'Ближайшие сроки',
    weekEmpty: 'Сейчас в афише нет событий с открытой регистрацией. Как только организаторы её откроют, они появятся здесь.',
    allEvents: 'Вся афиша',
    allSubjects: 'Все предметы',
    howTitle: 'Узнаёшь об олимпиаде до того, как закрылась регистрация',
    steps: [
      { title: 'Укажи класс и предметы', text: 'Афиша сама отберёт то, куда тебя допустят.' },
      { title: 'Сохрани событие', text: 'Оно появится в «Моём пути» с отсчётом до закрытия заявок.' },
      { title: 'Получи напоминание', text: 'За неделю и за день до срока. Родителю можно отправить в WhatsApp.' },
    ],
    example: 'так выглядят напоминания',
    notify: [
      { title: 'AltynJol · завтра закрывается', text: 'Олимпиада по математике. Заявка ещё не подана.' },
      { title: 'Мама получила ссылку', text: '«Собираюсь на областной этап, заявка до пятницы»' },
    ],
    done: 'Заявка подана. Удачи на этапе',
    schoolEyebrow: 'Для школ',
    schoolTitle: 'Подключите школу за одну минуту',
    schoolText: 'Учитель создаёт школу и получает две ссылки, для учеников и для коллег. Ученик открывает свою, входит и сам выбирает класс. Списки собирать не нужно.',
    schoolCta: 'Подключить школу',
    schoolCode: 'У меня есть код',
    schoolName: 'Ваша школа',
    schoolNote: 'так выглядит страница школы',
    studentLink: 'Ссылка для учеников',
    copy: 'Скопировать',
    waiting: 'Учителя ждут подтверждения',
    teachers: [
      { name: 'Учитель математики', role: 'перешёл по ссылке для коллег' },
      { name: 'Учитель физики', role: 'перешёл по ссылке для коллег' },
    ],
    accept: 'Принять',
    archiveTitle: 'Задания прошлых лет с разбором',
    archiveText: 'ЕНТ, олимпиады, SAT, IELTS и СОР/СОЧ. Наставник не выдаёт ответ, а задаёт наводящие вопросы.',
    archiveCta: 'Открыть архив',
    task: 'Задача · математика 9 кл',
    taskText: 'Сумма трёх последовательных чётных чисел равна 78. Найди наибольшее.',
    hint: 'Подсказка: обозначь среднее число как x. Чему тогда равны соседние?',
    suggestTitle: 'Знаешь олимпиаду, которой нет в афише?',
    suggestText: 'Предложи её. Модератор сверит срок, и событие увидят все, кто иначе узнал бы о нём слишком поздно.',
    footAbout: 'Афиша олимпиад и конкурсов для школьников Казахстана с датой закрытия заявок.',
    footCols: [
      { title: 'Ученикам', links: [{ label: 'Афиша', href: '/events' }, { label: 'Архив заданий', href: '/archive' }, { label: 'Мой путь', href: '/dashboard' }] },
      { title: 'Школам', links: [{ label: 'Подключить школу', href: '/settings/school' }, { label: 'Предложить событие', href: '/publish' }, { label: 'Родителям', href: '/register?role=parent' }] },
      { title: 'Проект', links: [{ label: 'Конфиденциальность', href: '/privacy' }, { label: 'Войти', href: '/login' }] },
    ],
    langs: 'Русский · Қазақша · English',
  },
  kk: {
    eyebrow: 'Қазақстанның 7–11 сынып оқушыларына олимпиадалар, байқаулар және курстар',
    title: ['Өтінім', 'мерзімін', 'өткізіп алма'],
    lead: 'Афишадағы әр іс-шараның өтінім беру мерзімі бар. Оны сақта, біз бір апта және бір күн бұрын еске саламыз.',
    ctaEvents: 'Афишаны ашу',
    ctaTeacher: 'Мен мұғаліммін',
    trust: 'Тегін. Русский, қазақша және English. Мерзімдерді модератор тексереді.',
    nearestFor: (g) => (g ? `${g} сыныпқа ең жақын мерзім` : 'Ең жақын мерзім'),
    allGrades: 'Барлығы',
    live: 'афишадан',
    days: () => 'күн',
    hours: (n) => `және ${n} сағат`,
    today: 'соңғы күн',
    openFor: (d, t) => `Тіркеу ${t} күннің ${d}-і ашық`,
    until: (date) => `${date} дейін`,
    apply: 'Өтінім беру',
    remind: 'Еске салу',
    emptyTitle: 'Әзірге ашық іс-шаралар жоқ',
    emptyText: 'Модераторлар олимпиадаларды ұйымдастырушылар тіркеуді ашқан сайын қосады. Афишада жоқ іс-шараны білесің бе? Қос.',
    emptyGrade: 'Бұл сыныпқа ашық іс-шаралар жоқ. Басқа сыныпты таңда немесе бүкіл афишаны аш.',
    suggest: 'Іс-шара ұсыну',
    openEvents: 'Афишаны ашу',
    weekEyebrow: 'Афиша',
    weekTitle: 'Осы аптада жабылады',
    soonTitle: 'Ең жақын мерзімдер',
    weekEmpty: 'Қазір афишада тіркеуі ашық іс-шаралар жоқ. Ұйымдастырушылар ашқанда, олар осында шығады.',
    allEvents: 'Бүкіл афиша',
    allSubjects: 'Барлық пәндер',
    howTitle: 'Олимпиада туралы тіркеу жабылмай тұрып білесің',
    steps: [
      { title: 'Сынып пен пәндерді көрсет', text: 'Афиша саған рұқсат етілгенін өзі іріктейді.' },
      { title: 'Іс-шараны сақта', text: 'Ол «Менің жолымда» өтінім жабылғанға дейінгі санақпен шығады.' },
      { title: 'Еске салу ал', text: 'Мерзімнен бір апта және бір күн бұрын. Ата-анаға WhatsApp арқылы жіберуге болады.' },
    ],
    example: 'еске салулар осылай көрінеді',
    notify: [
      { title: 'AltynJol · ертең жабылады', text: 'Математика олимпиадасы. Өтінім әлі берілмеген.' },
      { title: 'Анам сілтеме алды', text: '«Облыстық кезеңге барамын, өтінім жұмаға дейін»' },
    ],
    done: 'Өтінім берілді. Кезеңде сәттілік',
    schoolEyebrow: 'Мектептерге',
    schoolTitle: 'Мектепті бір минутта қосыңыз',
    schoolText: 'Мұғалім мектеп ашып, екі сілтеме алады: оқушыларға және әріптестерге. Оқушы өз сілтемесін ашып, кіреді де, сыныбын өзі таңдайды. Тізім жинаудың қажеті жоқ.',
    schoolCta: 'Мектепті қосу',
    schoolCode: 'Менде код бар',
    schoolName: 'Сіздің мектебіңіз',
    schoolNote: 'мектеп беті осылай көрінеді',
    studentLink: 'Оқушыларға сілтеме',
    copy: 'Көшіру',
    waiting: 'Мұғалімдер растауды күтуде',
    teachers: [
      { name: 'Математика мұғалімі', role: 'әріптестер сілтемесімен кірді' },
      { name: 'Физика мұғалімі', role: 'әріптестер сілтемесімен кірді' },
    ],
    accept: 'Қабылдау',
    archiveTitle: 'Өткен жылдардың тапсырмалары талдауымен',
    archiveText: 'ҰБТ, олимпиадалар, SAT, IELTS және БЖБ/ТЖБ. Тәлімгер жауапты бермейді, жетелейтін сұрақтар қояды.',
    archiveCta: 'Мұрағатты ашу',
    task: 'Есеп · математика 9 сын',
    taskText: 'Қатарынан келген үш жұп санның қосындысы 78. Ең үлкенін тап.',
    hint: 'Кеңес: ортаңғы санды x деп белгіле. Сонда көршілері неге тең?',
    suggestTitle: 'Афишада жоқ олимпиаданы білесің бе?',
    suggestText: 'Ұсын. Модератор мерзімді тексереді, және іс-шараны кеш білетін еді деген бәрі көреді.',
    footAbout: 'Қазақстан оқушыларына арналған олимпиадалар мен байқаулар афишасы, өтінім мерзімімен.',
    footCols: [
      { title: 'Оқушыларға', links: [{ label: 'Афиша', href: '/events' }, { label: 'Тапсырмалар мұрағаты', href: '/archive' }, { label: 'Менің жолым', href: '/dashboard' }] },
      { title: 'Мектептерге', links: [{ label: 'Мектепті қосу', href: '/settings/school' }, { label: 'Іс-шара ұсыну', href: '/publish' }, { label: 'Ата-аналарға', href: '/register?role=parent' }] },
      { title: 'Жоба', links: [{ label: 'Құпиялылық', href: '/privacy' }, { label: 'Кіру', href: '/login' }] },
    ],
    langs: 'Русский · Қазақша · English',
  },
  en: {
    eyebrow: 'Olympiads, contests and courses for grades 7–11 in Kazakhstan',
    title: ['Never miss', 'a single', 'deadline'],
    lead: 'Every event in the list shows the date you must apply by. Save it and we will remind you a week and a day before.',
    ctaEvents: 'Open events',
    ctaTeacher: 'I am a teacher',
    trust: 'Free. Русский, қазақша and English. Deadlines are checked by a moderator.',
    nearestFor: (g) => (g ? `Nearest deadline for grade ${g}` : 'Nearest deadline'),
    allGrades: 'All',
    live: 'from the list',
    days: (n) => (n === 1 ? 'day' : 'days'),
    hours: (n) => `and ${n} ${n === 1 ? 'hour' : 'hours'}`,
    today: 'last day',
    openFor: (d, t) => `Registration open ${d} of ${t} days`,
    until: (date) => `by ${date}`,
    apply: 'Apply',
    remind: 'Remind me',
    emptyTitle: 'No open events yet',
    emptyText: 'Moderators add olympiads as organisers open registration. Know an event that is missing? Add it.',
    emptyGrade: 'No open events for this grade. Pick another grade or open the full list.',
    suggest: 'Suggest an event',
    openEvents: 'Open events',
    weekEyebrow: 'Events',
    weekTitle: 'Closing this week',
    soonTitle: 'Nearest deadlines',
    weekEmpty: 'No events with open registration right now. They will show up here as soon as organisers open them.',
    allEvents: 'All events',
    allSubjects: 'All subjects',
    howTitle: 'Hear about an olympiad before registration closes',
    steps: [
      { title: 'Pick your grade and subjects', text: 'The list keeps only what you are eligible for.' },
      { title: 'Save the event', text: 'It appears in “My path” with a countdown to the deadline.' },
      { title: 'Get a reminder', text: 'A week and a day before. You can send it to a parent on WhatsApp.' },
    ],
    example: 'this is how reminders look',
    notify: [
      { title: 'AltynJol · closes tomorrow', text: 'Maths olympiad. You have not applied yet.' },
      { title: 'Mum got the link', text: '“Going to the regional round, applications close Friday”' },
    ],
    done: 'Applied. Good luck in the round',
    schoolEyebrow: 'For schools',
    schoolTitle: 'Connect your school in a minute',
    schoolText: 'A teacher creates the school and gets two links, one for students and one for colleagues. A student opens theirs, signs in and picks their class. No lists to collect.',
    schoolCta: 'Connect a school',
    schoolCode: 'I have a code',
    schoolName: 'Your school',
    schoolNote: 'this is how the school page looks',
    studentLink: 'Link for students',
    copy: 'Copy',
    waiting: 'Teachers awaiting approval',
    teachers: [
      { name: 'Maths teacher', role: 'joined via the colleagues link' },
      { name: 'Physics teacher', role: 'joined via the colleagues link' },
    ],
    accept: 'Accept',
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
      { title: 'Schools', links: [{ label: 'Connect a school', href: '/settings/school' }, { label: 'Suggest an event', href: '/publish' }, { label: 'Parents', href: '/register?role=parent' }] },
      { title: 'Project', links: [{ label: 'Privacy', href: '/privacy' }, { label: 'Log in', href: '/login' }] },
    ],
    langs: 'Русский · Қазақша · English',
  },
};

const GRADES = [7, 8, 9, 10, 11] as const;

/** Появление снизу с шагом по индексу: для первого экрана, сразу при загрузке. */
function Rise({ i = 0, className = '', children }: { i?: number; className?: string; children: React.ReactNode }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: RISE }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...HERO, delay: i * STAGGER }}
    >
      {children}
    </motion.div>
  );
}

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

export default function HomePage() {
  const lang = useLang();
  const t = TEXT[lang];
  const events = usePublishedEvents();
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
  const [grade, setGrade] = useState<number | null>(null);
  const activeGrade = grade ?? studentGrade;

  return (
    <div className="overflow-x-clip">
      <div className="t-progress" aria-hidden />

      {/* --- Первый экран --- */}
      <section className="relative overflow-hidden bg-sage">
        <div className="t-noise" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 pb-20 pt-8 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:pb-24 lg:pt-12">
          <div className="relative z-10 min-w-0">
            <Rise>
              <p className="text-[15px] font-bold text-ink-2 sm:text-base">{t.eyebrow}</p>
            </Rise>
            <Rise i={1}>
              <h1 className="mt-4 font-display text-[clamp(40px,10.5vw,64px)] lg:text-[clamp(52px,4.9vw,70px)] font-extrabold leading-[0.98] tracking-[-0.035em] text-ink-900">
                {t.title.map((line) => (
                  <span key={line} className="block lg:whitespace-nowrap">
                    {line}
                  </span>
                ))}
              </h1>
            </Rise>
            <Rise i={2}>
              <p className="mt-6 max-w-[34ch] text-[18px] leading-relaxed text-ink-2 sm:text-[20px]">{t.lead}</p>
            </Rise>
            <Rise i={3} className="mt-8 flex flex-wrap items-center gap-3">
              <ButtonLink href="/events" size="lg" className="px-7">
                {t.ctaEvents}
                <Icon name="arrow-right" size={18} />
              </ButtonLink>
              <ButtonLink href="/settings/school" variant="secondary" size="lg" className="px-6">
                {t.ctaTeacher}
              </ButtonLink>
            </Rise>
            <Rise i={4}>
              <p className="mt-6 text-sm text-ink-3">{t.trust}</p>
            </Rise>
          </div>

          <div className="relative min-w-0">
            <div
              aria-hidden
              className="t-parallax pointer-events-none absolute -right-28 -top-20 h-[300px] w-[300px] rounded-full bg-marker sm:h-[440px] sm:w-[440px]"
              style={{ ['--parallax' as string]: '70px' }}
            />
            <div
              aria-hidden
              className="t-parallax pointer-events-none absolute -bottom-10 -left-10 hidden h-[170px] w-[170px] rounded-full border-2 border-ink sm:block"
              style={{ ['--parallax' as string]: '-40px' }}
            />
            <Rise i={2} className="relative">
              <NearestCard
                events={upcoming}
                loaded={events !== null}
                grade={activeGrade}
                onGrade={(g) => setGrade(g)}
                t={t}
                lang={lang}
              />
            </Rise>
          </div>
        </div>
      </section>

      {/* --- Билеты: что закрывается скоро --- */}
      <WeekSection upcoming={upcoming} loaded={events !== null} t={t} lang={lang} savedIds={signedIn ? savedIds : null} onToggle={toggle} />

      {/* --- Как это работает --- */}
      <section className="bg-hero text-hero-ink">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-14 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-24">
          <div>
            <h2 className="font-display text-[clamp(30px,3.4vw,44px)] font-extrabold leading-[1.08] tracking-[-0.035em]">{t.howTitle}</h2>
            <StaggerGroup className="mt-8">
              <ol>
                {t.steps.map((step, index) => (
                  <StaggerItem key={step.title}>
                    <li className="grid grid-cols-[56px_1fr] gap-4 border-t border-white/10 py-5 sm:grid-cols-[72px_1fr]">
                      <span className="font-display text-[26px] font-extrabold text-[#9fe870] sm:text-[30px]">{String(index + 1).padStart(2, '0')}</span>
                      <span>
                        <b className="block text-[18px] sm:text-[20px]">{step.title}</b>
                        <span className="mt-1 block text-[15px] text-hero-ink-2 sm:text-base">{step.text}</span>
                      </span>
                    </li>
                  </StaggerItem>
                ))}
              </ol>
            </StaggerGroup>
          </div>
          <NotifyMock t={t} />
        </div>
      </section>

      {/* --- Для школ (PR «пилот»: страница /settings/school) --- */}
      <section id="schools" className="relative scroll-mt-20 overflow-hidden bg-sage">
        <div className="t-noise" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-24">
          <div>
            <p className="font-bold text-ink-2">{t.schoolEyebrow}</p>
            <h2 className="mt-2 font-display text-[clamp(32px,4vw,52px)] font-extrabold leading-[1.05] tracking-[-0.035em] text-ink-900">{t.schoolTitle}</h2>
            <p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed text-ink-2 sm:text-lg">{t.schoolText}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/settings/school" size="lg" className="px-6">
                {t.schoolCta}
                <Icon name="arrow-right" size={18} />
              </ButtonLink>
              <ButtonLink href="/settings/school" variant="secondary" size="lg" className="px-6">
                {t.schoolCode}
              </ButtonLink>
            </div>
          </div>
          <SchoolMock t={t} />
        </div>
      </section>

      {/* --- Архив и «предложить» --- */}
      <section className="bg-surface">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-5 px-4 py-20 sm:px-6 lg:grid-cols-[1.4fr_1fr] lg:py-24">
          <Spotlight className="rounded-[28px] bg-brand-soft">
            <Link href="/archive" className="t-ticket grid h-full grid-cols-1 gap-7 rounded-[28px] p-7 outline-none focus-visible:ring-2 focus-visible:ring-ink sm:p-9 md:grid-cols-2">
              <span className="flex flex-col">
                <span className="font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em] text-brand-ink sm:text-[32px]">{t.archiveTitle}</span>
                <span className="mt-4 text-base leading-relaxed text-brand-ink">{t.archiveText}</span>
                <span className="t-lift mt-6 inline-flex h-12 items-center gap-2 self-start rounded-full bg-brand-ink px-6 font-bold text-on-brand">
                  {t.archiveCta}
                  <Icon name="arrow-right" size={18} />
                </span>
              </span>
              <span aria-hidden className="self-start rounded-[20px] bg-surface p-5 text-sm text-ink-900">
                <span className="block text-xs font-bold uppercase tracking-[0.06em] text-ink-3">{t.task}</span>
                <span className="mt-2 block font-semibold leading-relaxed">{t.taskText}</span>
                <span className="mt-3 block rounded-[14px] bg-bg px-3 py-2.5 text-ink-2">{t.hint}</span>
              </span>
            </Link>
          </Spotlight>
          <Link
            href="/publish"
            className="t-ticket flex flex-col rounded-[28px] bg-hero p-7 text-hero-ink outline-none focus-visible:ring-2 focus-visible:ring-ink sm:p-9"
          >
            <span className="font-display text-[26px] font-extrabold leading-[1.15] tracking-[-0.03em] sm:text-[28px]">{t.suggestTitle}</span>
            <span className="mt-4 text-base leading-relaxed text-hero-ink-2">{t.suggestText}</span>
            <span className="t-lift mt-8 inline-flex h-12 items-center gap-2 self-start rounded-full bg-[#9fe870] px-6 font-bold text-[#163300] lg:mt-auto">
              {t.suggest}
            </span>
          </Link>
        </div>
      </section>

      <Footer t={t} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Карточка ближайшего срока                                          */
/* ------------------------------------------------------------------ */

function NearestCard({
  events,
  loaded,
  grade,
  onGrade,
  t,
  lang,
}: {
  events: SchoolEvent[];
  loaded: boolean;
  grade: number | null;
  onGrade: (grade: number | null) => void;
  t: Copy;
  lang: Language;
}) {
  const now = useNow();
  const pool = grade ? events.filter((event) => event.grades.length === 0 || event.grades.includes(grade as never)) : events;
  const event = pool[0];

  return (
    <div className="relative rounded-[28px] bg-surface p-5 shadow-[0_30px_60px_-30px_rgba(14,15,12,.35)] sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm font-bold text-ink-900">
          <span aria-hidden className={`h-2 w-2 rounded-full ${event ? 't-live-dot bg-hot' : 'bg-ink-3'}`} />
          {t.nearestFor(grade)}
        </span>
        <span className="text-[13px] text-ink-3">{t.live}</span>
      </div>

      {/* Класс: переключатель с капсулой, которая переезжает (layoutId). */}
      <div role="group" aria-label={t.nearestFor(null)} className="mt-4 flex rounded-full bg-sage p-1 text-sm font-bold">
        {[null, ...GRADES].map((g) => {
          const active = grade === g;
          return (
            <button
              key={g ?? 'all'}
              type="button"
              aria-pressed={active}
              onClick={() => onGrade(g)}
              className={`relative flex-1 rounded-full py-2 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ink ${
                active ? 'text-bg' : 'text-ink-2 hover:text-ink-900'
              }`}
            >
              {active && <motion.span layoutId="hero-grade" transition={SPRING} className="absolute inset-0 -z-0 rounded-full bg-ink" />}
              <span className="relative">{g ?? t.allGrades}</span>
            </button>
          );
        })}
      </div>

      {!loaded ? (
        <div className="mt-6 animate-pulse space-y-3" aria-hidden>
          <div className="h-20 w-40 rounded-2xl bg-surface-2" />
          <div className="h-5 w-4/5 rounded-full bg-surface-2" />
          <div className="h-4 w-3/5 rounded-full bg-surface-2" />
          <div className="h-12 w-full rounded-full bg-surface-2" />
        </div>
      ) : event ? (
        <EventCountdown key={event.id} event={event} now={now} t={t} lang={lang} />
      ) : (
        <div className="mt-6">
          <p className="font-display text-[26px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink-900">{t.emptyTitle}</p>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{events.length ? t.emptyGrade : t.emptyText}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <ButtonLink href="/publish" className="flex-1">
              {t.suggest}
            </ButtonLink>
            <ButtonLink href="/events" variant="secondary">
              {t.openEvents}
            </ButtonLink>
          </div>
        </div>
      )}
    </div>
  );
}

function EventCountdown({ event, now, t, lang }: { event: SchoolEvent; now: number | null; t: Copy; lang: Language }) {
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
  const applyHref = event.registrationUrl || `/events/${event.id}`;
  const external = Boolean(event.registrationUrl);

  return (
    <div>
      <div className="mt-6 flex items-end gap-3.5">
        <span className="font-display text-[80px] font-extrabold leading-[0.82] tracking-[-0.05em] tabular-nums text-ink-900 sm:text-[96px]">
          {String(days).padStart(2, '0')}
        </span>
        <span className="pb-1.5 text-lg font-bold leading-tight text-ink-900">
          {days === 0 ? t.today : t.days(days)}
          {hours !== null && days > 0 && <span className="block text-[15px] font-semibold text-ink-3">{t.hours(hours)}</span>}
        </span>
      </div>
      <Link href={`/events/${event.id}`} className="t-ul mt-5 line-clamp-3 text-[19px] font-extrabold leading-[1.25] text-ink-900 sm:text-xl">
        {event.title}
      </Link>
      {meta && <p className="mt-1.5 text-[15px] text-ink-2">{meta}</p>}
      {total > 0 && (
        <>
          <div className="mt-5 h-2 overflow-hidden rounded-full bg-sage">
            <div className="t-grow h-full rounded-full bg-ink" style={{ width: `${Math.max(6, Math.round((done / total) * 100))}%` }} />
          </div>
          <div className="mt-2 flex justify-between gap-3 text-[13px] text-ink-3">
            <span>{t.openFor(done, total)}</span>
            <span className="shrink-0">{t.until(formatEventDate(event.registrationDeadline, lang))}</span>
          </div>
        </>
      )}
      <div className="mt-5 flex gap-2.5">
        <ButtonLink href={applyHref} external={external} size="lg" className="flex-1">
          {t.apply}
          <Icon name="arrow-right" size={18} />
        </ButtonLink>
        <ButtonLink href={`/events/${event.id}`} variant="secondary" size="lg" className="px-4">
          <Icon name="bell" size={18} />
          <span className="hidden sm:inline">{t.remind}</span>
        </ButtonLink>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Билеты                                                             */
/* ------------------------------------------------------------------ */

function WeekSection({
  upcoming,
  loaded,
  t,
  lang,
  savedIds,
  onToggle,
}: {
  upcoming: SchoolEvent[];
  loaded: boolean;
  t: Copy;
  lang: Language;
  savedIds: Set<string> | null;
  onToggle: (id: string) => void;
}) {
  const today = almatyDateIso();
  const thisWeek = upcoming.filter((event) => daysBetween(today, event.registrationDeadline.slice(0, 10)) <= 7);
  const list = (thisWeek.length ? thisWeek : upcoming).slice(0, 3);
  const [first, ...rest] = list;

  return (
    <section className="bg-bg">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-bold text-ink-3">{t.weekEyebrow}</p>
            <h2 className="mt-2 font-display text-[clamp(30px,4vw,52px)] font-extrabold leading-[1.05] tracking-[-0.035em] text-ink-900">
              {thisWeek.length || !list.length ? t.weekTitle : t.soonTitle}
            </h2>
          </div>
          <Link href="/events" className="t-ul inline-flex items-center gap-1.5 font-bold text-ink-900">
            {t.allEvents}
            <Icon name="arrow-right" size={18} />
          </Link>
        </div>

        {!loaded ? (
          <div className="mt-8 grid animate-pulse grid-cols-1 gap-5 lg:grid-cols-[1.25fr_1fr]" aria-hidden>
            <div className="h-44 rounded-[var(--radius-card)] bg-surface" />
            <div className="h-44 rounded-[var(--radius-card)] bg-surface" />
          </div>
        ) : first ? (
          <StaggerGroup className={`mt-8 grid grid-cols-1 gap-5 ${rest.length === 2 ? 'lg:grid-cols-[1.25fr_1fr]' : rest.length === 1 ? 'md:grid-cols-2' : ''}`}>
            <StaggerItem className="h-full">
              <EventCard event={first} lang={lang} saved={savedIds ? savedIds.has(first.id) : null} onToggleSave={() => onToggle(first.id)} />
            </StaggerItem>
            {rest.length === 1 && (
              <StaggerItem className="h-full">
                <EventCard event={rest[0]} lang={lang} saved={savedIds ? savedIds.has(rest[0].id) : null} onToggleSave={() => onToggle(rest[0].id)} />
              </StaggerItem>
            )}
            {rest.length === 2 && (
              <div className="flex flex-col gap-5">
                {rest.map((event) => (
                  <StaggerItem key={event.id}>
                    <EventCard event={event} lang={lang} variant="row" saved={savedIds ? savedIds.has(event.id) : null} onToggleSave={() => onToggle(event.id)} />
                  </StaggerItem>
                ))}
              </div>
            )}
          </StaggerGroup>
        ) : (
          <div className="mt-8 flex flex-col gap-5 rounded-[var(--radius-card)] bg-surface p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <p className="max-w-xl text-[16px] leading-relaxed text-ink-2">{t.weekEmpty}</p>
            <ButtonLink href="/publish" className="shrink-0">
              {t.suggest}
            </ButtonLink>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-2.5 text-[15px] font-bold">
          <Link href="/events" className="t-lift rounded-full bg-ink px-4 py-2.5 text-bg">
            {t.allSubjects}
          </Link>
          {EVENT_SUBJECTS.slice(0, 7).map((subject) => (
            <Link
              key={subject.id}
              href={`/events?subject=${subject.id}`}
              className="t-lift rounded-full bg-surface px-4 py-2.5 text-ink-900 hover:bg-brand-soft"
            >
              {subject.title[lang]}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Макеты: уведомления и страница школы                               */
/* ------------------------------------------------------------------ */

function NotifyMock({ t }: { t: Copy }) {
  const icons: IconName[] = ['bell', 'users'];
  return (
    <div className="relative mx-auto h-[440px] w-full max-w-[520px]" aria-label={t.example}>
      <div aria-hidden className="absolute inset-x-8 inset-y-6 rounded-[40px] bg-[#163300] sm:left-20 sm:right-10" />
      <p className="absolute right-4 top-0 text-xs font-semibold text-hero-ink-2 sm:right-10">{t.example}</p>
      <StaggerGroup className="absolute inset-0">
        {t.notify.map((item, index) => (
          <StaggerItem
            key={item.title}
            className={`absolute rounded-[22px] bg-white px-5 py-4 text-[#0e0f0c] shadow-[0_20px_40px_-20px_rgba(0,0,0,.6)] ${
              index === 0 ? 'left-0 right-10 top-14 sm:right-16' : 'left-8 right-0 top-[196px] sm:left-16 sm:top-[172px]'
            }`}
          >
            <div className="flex items-center gap-3">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${index === 0 ? 'bg-[#9fe870] text-[#163300]' : 'bg-[#e8ebe6]'}`}>
                <Icon name={icons[index]} size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <b className="block text-[15px]">{item.title}</b>
                <span className="text-sm text-[#454745]">{item.text}</span>
              </span>
            </div>
          </StaggerItem>
        ))}
        <StaggerItem className="absolute left-4 right-14 top-[330px] flex items-center sm:top-[300px] gap-2.5 rounded-[22px] bg-[#9fe870] px-5 py-4 font-extrabold text-[#163300] sm:left-6 sm:right-28">
          <Icon name="check" size={20} />
          {t.done}
        </StaggerItem>
      </StaggerGroup>
    </div>
  );
}

function SchoolMock({ t }: { t: Copy }) {
  return (
    <div className="relative rounded-[28px] bg-surface p-5 sm:p-7" aria-label={t.schoolNote}>
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-[#0e0f0c] text-[#9fe870]">
          <Icon name="school" size={24} />
        </span>
        <span>
          <b className="block text-lg text-ink-900">{t.schoolName}</b>
          <span className="text-sm text-ink-3">{t.schoolNote}</span>
        </span>
      </div>
      <p className="mt-5 text-xs font-bold uppercase tracking-[0.06em] text-ink-3">{t.studentLink}</p>
      <div className="mt-2 flex items-center gap-2.5 rounded-full py-2 pl-4 pr-2 font-bold text-ink-900 shadow-[inset_0_0_0_1.5px_var(--ink)]">
        <Icon name="link" size={18} className="shrink-0 text-ink-3" />
        <span className="min-w-0 flex-1 truncate">altynjol.kz/s/•••• </span>
        <span className="rounded-full bg-marker px-4 py-2 text-sm text-on-marker">{t.copy}</span>
      </div>
      <p className="mt-5 text-xs font-bold uppercase tracking-[0.06em] text-ink-3">{t.waiting}</p>
      <ul className="mt-2 space-y-2">
        {t.teachers.map((teacher) => (
          <li key={teacher.name} className="flex items-center gap-3 rounded-2xl bg-bg px-3.5 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-ink">
              <Icon name="user" size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-ink-900">{teacher.name}</b>
              <span className="block truncate text-[13px] text-ink-3">{teacher.role}</span>
            </span>
            <span className="rounded-full bg-ink px-3.5 py-2 text-sm font-bold text-bg">{t.accept}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Подвал                                                             */
/* ------------------------------------------------------------------ */

function Footer({ t }: { t: Copy }) {
  return (
    <footer className="bg-[#0e0f0c] text-[#e8ebe6]" style={{ ['--ink' as string]: '#ffffff' }}>
      <div className="mx-auto max-w-6xl px-4 pb-10 pt-14 sm:px-6">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <Logo size={28} className="text-white" />
            <p className="mt-4 max-w-[32ch] leading-relaxed text-[#9a9e95]">{t.footAbout}</p>
          </div>
          {t.footCols.map((col) => (
            <div key={col.title} className="flex flex-col gap-2.5">
              <b className="text-white">{col.title}</b>
              {col.links.map((link) => (
                <Link key={link.href} href={link.href} className="t-ul self-start">
                  {link.label}
                </Link>
              ))}
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap justify-between gap-3 border-t border-[#2c2f27] pt-5 text-sm text-[#9a9e95]">
          <span>
            © {new Date().getFullYear()} {SITE_NAME}
          </span>
          <span>{t.langs}</span>
        </div>
      </div>
    </footer>
  );
}

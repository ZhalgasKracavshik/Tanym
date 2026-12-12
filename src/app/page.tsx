'use client';

/**
 * Лендинг AltynJol.
 *
 * Пилот собран вокруг одной проблемы: ученик из области узнаёт об
 * олимпиаде, когда регистрация уже закрылась. Поэтому первый экран — не
 * лозунг про будущее, а сам продукт: срок крупной цифрой, рядом живые
 * события из афиши. Заголовок говорит, что здесь есть и чем это отличается
 * от чата класса: сроки видны сразу.
 *
 * Дальше — что получает каждый (ученик, родитель, учитель), три шага,
 * архив заданий и короткий финальный призыв. Картинок со стоков нет:
 * вместо них — настоящие кусочки интерфейса, они честнее.
 */

import Link from 'next/link';
import { Icon, type IconName } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { useLang, type Dict } from '@/lib/i18n';
import { Reveal } from '@/components/motion';
import { usePublishedEvents } from '@/lib/supabase/events';
import { daysLeftUntil, eventStatus, formatEventDate, type SchoolEvent } from '@/lib/events';
import { pluralRu } from '@/lib/plural';
import { EventCard } from '@/components/EventCard';
import { EventCover } from '@/components/EventCover';
import { SITE_NAME } from '@/lib/site';

const TEXT: Dict<{
  badge: string;
  titleA: string;
  titleAccent: string;
  titleB: string;
  lead: string;
  ctaEvents: string;
  ctaSignup: string;
  trust: string[];
  nearest: string;
  days: (n: number) => string;
  until: (date: string) => string;
  apply: string;
  week: string;
  /** Заголовок превью, когда открытых событий нет: вместо выдуманного дедлайна. */
  heroEmpty: string;
  heroEmptyText: string;
  liveTitle: string;
  liveSub: string;
  liveEmpty: string;
  allEvents: string;
  forTitle: string;
  roles: { icon: IconName; title: string; text: string; points: string[]; href: string; cta: string }[];
  stepsTitle: string;
  steps: { title: string; text: string }[];
  archiveTitle: string;
  archiveText: string;
  archiveCta: string;
  suggestTitle: string;
  suggestText: string;
  suggestCta: string;
  finalTitle: string;
  finalText: string;
  finalCta: string;
  footer: { events: string; archive: string; privacy: string; login: string };
}> = {
  ru: {
    badge: 'Афиша для школьников Казахстана · бесплатно',
    titleA: 'Все олимпиады и конкурсы —',
    titleAccent: 'со сроками',
    titleB: 'на виду',
    lead: 'Олимпиады, конкурсы, хакатоны и курсы в одной афише. У каждого события — дата, до которой нужно подать заявку, и напоминание, пока не поздно.',
    ctaEvents: 'Смотреть афишу',
    ctaSignup: 'Создать аккаунт',
    trust: ['Сроки сверяет модератор', 'Русский, қазақша, English', 'Без рекламы'],
    nearest: 'Ближайший дедлайн',
    days: (n) => pluralRu(n, 'день', 'дня', 'дней'),
    until: (date) => `до ${date}`,
    apply: 'Подать заявку',
    week: 'На этой неделе',
    heroEmpty: 'Пока ни одного открытого события',
    heroEmptyText: 'Как только модератор сверит сроки первой олимпиады, она появится здесь — с датой подачи заявки и напоминанием.',
    liveTitle: 'Скоро закрывается регистрация',
    liveSub: 'живые события из афиши',
    liveEmpty: 'Новые олимпиады появятся в афише совсем скоро — загляни позже или предложи свою.',
    allEvents: 'Вся афиша',
    forTitle: 'Кому и зачем',
    roles: [
      {
        icon: 'cap',
        title: 'Ученикам',
        text: 'Нашёл — сохранил — успел.',
        points: ['Афиша по классу и интересам', '«Мой путь» с ближайшим сроком', 'Письмо за неделю и за день'],
        href: '/register',
        cta: 'Начать',
      },
      {
        icon: 'users',
        title: 'Родителям',
        text: 'Видно, куда собирается ребёнок.',
        points: ['Сохранённые события и статусы', 'Напомнить в WhatsApp одной кнопкой', 'Без доступа к переписке'],
        href: '/register?role=parent',
        cta: 'Аккаунт родителя',
      },
      {
        icon: 'school',
        title: 'Учителям',
        text: 'Делиться олимпиадами и заданиями.',
        points: ['Публикация событий для учеников', 'Материалы в архив с разбором', 'Проверка модератором за 1–2 дня'],
        href: '/register',
        cta: 'Присоединиться',
      },
    ],
    stepsTitle: 'Как это работает',
    steps: [
      { title: 'Найди', text: 'Фильтр по классу, предмету и формату. У каждого события — срок регистрации и источник.' },
      { title: 'Сохрани', text: 'Звёздочка — и событие в «Моём пути» с отсчётом дней до дедлайна.' },
      { title: 'Успей', text: 'Ближайший срок всегда наверху, а письмо придёт за неделю и за день.' },
    ],
    archiveTitle: 'Готовься на заданиях прошлых лет',
    archiveText: 'ЕНТ, олимпиады, SAT, IELTS и СОР/СОЧ. Наставник не выдаёт ответ, а задаёт наводящие вопросы.',
    archiveCta: 'Открыть архив',
    suggestTitle: 'Знаешь олимпиаду, которой нет в афише?',
    suggestText: 'Предложи — модератор сверит срок, и её увидят все, кто иначе узнал бы слишком поздно.',
    suggestCta: 'Предложить событие',
    finalTitle: 'Следующая олимпиада уже открыла регистрацию',
    finalText: 'Аккаунт бесплатный. Он нужен, чтобы сохранять события и получать напоминания.',
    finalCta: 'Создать аккаунт',
    footer: { events: 'Афиша', archive: 'Архив', privacy: 'Конфиденциальность', login: 'Войти' },
  },
  kk: {
    badge: 'Қазақстан оқушыларына арналған афиша · тегін',
    titleA: 'Барлық олимпиадалар мен байқаулар —',
    titleAccent: 'мерзімдері',
    titleB: 'көз алдыңда',
    lead: 'Олимпиадалар, байқаулар, хакатондар және курстар бір афишада. Әр іс-шарада — өтінім беру мерзімі және кеш болмай тұрып еске салу.',
    ctaEvents: 'Афишаны қарау',
    ctaSignup: 'Аккаунт ашу',
    trust: ['Мерзімдерді модератор тексереді', 'Русский, қазақша, English', 'Жарнамасыз'],
    nearest: 'Ең жақын мерзім',
    days: () => 'күн',
    until: (date) => `${date} дейін`,
    apply: 'Өтінім беру',
    week: 'Осы аптада',
    heroEmpty: 'Әзірге ашық іс-шара жоқ',
    heroEmptyText: 'Модератор алғашқы олимпиаданың мерзімін тексергеннен кейін ол осында шығады — өтінім мерзімімен және еске салумен.',
    liveTitle: 'Тіркеу жақында жабылады',
    liveSub: 'афишадағы нақты іс-шаралар',
    liveEmpty: 'Жаңа олимпиадалар жақында афишада пайда болады — кейінірек кіріңіз немесе өзіңіз ұсыныңыз.',
    allEvents: 'Бүкіл афиша',
    forTitle: 'Кімге және не үшін',
    roles: [
      {
        icon: 'cap',
        title: 'Оқушыларға',
        text: 'Таптың — сақтадың — үлгердің.',
        points: ['Сынып пен қызығушылыққа сай афиша', 'Ең жақын мерзіммен «Менің жолым»', 'Бір апта және бір күн бұрын хат'],
        href: '/register',
        cta: 'Бастау',
      },
      {
        icon: 'users',
        title: 'Ата-аналарға',
        text: 'Баланың қайда баратыны көрінеді.',
        points: ['Сақталған іс-шаралар мен мәртебелер', 'WhatsApp арқылы бір батырмамен еске салу', 'Хат алмасуға қолжетімділіксіз'],
        href: '/register?role=parent',
        cta: 'Ата-ана аккаунты',
      },
      {
        icon: 'school',
        title: 'Мұғалімдерге',
        text: 'Олимпиадалар мен тапсырмалармен бөлісу.',
        points: ['Оқушыларға іс-шара жариялау', 'Мұрағатқа талдауы бар материалдар', 'Модератор 1–2 күнде тексереді'],
        href: '/register',
        cta: 'Қосылу',
      },
    ],
    stepsTitle: 'Қалай жұмыс істейді',
    steps: [
      { title: 'Тап', text: 'Сынып, пән және формат бойынша сүзгі. Әр іс-шарада тіркелу мерзімі мен дереккөзі бар.' },
      { title: 'Сақта', text: 'Жұлдызша — және іс-шара «Менің жолымда», мерзімге дейінгі күндер санағымен.' },
      { title: 'Үлгер', text: 'Ең жақын мерзім әрдайым жоғарыда, ал хат бір апта және бір күн бұрын келеді.' },
    ],
    archiveTitle: 'Өткен жылдардың тапсырмаларымен дайындал',
    archiveText: 'ҰБТ, олимпиадалар, SAT, IELTS және БЖБ/ТЖБ. Тәлімгер жауапты бермейді, жетелейтін сұрақтар қояды.',
    archiveCta: 'Мұрағатты ашу',
    suggestTitle: 'Афишада жоқ олимпиаданы білесің бе?',
    suggestText: 'Ұсын — модератор мерзімді тексереді, және оны бәрі көреді.',
    suggestCta: 'Іс-шара ұсыну',
    finalTitle: 'Келесі олимпиаданың тіркеуі ашылды',
    finalText: 'Аккаунт тегін. Ол іс-шараларды сақтау және еске салу алу үшін керек.',
    finalCta: 'Аккаунт ашу',
    footer: { events: 'Афиша', archive: 'Мұрағат', privacy: 'Құпиялылық', login: 'Кіру' },
  },
  en: {
    badge: 'Events for school students in Kazakhstan · free',
    titleA: 'Every olympiad and contest —',
    titleAccent: 'deadlines',
    titleB: 'in plain sight',
    lead: 'Olympiads, contests, hackathons and courses in one place. Every event shows the date you must apply by — and we remind you before it is too late.',
    ctaEvents: 'Browse events',
    ctaSignup: 'Create an account',
    trust: ['Deadlines checked by moderators', 'Русский, қазақша, English', 'No ads'],
    nearest: 'Nearest deadline',
    days: (n) => (n === 1 ? 'day' : 'days'),
    until: (date) => `by ${date}`,
    apply: 'Apply',
    week: 'This week',
    heroEmpty: 'No open events yet',
    heroEmptyText: 'As soon as a moderator checks the dates of the first olympiad, it shows up here — with its deadline and a reminder.',
    liveTitle: 'Registration closing soon',
    liveSub: 'live events from the list',
    liveEmpty: 'New olympiads will appear soon — check back later or suggest one.',
    allEvents: 'All events',
    forTitle: 'Who it is for',
    roles: [
      {
        icon: 'cap',
        title: 'Students',
        text: 'Find it, save it, make it.',
        points: ['Events for your grade and interests', '“My path” with the nearest deadline', 'Email a week and a day before'],
        href: '/register',
        cta: 'Get started',
      },
      {
        icon: 'users',
        title: 'Parents',
        text: 'See what your child plans to enter.',
        points: ['Saved events and statuses', 'Remind via WhatsApp in one tap', 'No access to messages'],
        href: '/register?role=parent',
        cta: 'Parent account',
      },
      {
        icon: 'school',
        title: 'Teachers',
        text: 'Share olympiads and tasks.',
        points: ['Publish events for students', 'Add materials with solutions', 'Moderated within 1–2 days'],
        href: '/register',
        cta: 'Join',
      },
    ],
    stepsTitle: 'How it works',
    steps: [
      { title: 'Find', text: 'Filter by grade, subject and format. Every event shows its deadline and source.' },
      { title: 'Save', text: 'Tap the star and it lands in “My path”, counting down to the deadline.' },
      { title: 'Make it', text: 'The nearest deadline stays on top, and an email arrives a week and a day before.' },
    ],
    archiveTitle: 'Practise on past tasks',
    archiveText: 'UNT, olympiads, SAT, IELTS and term tests. The mentor asks guiding questions instead of giving the answer.',
    archiveCta: 'Open the archive',
    suggestTitle: 'Know an olympiad that is not listed?',
    suggestText: 'Suggest it — a moderator checks the deadline and everyone gets to see it.',
    suggestCta: 'Suggest an event',
    finalTitle: 'The next olympiad has already opened registration',
    finalText: 'The account is free. It lets you save events and get reminders.',
    finalCta: 'Create an account',
    footer: { events: 'Events', archive: 'Archive', privacy: 'Privacy', login: 'Log in' },
  },
};

export default function HomePage() {
  const lang = useLang();
  const t = TEXT[lang];
  const events = usePublishedEvents();

  // Только то, куда ещё можно успеть, — ближайшие сроки первыми.
  const upcoming = (events ?? [])
    .filter((event) => ['open', 'closing-soon'].includes(eventStatus(event)))
    .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline));

  return (
    <div className="overflow-x-hidden">
      {/* --- Первый экран --- */}
      <section className="relative isolate">
        <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[620px] bg-[radial-gradient(60%_60%_at_70%_20%,var(--brand-soft),transparent_70%)] opacity-80" />
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 pb-14 pt-10 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12 lg:pb-20 lg:pt-16">
          <Reveal immediate className="min-w-0">
            <p className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-xs font-semibold text-ink-2 ring-1 ring-inset ring-line">
              <span className="h-1.5 w-1.5 rounded-full bg-gold" />
              {t.badge}
            </p>
            <h1 className="mt-5 text-[38px] font-bold leading-[1.06] tracking-[-0.03em] text-ink-900 text-balance sm:text-[52px] lg:text-[58px]">
              {t.titleA}{' '}
              <span className="relative whitespace-nowrap">
                <span className="relative z-10">{t.titleAccent}</span>
                <span aria-hidden className="absolute inset-x-0 bottom-[0.08em] -z-0 h-[0.3em] rounded-sm bg-gold/45" />
              </span>{' '}
              {t.titleB}
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-ink-2">{t.lead}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/events"
                className="inline-flex h-12 items-center gap-2 rounded-[var(--radius-control)] bg-brand px-5 text-[15px] font-semibold text-on-brand shadow-[var(--shadow-2)] transition-colors hover:bg-brand-600"
              >
                {t.ctaEvents}
                <Icon name="arrow-right" size={17} />
              </Link>
              <Link
                href="/register"
                className="inline-flex h-12 items-center rounded-[var(--radius-control)] border border-line-2 bg-raised px-5 text-[15px] font-semibold text-ink-900 hover:bg-surface-2"
              >
                {t.ctaSignup}
              </Link>
            </div>
            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-3">
              {t.trust.map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <Icon name="check" size={15} className="text-ok" />
                  {item}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal immediate className="min-w-0">
            <HeroPreview events={upcoming} t={t} lang={lang} />
          </Reveal>
        </div>
      </section>

      {/* --- Живые события --- */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 className="text-2xl font-bold tracking-[-0.02em] text-ink-900">
            {t.liveTitle}
            <span className="ml-2 text-sm font-normal text-ink-3">{t.liveSub}</span>
          </h2>
          <Link href="/events" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
            {t.allEvents}
            <Icon name="arrow-right" size={14} />
          </Link>
        </div>
        {events !== null && upcoming.length === 0 ? (
          <p className="rounded-[var(--radius-card)] border border-dashed border-line-2 p-6 text-sm text-ink-3">{t.liveEmpty}</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {upcoming.slice(0, 4).map((event) => (
              <EventCard key={event.id} event={event} lang={lang} saved={null} variant="auto" />
            ))}
          </div>
        )}
      </section>

      {/* --- Кому и зачем --- */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="text-2xl font-bold tracking-[-0.02em] text-ink-900">{t.forTitle}</h2>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {t.roles.map((role) => (
            <div key={role.title}>
              <article className="flex h-full flex-col rounded-[22px] border border-line bg-surface p-5">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
                  <Icon name={role.icon} size={21} />
                </span>
                <h3 className="mt-4 text-lg font-bold text-ink-900">{role.title}</h3>
                <p className="text-sm text-ink-3">{role.text}</p>
                <ul className="mt-4 space-y-2">
                  {role.points.map((point) => (
                    <li key={point} className="flex gap-2 text-sm text-ink-2">
                      <Icon name="check" size={15} className="mt-0.5 shrink-0 text-ok" />
                      {point}
                    </li>
                  ))}
                </ul>
                <Link href={role.href} className="mt-auto inline-flex items-center gap-1 pt-5 text-sm font-semibold text-brand-ink hover:underline">
                  {role.cta}
                  <Icon name="arrow-right" size={14} />
                </Link>
              </article>
            </div>
          ))}
        </div>
      </section>

      {/* --- Три шага --- */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="text-2xl font-bold tracking-[-0.02em] text-ink-900">{t.stepsTitle}</h2>
        <ol className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {t.steps.map((step, index) => (
            <li key={step.title} className="relative rounded-[22px] bg-surface-2/70 p-5">
              <span className="font-display text-4xl font-semibold text-gold">{index + 1}</span>
              <h3 className="mt-2 text-lg font-bold text-ink-900">{step.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-2">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* --- Архив и «предложить» --- */}
      <section className="mx-auto grid max-w-6xl grid-cols-1 gap-4 px-4 py-12 sm:px-6 md:grid-cols-2">
        {[
          { icon: 'folder' as IconName, title: t.archiveTitle, text: t.archiveText, cta: t.archiveCta, href: '/archive' },
          { icon: 'send' as IconName, title: t.suggestTitle, text: t.suggestText, cta: t.suggestCta, href: '/publish' },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="group flex gap-4 rounded-[22px] border border-line bg-surface p-5 transition-shadow hover:shadow-[var(--shadow-2)]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold-soft text-gold-ink">
              <Icon name={item.icon} size={20} />
            </span>
            <span>
              <span className="block text-lg font-bold text-ink-900">{item.title}</span>
              <span className="mt-1 block text-sm leading-relaxed text-ink-2">{item.text}</span>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-ink">
                {item.cta}
                <Icon name="arrow-right" size={14} className="transition-transform group-hover:translate-x-0.5" />
              </span>
            </span>
          </Link>
        ))}
      </section>

      {/* --- Финал --- */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6">
        <div className="relative isolate overflow-hidden rounded-[28px] bg-hero px-6 py-10 text-hero-ink sm:px-10 sm:py-14">
          <span aria-hidden className="absolute -right-16 -top-24 -z-10 h-[160%] w-56 rotate-[20deg] rounded-full bg-white/[0.06]" />
          <span aria-hidden className="absolute -bottom-32 right-40 -z-10 h-[120%] w-32 rotate-[20deg] rounded-full bg-gold/10" />
          <h2 className="max-w-xl text-[28px] font-bold leading-tight tracking-[-0.02em] sm:text-[36px]">{t.finalTitle}</h2>
          <p className="mt-3 max-w-lg text-hero-ink-2">{t.finalText}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/register" className="inline-flex h-12 items-center gap-2 rounded-[var(--radius-control)] bg-gold px-5 text-[15px] font-semibold text-[#3a2a06]">
              {t.finalCta}
              <Icon name="arrow-right" size={17} />
            </Link>
            <Link href="/events" className="inline-flex h-12 items-center rounded-[var(--radius-control)] border border-white/20 px-5 text-[15px] font-semibold hover:bg-white/10">
              {t.ctaEvents}
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-ink-3 sm:px-6">
          <span className="flex items-center gap-2">
            <Logo size={20} showText={false} />© {new Date().getFullYear()} {SITE_NAME}
          </span>
          <nav className="flex flex-wrap gap-5">
            <Link href="/events" className="hover:text-ink-900">
              {t.footer.events}
            </Link>
            <Link href="/archive" className="hover:text-ink-900">
              {t.footer.archive}
            </Link>
            <Link href="/privacy" className="hover:text-ink-900">
              {t.footer.privacy}
            </Link>
            <Link href="/login" className="hover:text-ink-900">
              {t.footer.login}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/**
 * Превью продукта справа от заголовка: тёмная плашка ближайшего дедлайна,
 * полоска недели и две строки афиши. Данные только живые.
 *
 * Пока открытых событий нет, вместо них — прямая надпись об этом. Раньше
 * здесь подставлялся пример: «3 дня», «Республиканская олимпиада по
 * математике» и кнопка «Подать заявку». Выглядело это не как образец, а
 * как настоящее событие с обратным отсчётом, причём на том же экране
 * ниже честно стояло «новых олимпиад пока нет». Ученик, пришедший по
 * такому отсчёту, не находил ни олимпиады, ни способа подать заявку, а
 * обещание «сроки сверяет модератор» обесценивалось первым же экраном.
 */
function HeroPreview({ events, t, lang }: { events: SchoolEvent[]; t: (typeof TEXT)['ru']; lang: 'ru' | 'kk' | 'en' }) {
  const first = events[0];
  const days = first ? daysLeftUntil(first.registrationDeadline) : 0;
  const rows = events.slice(1, 3);
  const weekdays = lang === 'en' ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] : lang === 'kk' ? ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сн', 'Жс'] : ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

  return (
    <div className="relative mx-auto w-full max-w-[460px]">
      <div aria-hidden className="absolute -inset-6 -z-10 rounded-[40px] bg-gradient-to-br from-brand-soft via-transparent to-gold-soft opacity-70 blur-2xl" />
      <div className="relative isolate overflow-hidden rounded-[26px] bg-hero p-6 text-hero-ink shadow-[var(--shadow-2)]">
        <span aria-hidden className="absolute -right-10 -top-16 -z-10 h-[160%] w-40 rotate-[20deg] rounded-full bg-white/[0.06]" />
        {first ? (
          <>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-gold">
              <Icon name="flame" size={13} />
              {t.nearest}
            </p>
            <div className="mt-2 flex items-end gap-2">
              <span className="font-display text-[72px] font-semibold leading-[0.85] tabular-nums text-gold">{days}</span>
              <span className="pb-1 text-xl font-semibold">{t.days(days)}</span>
              <span className="pb-1.5 text-sm text-hero-ink-2">{t.until(formatEventDate(first.registrationDeadline, lang))}</span>
            </div>
            <p className="mt-3 text-lg font-semibold leading-snug">{first.title}</p>
            <Link
              href={`/events/${first.id}`}
              className="mt-4 inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] bg-white px-4 text-sm font-semibold text-[#17152c]"
            >
              {t.apply}
              <Icon name="external" size={14} />
            </Link>
          </>
        ) : (
          <>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-gold">
              <Icon name="calendar" size={13} />
              {t.heroEmpty}
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-hero-ink-2">{t.heroEmptyText}</p>
            <Link
              href="/events"
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] bg-white px-4 text-sm font-semibold text-[#17152c]"
            >
              {t.ctaEvents}
              <Icon name="arrow-right" size={14} />
            </Link>
          </>
        )}
      </div>

      {/*
        Полоска недели со строками афиши — только когда этих строк больше
        одной. Пустой календарь с подсвеченными наугад днями показывал бы
        занятую неделю там, где событий нет вовсе.
      */}
      {rows.length > 0 && (
        <div className="relative -mt-4 ml-6 mr-2 rounded-[20px] border border-line bg-surface p-3.5 shadow-[var(--shadow-2)] sm:ml-10">
          <p className="text-xs font-semibold text-ink-2">{t.week}</p>
          <div className="mt-2 grid grid-cols-7 gap-1 text-center">
            {weekdays.map((day, index) => (
              <span
                key={day}
                className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                  index === 1 ? 'bg-hot-soft text-hot' : index === 4 ? 'bg-gold-soft text-gold-ink' : 'text-ink-3'
                }`}
              >
                {day}
              </span>
            ))}
          </div>
          <ul className="mt-3 space-y-2">
            {rows.map((row) => (
              <li key={row.title} className="flex items-center gap-2.5">
                <EventCover type={row.type} iconSize={15} className="h-9 w-9 shrink-0 rounded-[10px]" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-900">{row.title}</span>
                {row.registrationDeadline && (
                  <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                    {daysLeftUntil(row.registrationDeadline)} {t.days(daysLeftUntil(row.registrationDeadline))}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

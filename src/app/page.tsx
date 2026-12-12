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
import { EventCover } from '@/components/EventCover';
import { SITE_NAME } from '@/lib/site';

const TEXT: Dict<{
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
  liveTitle: string;
  liveSub: string;
  liveEmpty: string;
  allEvents: string;
  forTitle: string;
  roles: { icon: IconName; title: string; text: string; points: string[]; href: string; cta: string }[];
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

/** Пример для табло, пока афиша грузится или в ней нет открытых событий. */
const DEMO: { title: string; type: SchoolEvent['type']; days: number }[] = [
  { title: 'Республиканская олимпиада по математике', type: 'olympiad', days: 3 },
  { title: 'Хакатон для школьников', type: 'contest', days: 12 },
  { title: 'Зимняя школа олимпиадной математики', type: 'course', days: 20 },
  { title: 'Олимпиада по физике, областной этап', type: 'olympiad', days: 42 },
];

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
      {/* --- Первый экран: заголовок и живое табло сроков --- */}
      <section className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-10 px-4 pb-14 pt-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-14 lg:pb-20 lg:pt-20">
        <Reveal immediate className="min-w-0">
          <h1 className="text-[38px] font-extrabold leading-[1.05] tracking-[-0.03em] text-ink-900 text-balance sm:text-[52px] lg:text-[56px]">
            {t.titleA} <span className="text-brand">{t.titleAccent}</span> {t.titleB}
          </h1>
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-ink-2">{t.lead}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/events"
              className="t-press inline-flex h-12 items-center gap-2 rounded-[var(--radius-control)] bg-brand px-5 text-[15px] font-semibold text-on-brand shadow-[0_1px_0_var(--brand-ink)] transition-colors hover:bg-brand-600"
            >
              {t.ctaEvents}
              <Icon name="arrow-right" size={17} />
            </Link>
            <Link
              href="/register"
              className="t-press inline-flex h-12 items-center rounded-[var(--radius-control)] border border-line bg-surface px-5 text-[15px] font-semibold text-ink-900 transition-colors hover:border-line-2"
            >
              {t.ctaSignup}
            </Link>
          </div>
          <p className="mt-6 text-sm text-ink-3">{t.trust.join(' · ')}</p>
        </Reveal>

        <Reveal immediate className="min-w-0">
          <DeadlineBoard events={upcoming} loaded={events !== null} t={t} lang={lang} />
        </Reveal>
      </section>

      {/* --- Кому и зачем: строки вместо трёх одинаковых карточек --- */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="text-[28px] font-extrabold tracking-[-0.02em] text-ink-900">{t.forTitle}</h2>
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {t.roles.map((role) => (
            <li key={role.title} className="grid grid-cols-1 gap-3 py-6 md:grid-cols-[220px_minmax(0,1fr)_auto] md:items-center md:gap-8">
              <div>
                <h3 className="text-lg font-bold text-ink-900">{role.title}</h3>
                <p className="text-sm text-ink-3">{role.text}</p>
              </div>
              <ul className="flex flex-wrap gap-2">
                {role.points.map((point) => (
                  <li key={point} className="rounded-[var(--radius-pill)] bg-surface px-3 py-1.5 text-sm text-ink-2 ring-1 ring-inset ring-line">
                    {point}
                  </li>
                ))}
              </ul>
              <Link href={role.href} className="group inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
                {role.cta}
                <Icon name="arrow-right" size={14} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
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
            className="group flex flex-col rounded-[var(--radius-card)] border border-line bg-surface p-6 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-line-2"
          >
            <Icon name={item.icon} size={22} className="text-brand" />
            <span className="mt-4 block text-xl font-bold text-ink-900">{item.title}</span>
            <span className="mt-1.5 block text-[15px] leading-relaxed text-ink-2">{item.text}</span>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-ink">
              {item.cta}
              <Icon name="arrow-right" size={14} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </section>

      {/* --- Финал --- */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6">
        <div className="flex flex-col gap-6 rounded-[var(--radius-card)] bg-hero px-6 py-10 text-hero-ink sm:px-10 sm:py-12 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="max-w-xl text-[28px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[34px]">{t.finalTitle}</h2>
            <p className="mt-3 max-w-lg text-hero-ink-2">{t.finalText}</p>
          </div>
          <Link href="/register" className="t-press inline-flex h-12 shrink-0 items-center gap-2 self-start rounded-[var(--radius-control)] bg-gold px-5 text-[15px] font-semibold text-[#2a1e04] md:self-auto">
            {t.finalCta}
            <Icon name="arrow-right" size={17} />
          </Link>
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

type BoardRow = { key: string; href: string; title: string; type: SchoolEvent['type']; days: number; date: string | null };

/** День и короткий месяц для колонки даты: «01 / ДЕК». */
function dateParts(iso: string | null, lang: 'ru' | 'kk' | 'en') {
  const [y, m, d] = (iso ?? '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return { day: '—', month: '' };
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  const locale = lang === 'en' ? 'en-GB' : lang === 'kk' ? 'kk-KZ' : 'ru-RU';
  const month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(date).replace('.', '').slice(0, 3).toUpperCase();
  return { day: String(d).padStart(2, '0'), month };
}

/**
 * Табло сроков справа от заголовка: ближайшие закрытия регистрации строками,
 * как расписание. Данные живые, если в афише есть открытые события; иначе —
 * пример, чтобы первый экран не был пустым. Срок ≤ 3 дней — коралловый.
 */
function DeadlineBoard({
  events,
  loaded,
  t,
  lang,
}: {
  events: SchoolEvent[];
  loaded: boolean;
  t: (typeof TEXT)['ru'];
  lang: 'ru' | 'kk' | 'en';
}) {
  const live: BoardRow[] = events.slice(0, 4).map((event) => ({
    key: event.id,
    href: `/events/${event.id}`,
    title: event.title,
    type: event.type,
    days: daysLeftUntil(event.registrationDeadline),
    date: event.registrationDeadline,
  }));
  const rows: BoardRow[] = live.length
    ? live
    : DEMO.map((row) => ({ key: row.title, href: '/events', title: row.title, type: row.type, days: row.days, date: null }));
  const showEmpty = loaded && live.length === 0;

  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-2)]">
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
        <span className="flex items-center gap-1.5">
          <span className="t-live-dot h-2 w-2 rounded-full bg-hot" aria-hidden />
          {t.liveTitle}
        </span>
        <span className="hidden sm:inline">{t.nearest}</span>
      </div>
      <ul>
        {rows.map((row, index) => {
          const { day, month } = dateParts(row.date, lang);
          const hot = row.days <= 3;
          return (
            <li key={row.key} className="t-row-in border-b border-line last:border-b-0" style={{ animationDelay: `${120 + index * 60}ms` }}>
              <Link href={row.href} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-surface-2/60">
                {row.date ? (
                  <span className="w-11 shrink-0 text-center leading-none">
                    <span className="block text-[22px] font-extrabold tabular-nums text-ink-900">{day}</span>
                    <span className="mt-1 block text-[11px] font-semibold text-ink-3">{month}</span>
                  </span>
                ) : (
                  <EventCover type={row.type} iconSize={16} className="h-11 w-11 shrink-0 rounded-[10px]" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block text-[15px] font-semibold leading-snug text-ink-900">{row.title}</span>
                  {row.date && <span className="block text-xs text-ink-3">{t.until(formatEventDate(row.date, lang))}</span>}
                </span>
                <span
                  className={`shrink-0 rounded-[var(--radius-pill)] px-2.5 py-1 text-sm font-bold tabular-nums ${
                    hot ? 'bg-hot-soft text-hot' : 'bg-surface-2 text-ink-900'
                  }`}
                >
                  {row.days} {t.days(row.days)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {showEmpty && <p className="border-t border-line px-5 py-3 text-sm text-ink-3">{t.liveEmpty}</p>}
      <Link href="/events" className="flex items-center justify-between bg-surface-2/60 px-5 py-3.5 text-sm font-semibold text-brand-ink hover:bg-surface-2">
        {t.allEvents}
        <Icon name="arrow-right" size={15} />
      </Link>
    </div>
  );
}

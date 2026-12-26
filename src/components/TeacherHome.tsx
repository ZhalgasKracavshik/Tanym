'use client';

/**
 * Главная учителя.
 *
 * Отвечает на два вопроса: «о чём рассказать классу сейчас?» и «сработало
 * ли?». Наверху ближайший срок, который подходит классам школы и о котором
 * им ещё не говорили; одно нажатие, и событие у учеников. Рядом школа с
 * числами, ниже остальные подходящие события и отклик на рекомендации.
 *
 * Рекомендованное событие уходит из первого списка во второй. Учитель может
 * назвать свои предметы, тогда их олимпиады стоят первыми. Пока школы
 * нет, учителя ещё не подтвердили или в школе ни одного ученика, на месте
 * главной карточки следующий шаг: подключить школу, дождаться, пригласить.
 */

import { AnimatePresence } from 'framer-motion';
import { useState, type ReactNode } from 'react';
import { HERO_GLASS, HERO_SOLID } from '@/components/profile/ProfileParts';
import { PendingCard } from '@/components/school/SchoolHub';
import { RecommendSheet } from '@/components/school/RecommendToClass';
import { SchoolInviteSheet } from '@/components/school/SchoolInvite';
import { SchoolPrompt } from '@/components/school/SchoolPrompt';
import { SubjectsSheet } from '@/components/school/SubjectsSheet';
import { RecommendationList } from '@/components/school/SchoolSummary';
import { gradesLabel, isRunning, type SchoolEvent } from '@/lib/events';
import { useLang, type Dict, type Language } from '@/lib/i18n';
import { fitsGrade, onTopic, rankEvents } from '@/lib/matching';
import { ENTER } from '@/lib/motion-config';
import Link from '@/lib/navigation';
import { pluralEn, pluralRu } from '@/lib/plural';
import { interestLabel } from '@/lib/profileFields';
import { classLabel } from '@/lib/schools';
import { usePublishedEventsState, useSavedEvents } from '@/lib/supabase/events';
import { useMySchool, useSchoolBoard, type ClassSummary, type MySchool } from '@/lib/supabase/schools';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { glue } from '@/lib/typo';
import { CityArt, type CityShot } from './city/CityArt';
import { CityBackdrop } from './city/CityBackdrop';
import { DeadlineCalendar } from './DeadlineCalendar';
import { EventCover } from './EventCover';
import { EventMini } from './EventMini';
import { BigDays, DaysCaption, HomeHeader, QuickTiles, SectionHead } from './HomeParts';
import { Icon } from './Icon';
import { LoadFailed } from './LoadFailed';
import { motion } from './motion';
import { Button, ButtonLink, Skeleton } from './ui';
import { RollingNumber } from './ui/RollingNumber';

const TEXT: Dict<{
  hello: (name: string) => string;
  waiting: (n: number) => string;
  waitingText: string;
  nearest: string;
  nearestMine: (subjects: number) => string;
  subjects: string;
  askSubjects: string;
  askSubjectsText: string;
  fits: (classes: string) => string;
  fitsAll: string;
  students: (n: number) => string;
  recommend: string;
  short: string;
  open: string;
  events: string;
  done: { title: string; text: string };
  none: { title: string; text: string };
  quiet: { title: string; text: string };
  connect: { title: string; text: string; action: string };
  invite: { title: string; text: string; action: string };
  figures: { students: string; saved: string; applied: string };
  school: string;
  inviteMore: string;
  next: string;
  soon: string;
  all: string;
  recs: string;
  board: string;
  mine: string;
  mineSub: string;
  archive: string;
  propose: string;
}> = {
  ru: {
    hello: (name) => (name ? `Здравствуйте, ${name}` : 'Здравствуйте'),
    waiting: (n) => `${n} ${pluralRu(n, 'учитель ждёт', 'учителя ждут', 'учителей ждут')} подтверждения`,
    waitingText: 'Посмотреть в разделе «Школа»',
    nearest: 'Ближайший срок для ваших классов',
    nearestMine: (n) => `Ближайший срок по ${n === 1 ? 'вашему предмету' : 'вашим предметам'}`,
    subjects: 'Сначала ваши предметы',
    askSubjects: 'Какие предметы вы ведёте?',
    askSubjectsText: 'Их олимпиады встанут первыми',
    fits: (classes) => `Подходит: ${classes}`,
    fitsAll: 'Подходит всем классам',
    students: (n) => `${n} ${pluralRu(n, 'ученик', 'ученика', 'учеников')}`,
    recommend: 'Рекомендовать классу',
    short: 'Рекомендовать',
    open: 'Открыть событие',
    events: 'Открыть афишу',
    done: { title: 'Классы уже знают обо всём, что им подходит', text: 'Новое событие появится здесь само. Сколько учеников откликнулись на прежние, видно ниже.' },
    none: { title: 'Для ваших классов пока ничего нет', text: 'Регистрация сейчас открыта только на события для других классов. Посмотрите их в афише: ученик может готовиться заранее.' },
    quiet: { title: 'Сейчас нет открытых регистраций', text: 'Новые олимпиады и конкурсы появятся здесь, как только пройдут проверку.' },
    connect: {
      title: 'Рекомендуйте события своим классам',
      text: 'Создайте школу или введите код коллеги. Ученики подключатся по ссылке, а вы увидите, сколько из них сохранили событие и подали заявку.',
      action: 'Подключить школу',
    },
    invite: {
      title: 'Осталось пригласить учеников',
      text: 'Отправьте ссылку в чаты классов или покажите QR-код на уроке. Класс ученики выберут сами, и им сразу можно рекомендовать события.',
      action: 'Пригласить учеников',
    },
    figures: { students: 'в школе', saved: 'сохранили', applied: 'подали заявку' },
    school: 'Открыть школу',
    inviteMore: 'Пригласить',
    next: 'Ещё подходит',
    soon: 'Ближайшие сроки',
    all: 'Вся афиша',
    recs: 'Уже рекомендовано',
    board: 'Вся сводка',
    mine: 'Сохранено для себя',
    mineSub: 'напомним за неделю и за день',
    archive: 'Архив заданий',
    propose: 'Предложить событие',
  },
  kk: {
    hello: (name) => (name ? `Сәлеметсіз бе, ${name}` : 'Сәлеметсіз бе'),
    waiting: (n) => `${n} мұғалім растауды күтіп тұр`,
    waitingText: '«Мектеп» бөлімінен қараңыз',
    nearest: 'Сыныптарыңызға сай ең жақын мерзім',
    nearestMine: () => 'Пәніңіз бойынша ең жақын мерзім',
    subjects: 'Алдымен сіздің пәндеріңіз',
    askSubjects: 'Қай пәндерді жүргізесіз?',
    askSubjectsText: 'Солардың олимпиадалары бірінші тұрады',
    fits: (classes) => `Сай келеді: ${classes}`,
    fitsAll: 'Барлық сыныпқа сай келеді',
    students: (n) => `${n} оқушы`,
    recommend: 'Сыныпқа ұсыну',
    short: 'Ұсыну',
    open: 'Іс-шараны ашу',
    events: 'Афишаны ашу',
    done: { title: 'Сыныптар өздеріне сайдың бәрін біледі', text: 'Жаңа іс-шара осында өзі пайда болады. Бұрынғыларына қанша оқушы үн қатқаны төменде көрінеді.' },
    none: { title: 'Сыныптарыңызға әзірге ештеңе жоқ', text: 'Қазір тіркеу тек басқа сыныптарға арналған іс-шараларға ашық. Афишадан қараңыз: оқушы алдын ала дайындала алады.' },
    quiet: { title: 'Қазір ашық тіркеу жоқ', text: 'Жаңа олимпиадалар мен байқаулар тексеруден өткен бойда осында шығады.' },
    connect: {
      title: 'Іс-шараларды сыныптарыңызға ұсыныңыз',
      text: 'Мектеп ашыңыз немесе әріптесіңіздің кодын енгізіңіз. Оқушылар сілтеме арқылы қосылады, ал сіз олардың қаншасы іс-шараны сақтап, өтінім бергенін көресіз.',
      action: 'Мектепті қосу',
    },
    invite: {
      title: 'Енді оқушыларды шақыру қалды',
      text: 'Сілтемені сынып чаттарына жіберіңіз немесе QR-кодты сабақта көрсетіңіз. Сыныбын оқушылар өздері таңдайды, содан кейін бірден іс-шара ұсына аласыз.',
      action: 'Оқушыларды шақыру',
    },
    figures: { students: 'мектепте', saved: 'сақтады', applied: 'өтінім берді' },
    school: 'Мектепті ашу',
    inviteMore: 'Шақыру',
    next: 'Тағы сай келеді',
    soon: 'Ең жақын мерзімдер',
    all: 'Бүкіл афиша',
    recs: 'Ұсынылғандар',
    board: 'Толық жиынтық',
    mine: 'Өзіңіз үшін сақталған',
    mineSub: 'бір апта және бір күн бұрын еске саламыз',
    archive: 'Тапсырмалар мұрағаты',
    propose: 'Іс-шара ұсыну',
  },
  en: {
    hello: (name) => (name ? `Hello, ${name}` : 'Hello'),
    waiting: (n) => `${n} ${pluralEn(n, 'teacher is', 'teachers are')} waiting to be confirmed`,
    waitingText: 'See it in the School section',
    nearest: 'Nearest deadline for your classes',
    nearestMine: (n) => `Nearest deadline in your ${n === 1 ? 'subject' : 'subjects'}`,
    subjects: 'Your subjects first',
    askSubjects: 'What do you teach?',
    askSubjectsText: 'Those olympiads will come first',
    fits: (classes) => `Fits ${classes}`,
    fitsAll: 'Fits every class',
    students: (n) => `${n} ${pluralEn(n, 'student', 'students')}`,
    recommend: 'Recommend to a class',
    short: 'Recommend',
    open: 'Open the event',
    events: 'Open events',
    done: { title: 'Your classes know about everything that fits', text: 'New events will show up here on their own. See below how many students responded to the earlier ones.' },
    none: { title: 'Nothing for your classes yet', text: 'Registration is only open for events in other grades. Take a look in events: students can prepare in advance.' },
    quiet: { title: 'No open registrations right now', text: 'New olympiads and contests will appear here as soon as they are checked.' },
    connect: {
      title: 'Recommend events to your classes',
      text: 'Create a school or enter a colleague’s code. Students join by a link, and you see how many of them saved an event and applied.',
      action: 'Connect a school',
    },
    invite: {
      title: 'Now invite your students',
      text: 'Send the link to class chats or show the QR code in class. Students pick their class themselves, and you can recommend events right away.',
      action: 'Invite students',
    },
    figures: { students: 'in school', saved: 'saved events', applied: 'applied' },
    school: 'Open school',
    inviteMore: 'Invite',
    next: 'Also fits',
    soon: 'Nearest deadlines',
    all: 'All events',
    recs: 'Already recommended',
    board: 'Full summary',
    mine: 'Saved for yourself',
    mineSub: 'we remind you a week and a day before',
    archive: 'Task archive',
    propose: 'Suggest an event',
  },
};

type T = (typeof TEXT)['ru'];

/** Столько событий в списке: остальные ждут своей очереди и видны в афише. */
const NEXT = 5;

const byDeadline = (a: SchoolEvent, b: SchoolEvent) => a.registrationDeadline.localeCompare(b.registrationDeadline);

export function TeacherHome() {
  const lang = useLang();
  const t = TEXT[lang];
  const { profile } = useSchoolAuth();
  const { events, error: eventsFailed, retry: retryEvents } = usePublishedEventsState();
  const { ids: savedIds } = useSavedEvents();
  const { school, failed: schoolFailed, reload: reloadSchool } = useMySchool();
  // Учитель, который когда-то вошёл в школу учеником, рекомендовать не может: ему тоже нужна своя.
  const mine = school && school.role !== 'student' ? school : null;
  const active = mine?.status === 'active';
  const board = useSchoolBoard(active);
  /** Пришёл по ссылке школы и не закончил: null, пока не узнали. */
  const [invited, setInvited] = useState<boolean | null>(null);
  /** Отправлено только что: событие уходит из списка, не дожидаясь ответа базы. */
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  const [asked, setAsked] = useState<SchoolEvent | null>(null);
  const [asking, setAsking] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [choosing, setChoosing] = useState(false);
  /** Каждое открытие начинается с сохранённых предметов, а не с брошенного выбора. */
  const [round, setRound] = useState(0);

  const failed = eventsFailed || schoolFailed || (active && board.failed);
  const ready = Boolean(events && school !== undefined && (active ? board.classes && board.recs : mine || invited !== null));

  const subjects = profile?.interests ?? [];
  const classes = (board.classes ?? []).filter((row) => row.students > 0);
  const recs = board.recs ?? [];
  const told = new Set([...recs.map((rec) => rec.eventId), ...sent]);
  const running = (events ?? []).filter(isRunning).sort(byDeadline);
  const fitting = (event: SchoolEvent) => classes.filter((row) => fitsGrade(event, row.grade));
  const fits = classes.length ? rankEvents(running, null, subjects).filter((event) => fitting(event).length > 0) : running;
  const todo = fits.filter((event) => !told.has(event.id));
  const first = classes.length ? (todo[0] ?? null) : null;
  const rest = first ? todo.slice(1) : todo;
  const saved = running.filter((event) => savedIds?.has(event.id));

  const recommend = (event: SchoolEvent) => {
    setAsked(event);
    setAsking(true);
  };

  let top: ReactNode;
  if (!mine) {
    top = invited ? null : (
      <Step shot="d00" title={t.connect.title} text={t.connect.text}>
        <ButtonLink href="/school" size="lg">
          <Icon name="school" size={20} />
          {t.connect.action}
        </ButtonLink>
      </Step>
    );
  } else if (!active) {
    top = <PendingCard onCheck={reloadSchool} />;
  } else if (!classes.length) {
    top = (
      <Step shot="d00" title={t.invite.title} text={t.invite.text}>
        <Button size="lg" onClick={() => setInviting(true)}>
          <Icon name="userPlus" size={20} />
          {t.invite.action}
        </Button>
      </Step>
    );
  } else if (first) {
    const caption = onTopic(first, subjects) ? t.nearestMine(subjects.length) : t.nearest;
    top = <Nearest event={first} caption={caption} fits={fitting(first)} classes={classes} lang={lang} t={t} onRecommend={() => recommend(first)} />;
  } else {
    const words = !running.length ? t.quiet : !fits.length ? t.none : t.done;
    top = (
      <Step shot="d00" title={words.title} text={words.text}>
        <ButtonLink href="/events" size="lg" variant="soft">
          {t.events}
          <Icon name="chevron-right" size={18} />
        </ButtonLink>
      </Step>
    );
  }

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:py-10">
      <HomeHeader title={t.hello((profile?.name ?? '').trim())} lang={lang} />

      {school === null && (
        <div hidden={!ready}>
          <SchoolPrompt school={null} onSettled={setInvited} />
        </div>
      )}
      {active && ready && Boolean(mine.pendingTeachers) && (
        <Link
          href="/school"
          className="aj-card aj-rise mt-5 flex items-center gap-3.5 rounded-[var(--radius-card)] bg-brand-soft p-4 outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-brand text-on-brand">
            <Icon name="userCheck" size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-bold leading-snug text-ink">{t.waiting(mine.pendingTeachers!)}</span>
            <span className="block text-[14px] leading-snug text-ink-2">{t.waitingText}</span>
          </span>
          <Icon name="chevron-right" size={20} className="shrink-0 text-ink-3" />
        </Link>
      )}

      {failed ? (
        <div className="mt-6">
          <LoadFailed
            onRetry={() => {
              if (eventsFailed) retryEvents();
              if (schoolFailed) void reloadSchool();
              if (board.failed) void board.retry();
            }}
          />
        </div>
      ) : !ready ? (
        <div className="mt-6 grid gap-5 lg:grid-cols-[1.55fr_1fr]">
          <Skeleton className="h-80 w-full !rounded-[28px]" />
          <Skeleton className="h-80 w-full !rounded-[28px]" />
        </div>
      ) : (
        <>
          <div className={`mt-6 grid grid-cols-1 gap-4 sm:gap-5 ${active ? 'lg:grid-cols-[1.55fr_1fr]' : ''}`}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={active ? (first?.id ?? 'step') : 'step'}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12, transition: { duration: 0.18 } }}
                transition={ENTER}
                className="min-w-0"
              >
                {top}
              </motion.div>
            </AnimatePresence>
            {active && <SchoolCard school={mine} classes={classes} t={t} onInvite={() => setInviting(true)} />}
          </div>

          <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8">
            <div className="min-w-0 space-y-12">
              {rest.length > 0 && (
                <section>
                  <SectionHead title={classes.length ? t.next : t.soon} link={{ href: '/events', label: t.all }} />
                  <ul className="space-y-1 rounded-[28px] bg-surface p-2 sm:p-3">
                    {classes.length > 0 && (
                      <li>
                        <button
                          type="button"
                          data-press
                          onClick={() => {
                            setRound(round + 1);
                            setChoosing(true);
                          }}
                          className="flex w-full items-center gap-3 rounded-[18px] bg-surface-2 p-2.5 pr-3 text-left outline-none [--press:.985] hover:bg-line focus-visible:ring-2 focus-visible:ring-brand"
                        >
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-surface text-brand-ink">
                            <Icon name="book" size={19} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[15px] font-bold leading-snug text-ink">{subjects.length ? t.subjects : t.askSubjects}</span>
                            <span className="block truncate text-[14px] leading-snug text-ink-2">
                              {subjects.length ? subjects.map((id) => interestLabel(id, lang)).join(', ') : t.askSubjectsText}
                            </span>
                          </span>
                          <Icon name={subjects.length ? 'pencil' : 'chevron-right'} size={18} className="shrink-0 text-ink-3" />
                        </button>
                      </li>
                    )}
                    <AnimatePresence initial={false} mode="popLayout">
                      {rest.slice(0, NEXT).map((event, index) => (
                        <motion.li
                          key={event.id}
                          layout
                          exit={{ opacity: 0, x: 40 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                          // На телефоне хватает трёх: место отправленного сразу занимает следующее.
                          className={`flex min-w-0 flex-col max-sm:pb-2 sm:flex-row sm:items-center sm:gap-3 sm:pr-2 ${index > 2 ? 'max-sm:hidden' : ''}`}
                        >
                          <div className="min-w-0 flex-1">
                            <EventMini event={event} lang={lang} flat note={classes.length ? fitsText(fitting(event), classes, t) : undefined} />
                          </div>
                          {classes.length > 0 && (
                            // На телефоне кнопка стоит под названием, ровно от начала текста.
                            <Button variant="soft" size="sm" className="tap max-sm:ml-[88px] max-sm:self-start" aria-label={`${t.short}: ${event.title}`} onClick={() => recommend(event)}>
                              <Icon name="megaphone" size={17} />
                              {t.short}
                            </Button>
                          )}
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                </section>
              )}

              {recs.length > 0 && (
                <section>
                  <SectionHead title={t.recs} link={{ href: '/school', label: t.board }} />
                  <div className="rounded-[28px] bg-surface p-4 sm:p-5">
                    <RecommendationList
                      recs={recs}
                      limit={4}
                      onRemoved={(id) => {
                        // Рекомендацию убрали: событие снова ждёт решения.
                        const event = recs.find((rec) => rec.id === id)?.eventId;
                        setSent((list) => new Set([...list].filter((item) => item !== event)));
                        board.forget(id);
                      }}
                    />
                  </div>
                </section>
              )}

              {saved.length > 0 && (
                <section>
                  <SectionHead title={t.mine} sub={t.mineSub} link={saved.length > 4 ? { href: '/events?mine=1', label: saved.length } : undefined} />
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {saved.slice(0, 4).map((event) => (
                      <EventMini key={event.id} event={event} lang={lang} />
                    ))}
                  </div>
                </section>
              )}
            </div>

            <aside className="space-y-4 lg:sticky lg:top-[92px]">
              {fits.length > 0 && (
                <div className="hidden lg:block">
                  <DeadlineCalendar events={fits} timeline={false} />
                </div>
              )}
              <QuickTiles
                items={[
                  { href: '/archive', label: t.archive, icon: 'folder' },
                  { href: '/events/new', label: t.propose, icon: 'plus' },
                ]}
              />
            </aside>
          </div>
        </>
      )}

      {asked && (
        <RecommendSheet
          key={asked.id}
          event={asked}
          classes={board.classes ?? undefined}
          open={asking}
          onClose={() => setAsking(false)}
          onSent={() => {
            setSent((list) => new Set([...list, asked.id]));
            void board.reload();
          }}
        />
      )}
      {round > 0 && <SubjectsSheet key={round} open={choosing} onClose={() => setChoosing(false)} />}
      {active && <SchoolInviteSheet school={mine} onChange={() => void reloadSchool()} open={inviting} onClose={() => setInviting(false)} />}
    </div>
  );
}

/** «Подходит: 9 А, 10 Б». Классов много: только параллели. */
function fitsText(fits: ClassSummary[], all: ClassSummary[], t: T): string {
  if (fits.length === all.length && all.length > 1) return t.fitsAll;
  const names = fits.length <= 5 ? fits.map((row) => classLabel(row.grade, row.classLetter)) : fits.map((row) => String(row.grade ?? ''));
  return t.fits([...new Set(names)].filter(Boolean).join(', '));
}

/* ------------------------------------------------------------------ */
/*  Главная карточка                                                   */
/* ------------------------------------------------------------------ */

function Nearest({ event, caption, fits, classes, lang, t, onRecommend }: { event: SchoolEvent; caption: string; fits: ClassSummary[]; classes: ClassSummary[]; lang: Language; t: T; onRecommend: () => void }) {
  const meta = [event.organizer, event.online ? null : event.location, gradesLabel(event.grades, lang === 'en' ? 'gr.' : lang === 'kk' ? 'сын' : 'кл')].filter(Boolean).join(' · ');
  return (
    <section className="grid h-full overflow-hidden rounded-[28px] bg-surface sm:grid-cols-[1fr_42%]">
      <div className="flex min-w-0 flex-col p-5 sm:p-8">
        <DaysCaption deadline={event.registrationDeadline}>{caption}</DaysCaption>
        <BigDays deadline={event.registrationDeadline} lang={lang} />
        <h2 className="mt-6">
          <Link
            href={`/events/${event.id}`}
            className="block rounded-[10px] text-[20px] font-extrabold leading-[1.22] tracking-[-0.02em] text-ink outline-none hover:text-brand-ink focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-4 focus-visible:ring-offset-surface sm:text-[22px]"
          >
            {glue(event.title)}
          </Link>
        </h2>
        <p className="mt-1.5 text-[15px] leading-snug text-ink-2">{meta}</p>
        <p className="mt-3 flex items-start gap-2 text-[15px] leading-snug text-ink-2">
          <Icon name="users" size={19} className="mt-px shrink-0 text-brand-ink" />
          <span>
            <span className="font-bold text-ink">{fitsText(fits, classes, t)}</span>
            {', '}
            <span className="whitespace-nowrap">{t.students(fits.reduce((sum, row) => sum + row.students, 0))}</span>
          </span>
        </p>
        <div className="mt-auto grid gap-2.5 pt-6 sm:w-fit">
          <Button size="lg" onClick={onRecommend}>
            <Icon name="megaphone" size={19} />
            {t.recommend}
          </Button>
          <ButtonLink href={`/events/${event.id}`} size="lg" variant="secondary">
            {t.open}
          </ButtonLink>
        </div>
      </div>
      <Link href={`/events/${event.id}`} tabIndex={-1} aria-hidden className="aj-card order-first block p-2.5 pb-0 hover:!translate-y-0 hover:!shadow-none sm:order-none sm:p-3 sm:pl-0">
        <EventCover event={event} className="h-44 rounded-[20px] sm:h-full" />
      </Link>
    </section>
  );
}

/** Вместо события следующий шаг: подключить школу, пригласить учеников. */
function Step({ shot, title, text, children }: { shot: CityShot; title: string; text: string; children: ReactNode }) {
  return (
    <section className="grid h-full overflow-hidden rounded-[28px] bg-surface sm:grid-cols-[1fr_42%]">
      <div className="flex min-w-0 flex-col items-start justify-center p-5 sm:p-8">
        <h2 className="max-w-[18ch] text-balance font-display text-[28px] font-extrabold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[34px]">{title}</h2>
        <p className="mt-3 max-w-[52ch] text-pretty text-[15px] leading-relaxed text-ink-2">{text}</p>
        <div className="mt-6 flex max-sm:w-full max-sm:*:grow">{children}</div>
      </div>
      <div className="order-first p-2.5 pb-0 sm:order-none sm:p-3 sm:pl-0">
        <CityArt shot={shot} sizes="(min-width: 1024px) 380px, 92vw" className="h-44 rounded-[20px] sm:h-full sm:min-h-[260px]" />
      </div>
    </section>
  );
}

function SchoolCard({ school, classes, t, onInvite }: { school: MySchool; classes: ClassSummary[]; t: T; onInvite: () => void }) {
  const sum = (pick: (row: ClassSummary) => number) => classes.reduce((total, row) => total + pick(row), 0);
  const figures = [
    [school.students, t.figures.students],
    [sum((row) => row.withSaves), t.figures.saved],
    [sum((row) => row.applied), t.figures.applied],
  ] as const;
  return (
    <section className="relative isolate flex min-h-[270px] flex-col justify-between gap-8 overflow-hidden rounded-[28px] p-5 text-white sm:p-6">
      <CityBackdrop />
      <div>
        <h2 className="text-balance text-[26px] font-extrabold leading-[1.08] tracking-[-0.03em] [overflow-wrap:anywhere]">{school.name}</h2>
        {school.city && <p className="mt-1.5 text-[15px] font-medium text-white/88">{school.city}</p>}
      </div>
      <div>
        {classes.length > 0 && (
          <dl className="mb-5 grid grid-cols-3 gap-3">
            {figures.map(([value, label]) => (
              <div key={label} className="flex min-w-0 flex-col-reverse justify-end">
                <dt className="mt-1 text-[14px] font-medium leading-tight text-white/88">{label}</dt>
                <dd className="text-[38px] font-extrabold leading-none tracking-[-0.03em]">
                  <RollingNumber value={value} />
                </dd>
              </div>
            ))}
          </dl>
        )}
        <div className="flex flex-wrap gap-2.5 *:grow">
          <ButtonLink href="/school" size="lg" className={`${HERO_SOLID} max-sm:!px-4`}>
            {t.school}
          </ButtonLink>
          {classes.length > 0 && (
            <Button size="lg" className={`${HERO_GLASS} max-sm:!px-4`} onClick={onInvite}>
              <Icon name="userPlus" size={19} />
              {t.inviteMore}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

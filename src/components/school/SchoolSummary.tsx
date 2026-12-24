'use client';

/**
 * Сводка для учителей и завуча: классы и рекомендации школы.
 *
 * По классам видно, сколько учеников подключилось, сколько сохранили события
 * и сколько подали заявку. Имён учеников здесь нет: школе достаточно чисел.
 * Обе полосы читаются одинаково: светлая часть «сохранили», яркая «подали».
 *
 * Щит у класса показывает согласия родителей. Если бумажные согласия уже
 * собраны, владелец нажимает на него и отмечает весь класс.
 */

import { AnimatePresence } from 'framer-motion';
import { useCallback, useEffect, useState, type Ref } from 'react';
import { DaysChip } from '@/components/EventCard';
import { EventCover } from '@/components/EventCover';
import { Icon } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { motion } from '@/components/motion';
import { Button, ButtonLink, IconButton, Skeleton } from '@/components/ui';
import { confirmAction } from '@/components/ui/Confirm';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { toast } from '@/components/ui/Toast';
import { daysLeftUntil, formatEventDate, kkUntil } from '@/lib/events';
import { useLang, type Dict } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { pluralEn, pluralRu } from '@/lib/plural';
import { audienceLabel, classLabel, describeSchoolError } from '@/lib/schools';
import { usePublishedEvents } from '@/lib/supabase/events';
import {
  fetchSchoolRecommendations,
  fetchSchoolSummary,
  markClassConsent,
  removeRecommendation,
  type ClassSummary,
  type SchoolRecommendation,
} from '@/lib/supabase/schools';

const TEXT: Dict<{
  classes: string;
  saved: string;
  applied: string;
  joined: string;
  students: (n: number) => string;
  funnel: (saved: number, applied: number) => string;
  consents: (done: number, total: number) => string;
  consentHow: string;
  consentOwner: string;
  consentAll: string;
  consentLabel: (done: number, total: number) => string;
  markTitle: (cls: string) => string;
  markText: (n: number) => string;
  mark: string;
  marked: (n: number) => string;
  showAll: (n: number) => string;
  noClasses: string;
  noClassesText: string;
  recs: string;
  recsHow: string;
  pick: string;
  until: (date: string) => string;
  over: string;
  funnelOf: (total: number, saved: number, applied: number) => string;
  remove: string;
  removeTitle: string;
  removeText: string;
  removed: string;
}> = {
  ru: {
    classes: 'Классы',
    saved: 'сохранили события',
    applied: 'подали заявку',
    joined: 'пришли за неделю',
    students: (n) => `${n} ${pluralRu(n, 'ученик', 'ученика', 'учеников')}`,
    funnel: (saved, applied) => `Сохранили ${saved}, подали ${applied}`,
    consents: (done, total) => `Согласия родителей: ${done} из ${total}.`,
    consentHow: 'Ученики сами отправляют родителям ссылку с «Моего пути».',
    consentOwner: 'Если бумажные согласия уже собраны, нажмите на щит у класса.',
    consentAll: 'Согласия родителей собраны у всех.',
    consentLabel: (done, total) => `Согласия родителей: ${done} из ${total}`,
    markTitle: (cls) => `Согласия ${cls} собраны на бумаге?`,
    markText: (n) => `Отметим ${n} ${pluralRu(n, 'ученика', 'учеников', 'учеников')}, у которых согласия ещё нет.`,
    mark: 'Отметить',
    marked: (n) => `Отмечено согласий: ${n}`,
    showAll: (n) => `Показать все классы: ${n}`,
    noClasses: 'Пока никто не подключился',
    noClassesText: 'Отправьте ссылку в чаты классов или покажите QR-код на уроке. Ученики сами выберут класс, и здесь появятся числа.',
    recs: 'Рекомендации школы',
    recsHow: 'Откройте событие и нажмите «Рекомендовать классу». Ученики увидят его наверху «Моего пути» с вашим именем.',
    pick: 'Выбрать в афише',
    until: (date) => `до ${date}`,
    over: 'приём заявок закончился',
    funnelOf: (total, saved, applied) => `Из ${total} сохранили ${saved}, подали ${applied}`,
    remove: 'Убрать рекомендацию',
    removeTitle: 'Убрать рекомендацию?',
    removeText: 'Она пропадёт с «Моего пути» у учеников. Сохранённые события и заявки останутся.',
    removed: 'Рекомендация убрана',
  },
  kk: {
    classes: 'Сыныптар',
    saved: 'іс-шара сақтады',
    applied: 'өтінім берді',
    joined: 'апта ішінде қосылды',
    students: (n) => `${n} оқушы`,
    funnel: (saved, applied) => `Сақтаған ${saved}, өтінім ${applied}`,
    consents: (done, total) => `Ата-ана келісімі: ${total} оқушының ${done}.`,
    consentHow: 'Оқушылар ата-анасына сілтемені «Менің жолымнан» өздері жібереді.',
    consentOwner: 'Қағаз келісімдер жиналған болса, сыныптың қалқанын басыңыз.',
    consentAll: 'Ата-ана келісімі барлығынан жиналды.',
    consentLabel: (done, total) => `Ата-ана келісімі: ${done} / ${total}`,
    markTitle: (cls) => `${cls}: қағаз келісімдер жиналды ма?`,
    markText: (n) => `Келісімі жоқ ${n} оқушыны белгілейміз.`,
    mark: 'Белгілеу',
    marked: (n) => `Белгіленген келісім: ${n}`,
    showAll: (n) => `Барлық сыныпты көрсету: ${n}`,
    noClasses: 'Әзірге ешкім қосылған жоқ',
    noClassesText: 'Сілтемені сынып чаттарына жіберіңіз немесе QR-кодты сабақта көрсетіңіз. Оқушылар сыныбын өздері таңдайды, сандар осында шығады.',
    recs: 'Мектеп ұсыныстары',
    recsHow: 'Іс-шараны ашып, «Сыныпқа ұсыну» батырмасын басыңыз. Оқушылар оны «Менің жолымның» басында сіздің атыңызбен көреді.',
    pick: 'Афишадан таңдау',
    until: (date) => kkUntil(date),
    over: 'өтінім қабылдау аяқталды',
    funnelOf: (total, saved, applied) => `${total} оқушыдан ${saved} сақтады, ${applied} өтінім берді`,
    remove: 'Ұсынысты алып тастау',
    removeTitle: 'Ұсынысты алып тастау керек пе?',
    removeText: 'Ол оқушылардың «Менің жолымынан» жоғалады. Сақталған іс-шаралар мен өтінімдер қалады.',
    removed: 'Ұсыныс алынды',
  },
  en: {
    classes: 'Classes',
    saved: 'saved events',
    applied: 'applied',
    joined: 'joined this week',
    students: (n) => `${n} ${pluralEn(n, 'student', 'students')}`,
    funnel: (saved, applied) => `${saved} saved, ${applied} applied`,
    consents: (done, total) => `Parent consents: ${done} of ${total}.`,
    consentHow: 'Students send the link to their parents from “My path”.',
    consentOwner: 'If you already have paper consents, tap the shield next to the class.',
    consentAll: 'Everyone has a parent consent.',
    consentLabel: (done, total) => `Parent consents: ${done} of ${total}`,
    markTitle: (cls) => `Paper consents for ${cls} collected?`,
    markText: (n) => `We will mark ${n} ${pluralEn(n, 'student', 'students')} who do not have one yet.`,
    mark: 'Mark',
    marked: (n) => `Consents marked: ${n}`,
    showAll: (n) => `Show all ${n} classes`,
    noClasses: 'No one has joined yet',
    noClassesText: 'Send the link to class chats or show the QR code in class. Students pick their class themselves, and the numbers appear here.',
    recs: 'School recommendations',
    recsHow: 'Open an event and press “Recommend to a class”. Students will see it at the top of “My path” with your name.',
    pick: 'Choose an event',
    until: (date) => `by ${date}`,
    over: 'applications are closed',
    funnelOf: (total, saved, applied) => `${saved} of ${total} saved, ${applied} applied`,
    remove: 'Remove the recommendation',
    removeTitle: 'Remove this recommendation?',
    removeText: 'It will disappear from students’ “My path”. Saved events and applications stay.',
    removed: 'Recommendation removed',
  },
};

/** Сколько классов видно сразу: в большой школе их тридцать. */
const FIRST = 8;

const heading = 'text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink';

export function SchoolSummary({ owner = false, className = '' }: { owner?: boolean; className?: string }) {
  const [classes, setClasses] = useState<ClassSummary[] | null | undefined>(undefined);
  const [recs, setRecs] = useState<SchoolRecommendation[] | null | undefined>(undefined);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([fetchSchoolSummary(), fetchSchoolRecommendations()]).then(([summary, list]) => {
      if (cancelled) return;
      setClasses(summary);
      setRecs(list);
    });
    return () => {
      cancelled = true;
    };
  }, [tick]);
  const reload = useCallback(() => setTick((value) => value + 1), []);

  return (
    <div className={`min-w-0 space-y-4 ${className}`}>
      {classes === null || recs === null ? (
        <LoadFailed
          onRetry={() => {
            setClasses(undefined);
            setRecs(undefined);
            reload();
          }}
        />
      ) : !classes || !recs ? (
        <>
          <Skeleton className="h-[420px] rounded-[28px]" />
          <Skeleton className="h-52 rounded-[28px]" />
        </>
      ) : (
        <>
          <Classes classes={classes} owner={owner} onChange={reload} />
          <Recommendations recs={recs} onRemoved={(id) => setRecs((list) => list?.filter((rec) => rec.id !== id))} />
        </>
      )}
    </div>
  );
}

/** Доли от класса: светлая полоса «сохранили», поверх неё яркая «подали». */
function Funnel({ total, saved, applied }: { total: number; saved: number; applied: number }) {
  const width = (n: number) => `${total && n ? Math.max(4, Math.min(100, (n / total) * 100)) : 0}%`;
  return (
    <span aria-hidden className="relative block h-2 overflow-hidden rounded-full bg-surface-2">
      <span className="aj-bar absolute inset-y-0 left-0 rounded-full bg-[color-mix(in_oklab,var(--brand)_38%,var(--surface-2))]" style={{ width: width(saved) }} />
      <span className="aj-bar absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: width(applied) }} />
    </span>
  );
}

function Classes({ classes, owner, onChange }: { classes: ClassSummary[]; owner: boolean; onChange: () => void }) {
  const lang = useLang();
  const t = TEXT[lang];
  const [everyone, setEveryone] = useState(false);
  const [marking, setMarking] = useState<string | null>(null);

  if (classes.length === 0) {
    return (
      <section className="rounded-[28px] bg-surface p-5 sm:p-6">
        <h2 className={heading}>{t.classes}</h2>
        <p className="mt-3 text-[15px] font-bold text-ink">{t.noClasses}</p>
        <p className="mt-1 max-w-prose text-pretty text-[15px] leading-snug text-ink-2">{t.noClassesText}</p>
      </section>
    );
  }

  const sum = (pick: (row: ClassSummary) => number) => classes.reduce((total, row) => total + pick(row), 0);
  const students = sum((row) => row.students);
  const consented = sum((row) => row.consented);
  const figures: [number, string][] = [
    [sum((row) => row.withSaves), t.saved],
    [sum((row) => row.applied), t.applied],
    [sum((row) => row.joinedWeek), t.joined],
  ];
  const shown = everyone || classes.length <= FIRST + 1 ? classes : classes.slice(0, FIRST);

  async function mark(row: ClassSummary, key: string) {
    const label = classLabel(row.grade, row.classLetter);
    if (!(await confirmAction({ title: t.markTitle(label), text: t.markText(row.students - row.consented), confirm: t.mark, tone: 'primary', icon: 'shieldCheck' }))) return;
    setMarking(key);
    const result = await markClassConsent(row.grade!, row.classLetter);
    setMarking(null);
    if (!result.ok) {
      toast.error(describeSchoolError(result.error, lang));
      return;
    }
    toast(t.marked(result.marked), { icon: 'shieldCheck' });
    onChange();
  }

  return (
    <section className="rounded-[28px] bg-surface p-5 sm:p-6">
      <h2 className={heading}>{t.classes}</h2>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        {figures.map(([value, label]) => (
          <div key={label} className="flex min-w-0 flex-col-reverse justify-end">
            <dt className="mt-1 text-pretty text-[13.5px] leading-tight text-ink-3">{label}</dt>
            <dd className="text-[30px] font-extrabold leading-none tracking-[-0.03em] text-ink sm:text-[38px]">
              <RollingNumber value={value} className="!proportional-nums" />
            </dd>
          </div>
        ))}
      </dl>

      <ul className="mt-5 space-y-1">
        {shown.map((row, index) => {
          const key = `${row.grade}-${row.classLetter ?? ''}`;
          const label = classLabel(row.grade, row.classLetter);
          const missing = row.students - row.consented;
          const canMark = owner && missing > 0 && row.grade != null;
          const chip = (
            <>
              <Icon name={missing === 0 ? 'shieldCheck' : 'shield'} size={17} />
              {missing === 0 ? row.students : `${row.consented}/${row.students}`}
            </>
          );
          return (
            // На телефоне щит стоит в первой строке, и полоса идёт во всю ширину.
            <li
              key={key}
              className="aj-rise grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-2 sm:grid-cols-[52px_minmax(0,1fr)_104px] sm:gap-x-4 sm:gap-y-0"
              style={{ '--i': Math.min(index, 8) } as React.CSSProperties}
            >
              <span className="row-span-2 grid h-13 w-13 place-items-center rounded-[16px] bg-surface-2 text-[17px] font-extrabold text-ink">{label || '?'}</span>
              <span className="flex min-w-0 items-baseline justify-between gap-3">
                <span className="text-[15px] font-bold leading-snug text-ink">{t.students(row.students)}</span>
                <span className="text-[13.5px] leading-snug text-ink-3 max-sm:hidden">{t.funnel(row.withSaves, row.applied)}</span>
              </span>
              <span className="justify-self-end sm:row-span-2">
                {canMark ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={marking === key}
                    aria-label={`${label}. ${t.consentLabel(row.consented, row.students)}. ${t.mark}`}
                    onClick={() => void mark(row, key)}
                    className="tap !min-h-8 !gap-1.5 !rounded-full !px-3 !text-[13.5px] tabular-nums"
                  >
                    {chip}
                  </Button>
                ) : (
                  <span
                    className={`inline-flex min-h-8 items-center gap-1.5 px-3 text-[13.5px] font-bold tabular-nums ${missing === 0 ? 'text-ok' : 'text-ink-3'}`}
                    role="img"
                    aria-label={t.consentLabel(row.consented, row.students)}
                  >
                    {chip}
                  </span>
                )}
              </span>
              <span className="col-start-2 max-sm:col-span-2 sm:mt-1">
                <Funnel total={row.students} saved={row.withSaves} applied={row.applied} />
                <span className="mt-1.5 block text-[13.5px] leading-snug text-ink-3 sm:hidden">{t.funnel(row.withSaves, row.applied)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {shown.length < classes.length && (
        <Button variant="secondary" className="mt-3 w-full" onClick={() => setEveryone(true)}>
          {t.showAll(classes.length)}
        </Button>
      )}
      <p className="mt-4 flex items-start gap-2 text-pretty text-sm leading-snug text-ink-3">
        <Icon name={consented === students ? 'shieldCheck' : 'shield'} size={18} className={`mt-px shrink-0 ${consented === students ? 'text-ok' : ''}`} />
        <span>{consented === students ? t.consentAll : [t.consents(consented, students), t.consentHow, owner && t.consentOwner].filter(Boolean).join(' ')}</span>
      </p>
    </section>
  );
}

/** Строка исчезает на месте, соседние подтягиваются. */
function Leaving({ ref, children }: { ref?: Ref<HTMLLIElement>; children: React.ReactNode }) {
  return (
    <motion.li ref={ref} layout exit={{ opacity: 0, scale: 0.96 }} transition={{ type: 'spring', stiffness: 420, damping: 36 }} className="min-w-0">
      {children}
    </motion.li>
  );
}

function Recommendations({ recs, onRemoved }: { recs: SchoolRecommendation[]; onRemoved: (id: string) => void }) {
  const lang = useLang();
  const t = TEXT[lang];
  const events = usePublishedEvents();
  // Сначала те, куда ещё можно успеть, ближайший срок первым.
  const ordered = [...recs].sort((a, b) => {
    const [left, right] = [daysLeftUntil(a.registrationDeadline), daysLeftUntil(b.registrationDeadline)];
    if (left < 0 !== right < 0) return left < 0 ? 1 : -1;
    return left < 0 ? right - left : left - right;
  });

  async function remove(rec: SchoolRecommendation) {
    if (!(await confirmAction({ title: t.removeTitle, text: `${rec.title}. ${t.removeText}`, confirm: t.remove, tone: 'danger', icon: 'megaphone' }))) return;
    const result = await removeRecommendation(rec.id);
    if (!result.ok) {
      toast.error(describeSchoolError(result.error, lang));
      return;
    }
    onRemoved(rec.id);
    toast(t.removed);
  }

  return (
    <section className="rounded-[28px] bg-surface p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className={heading}>{t.recs}</h2>
          <p className="mt-1.5 max-w-[52ch] text-pretty text-[15px] leading-snug text-ink-3">{t.recsHow}</p>
        </div>
        <ButtonLink href="/events" variant="soft" className="shrink-0 whitespace-nowrap">
          {t.pick}
          <Icon name="chevron-right" size={18} />
        </ButtonLink>
      </div>
      {ordered.length > 0 && (
        <ul className="mt-4 space-y-2">
          <AnimatePresence initial={false} mode="popLayout">
            {ordered.map((rec) => {
              const left = daysLeftUntil(rec.registrationDeadline);
              const event = events?.find((item) => item.id === rec.eventId) ?? { id: rec.eventId, title: rec.title };
              return (
                <Leaving key={rec.id}>
                  <div className="relative -mx-2 rounded-[20px] p-2 hover:bg-surface-2/60">
                    <Link
                      href={`/events/${rec.eventId}`}
                      data-press
                      className="group grid grid-cols-[68px_minmax(0,1fr)] items-start gap-x-3 rounded-[16px] outline-none [--press:.99] focus-visible:ring-2 focus-visible:ring-brand sm:grid-cols-[92px_minmax(0,1fr)] sm:gap-x-4"
                    >
                      <EventCover event={event} className={`h-14 rounded-[14px] sm:row-span-2 sm:h-[72px] ${left < 0 ? 'opacity-55 grayscale' : ''}`} />
                      <span className="min-w-0 pr-11">
                        <span className="line-clamp-2 text-[15px] font-bold leading-[1.25] text-ink group-hover:text-brand-ink">{rec.title}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] leading-snug text-ink-3">
                          <span>{[audienceLabel(rec.grade, rec.classLetter, lang), left < 0 ? t.over : t.until(formatEventDate(rec.registrationDeadline, lang))].join(', ')}</span>
                          <DaysChip days={left} lang={lang} />
                        </span>
                      </span>
                      <span className="mt-2.5 min-w-0 max-sm:col-span-2 sm:mt-2">
                        <span className="block max-w-md">
                          <Funnel total={rec.targeted} saved={rec.saved} applied={rec.applied} />
                        </span>
                        <span className="mt-1.5 block text-[13.5px] leading-snug text-ink-2">{t.funnelOf(rec.targeted, rec.saved, rec.applied)}</span>
                        {(rec.note || rec.teacherName) && (
                          <span className="mt-0.5 block text-pretty text-[13.5px] leading-snug text-ink-3">{[rec.teacherName, rec.note && `«${rec.note}»`].filter(Boolean).join(': ')}</span>
                        )}
                      </span>
                    </Link>
                    <IconButton
                      icon="close"
                      iconSize={18}
                      label={`${t.remove}: ${rec.title}`}
                      data-tip={t.remove}
                      data-tip-align="end"
                      tone="danger"
                      className="!absolute right-0 top-0"
                      onClick={() => void remove(rec)}
                    />
                  </div>
                </Leaving>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}

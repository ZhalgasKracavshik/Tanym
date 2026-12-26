'use client';

/**
 * Первый экран лендинга: город у моря и ближайшие сроки.
 *
 * Город и карточки работают вместе, как карта со списком. Над зданиями видно,
 * сколько в каждом районе открытых событий. Листнули карточку — камера летит к
 * зданию этого события; нажали на здание — в ленте остались события района.
 *
 * Данные только настоящие: афиша пуста, не загрузилась или под класс ничего
 * нет — у каждого случая свой честный экран.
 */

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from 'react';
import type { CityView } from '@/app/[lang]/city/scene';
import { CityArt } from '@/components/city/CityArt';
import { FACE, LiveCity } from '@/components/city/LiveCity';
import { Wave } from '@/components/city/Wave';
import { Icon } from '@/components/Icon';
import { useLoadFailedText } from '@/components/LoadFailed';
import { Reveal } from '@/components/motion';
import { RemindButton } from '@/components/Remind';
import { Button, ButtonLink, IconButton, Skeleton } from '@/components/ui';
import { ChoiceMenu } from '@/components/ui/Menu';
import { Segmented } from '@/components/ui/Segmented';
import { SITE_ICONS } from '@/lib/city';
import { eventDistrict } from '@/lib/cityShot';
import { daysLeftUntil, eventStatus, formatShortDate, gradesLabel, kkUntil, type SchoolEvent } from '@/lib/events';
import { haptic } from '@/lib/haptics';
import type { Language } from '@/lib/i18n';
import { SPRING } from '@/lib/motion-config';
import Link from '@/lib/navigation';
import { smooth } from '@/lib/scroll';
import { usePublishedEventsState } from '@/lib/supabase/events';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { glue } from '@/lib/typo';
import type { Copy } from './text';

const GRADES = [7, 8, 9, 10, 11] as const;
const FULL_CITY = [3, 3, 3, 3, 3, 3, 3, 3];
const TOWER = 7;
/** Больше карточек в ленте не листают: дальше ведёт «Вся афиша». */
const DECK = 9;
/** С этой ширины текст стоит рядом с городом, уже — над ним (lg в вёрстке). */
const WIDE = 1024;

/** Пустой список классов в базе означает «для всех». */
const fitsGrade = (event: SchoolEvent, grade: number) => event.grades.length === 0 || event.grades.includes(grade as never);

/** Свободное место под город внутри первого экрана, в пикселях от его угла. */
interface Stage {
  /** Весь первый экран: такого же размера холст. */
  w: number;
  h: number;
  x: number;
  y: number;
  sw: number;
  sh: number;
}

function useStage(section: RefObject<HTMLElement | null>, stage: RefObject<HTMLElement | null>): Stage | null {
  const [box, setBox] = useState<Stage | null>(null);
  useEffect(() => {
    const outer = section.current;
    const inner = stage.current;
    if (!outer || !inner) return;
    const watcher = new ResizeObserver(() => {
      const a = outer.getBoundingClientRect();
      const b = inner.getBoundingClientRect();
      const next = { w: a.width, h: a.height, x: b.left - a.left, y: b.top - a.top, sw: b.width, sh: b.height };
      setBox((was) => (was && (Object.keys(next) as (keyof Stage)[]).every((key) => Math.abs(was[key] - next[key]) < 1) ? was : next));
    });
    watcher.observe(outer);
    watcher.observe(inner);
    return () => watcher.disconnect();
  }, [section, stage]);
  return box;
}

/**
 * Весь город стоит ровно там же, где на картинке под ним: подмена незаметна.
 * Числа для телефона повторяет вёрстка картинки: на 14 пикселей ниже середины,
 * высота 250vw, но не больше 3,902 высоты свободного места.
 */
function wholeView({ w, h, y, sh }: Stage): CityView {
  const base = { angle: 0.39, aim: [0, 1.65, 0] as [number, number, number], swing: 0.12 };
  if (w < WIDE) return { ...base, incline: 0.72, unit: Math.min(w * 0.02691, sh * 0.042), place: [0.5, (y + sh / 2 + 14) / h], pinTop: y + 2 };
  // Картинка 1600×900 растянута на весь экран, object-position 40% 50%.
  const s = Math.max(w / 1600, h / 900);
  return { ...base, incline: 0.6, unit: s * 26.06, place: [(s * 1003 - (s * 1600 - w) * 0.4) / w, (s * 465 - (s * 900 - h) * 0.5) / h] };
}

function siteView({ w, h, x, y, sw, sh }: Stage, site: number, turn: number): CityView {
  return {
    site,
    angle: FACE[site] + turn,
    incline: 0.5,
    fit: [sw * 0.94, sh * 0.94],
    place: [(x + sw / 2) / w, (y + sh / 2) / h],
    swing: 0.14,
  };
}

export function Hero({ t, lang }: { t: Copy; lang: Language }) {
  const { events, error: failed, retry } = usePublishedEventsState();
  const { profile } = useSchoolAuth();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const box = useStage(section, stage);

  // Только то, куда ещё можно успеть, ближайшие сроки первыми.
  const upcoming = useMemo(
    () =>
      (events ?? [])
        .filter((event) => ['open', 'closing-soon'].includes(eventStatus(event)))
        .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline)),
    [events],
  );

  // «Любой класс» — тоже выбор: класс ученика подставляется, только пока он ничего не нажимал.
  const own = profile?.role === 'student' && profile.grade && profile.grade >= 7 ? profile.grade : null;
  const [chosen, setChosen] = useState<number | null | undefined>(undefined);
  const grade = chosen === undefined ? own : chosen;
  const [district, setDistrict] = useState<number | null>(null);
  /** Без живого города подпись у здания показывала бы на пустое место. */
  const [live, setLive] = useState(false);
  /** Карточка, к зданию которой летит камера. */
  const [lead, setLead] = useState<number | null>(null);

  const suited = useMemo(() => (grade ? upcoming.filter((event) => fitsGrade(event, grade)) : upcoming), [upcoming, grade]);
  const counts = useMemo(() => t.subjects.map((_, site) => suited.filter((event) => eventDistrict(event) === site).length), [suited, t]);
  const shown = district === null ? suited : suited.filter((event) => eventDistrict(event) === district);
  const deck = shown.slice(0, DECK);

  const site = district ?? (lead !== null && deck[lead] ? eventDistrict(deck[lead]) : null);
  // Соседние карточки одного района: камера чуть обходит здание, видно, что она ответила.
  const turn = lead === null ? 0 : lead % 2 ? 0.2 : -0.12;

  const choose = (next: number | null) => {
    setDistrict(next);
    setLead(null);
  };
  const pick = (next: number) => {
    haptic();
    choose(next < 0 || next === TOWER || next === district ? null : next);
  };
  const changeGrade = (value: string) => {
    setChosen(value === 'all' ? null : Number(value));
    setLead(null);
  };

  return (
    <>
      <section ref={section} className="relative isolate overflow-hidden bg-sea">
        <div className="absolute inset-0 -z-10">
          <CityArt shot="hero" priority className="absolute inset-0 max-lg:hidden" imgClassName="object-[40%_50%]" />
          {box && (
            <LiveCity
              phone
              tiers={FULL_CITY}
              view={site === null ? wholeView(box) : siteView(box, site, turn)}
              pins={counts.map((count, i) => (count ? { icon: SITE_ICONS[i], label: t.subjects[i], count } : null))}
              onPick={pick}
              onLive={setLive}
            />
          )}
          {/* Дымка под текстом: тёмный заголовок читается на дневной воде. */}
          <span aria-hidden className="aj-haze pointer-events-none absolute inset-0" />
        </div>

        {/* Слой с текстом пропускает касания к городу, нажимаются только кнопки. */}
        <div className="pointer-events-none mx-auto max-w-[1360px] px-4 pb-[172px] pt-[72px] sm:px-6 lg:grid lg:min-h-[max(640px,min(94svh,880px))] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)] lg:gap-6 lg:pb-[226px] lg:pt-[clamp(76px,11svh,96px)]">
          <div className="*:pointer-events-auto lg:self-center">
            <Reveal immediate>
              <h1 className="w-fit font-display text-[clamp(34px,min(11vw,5.9svh),60px)] font-extrabold leading-[0.96] tracking-[-0.04em] text-ink md:text-[72px] lg:text-[clamp(44px,min(5.4vw,8.4svh),84px)]">
                {t.title.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </h1>
            </Reveal>
            <Reveal immediate index={1} className="max-lg:hidden">
              <p className="mt-5 max-w-[33ch] text-pretty text-[clamp(17px,2.3svh,20px)] font-medium leading-relaxed text-ink">{t.lead}</p>
            </Reveal>
            <Reveal immediate index={2} className="mt-7 flex w-fit flex-wrap items-center gap-3 max-lg:hidden">
              <ButtonLink href="/events" size="lg" className="min-h-14 rounded-full px-7 text-[17px]">
                {t.ctaEvents}
                <Icon name="arrow-right" size={19} />
              </ButtonLink>
              <ButtonLink href="/school" variant="secondary" size="lg" className="min-h-14 rounded-full !bg-surface px-6 text-[17px] hover:!bg-surface-2">
                {t.ctaTeacher}
              </ButtonLink>
            </Reveal>
          </div>

          <div ref={stage} className="relative -mx-4 h-(--stage) [--stage:clamp(234px,calc(100svh-442px),85vw)] sm:-mx-6 md:[--stage:clamp(234px,calc(100svh-480px),66vw)] lg:mx-0 lg:h-auto">
            <CityArt
              shot="hero-m"
              priority
              sizes="150vw"
              className="absolute left-1/2 top-[calc(50%+14px)] !-z-20 aspect-[3/5] h-[min(250vw,calc(var(--stage)*3.902))] -translate-x-1/2 -translate-y-1/2 lg:hidden"
            />
            <AnimatePresence>
              {live && site !== null && (
                <motion.div
                  key={site}
                  initial={{ opacity: 0, y: 10, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.12 } }}
                  transition={{ ...SPRING, delay: 0.12 }}
                  className="absolute inset-x-0 bottom-1.5 flex justify-center lg:bottom-4"
                >
                  <span className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-raised py-1 pl-1.5 pr-1 text-[15px] font-bold text-ink shadow-[var(--shadow-2)]">
                    <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-brand-soft text-brand-ink">
                      <Icon name={SITE_ICONS[site]} size={18} />
                    </span>
                    {t.subjects[site]}
                    <IconButton icon="close" iconSize={17} label={t.wholeCity} tip={false} onClick={() => choose(null)} />
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
        <Wave />
      </section>

      <div className="relative z-10 mx-auto -mt-[164px] max-w-[1360px] px-4 sm:px-6 lg:-mt-[206px]">
        <Reveal immediate index={2}>
          <Filters
            t={t}
            loaded={events !== null}
            grade={grade}
            onGrade={changeGrade}
            total={suited.length}
            counts={counts}
            district={district}
            onDistrict={choose}
          />
        </Reveal>
        <Reveal immediate index={3}>
          {events === null ? (
            <DeckSkeleton />
          ) : failed ? (
            <LoadFailed t={t} retry={retry} />
          ) : deck.length ? (
            <Deck key={`${district}-${grade}`} events={deck} total={upcoming.length} t={t} lang={lang} onLead={setLead} />
          ) : (
            <Nothing t={t} any={upcoming.length > 0} onReset={() => { setChosen(null); choose(null); }} />
          )}
        </Reveal>

        {/* На телефоне текст и переходы стоят под карточками: сначала город и сроки. */}
        <div className="mt-5 lg:hidden">
          <p className="text-[16px] leading-relaxed text-ink-2">{t.lead}</p>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <ButtonLink href="/events" variant="soft" size="lg" className="!px-3">
              {t.allEvents}
            </ButtonLink>
            <ButtonLink href="/school" variant="secondary" size="lg" className="!bg-surface !px-3">
              {t.ctaTeacher}
            </ButtonLink>
          </div>
        </div>
        <p className="mt-5 text-pretty text-sm text-ink-3 lg:text-center">{t.trust}</p>
      </div>
    </>
  );
}

function Filters({
  t,
  loaded,
  grade,
  onGrade,
  total,
  counts,
  district,
  onDistrict,
}: {
  t: Copy;
  loaded: boolean;
  grade: number | null;
  onGrade: (value: string) => void;
  total: number;
  counts: number[];
  district: number | null;
  onDistrict: (site: number | null) => void;
}) {
  // Пустые районы в ряду не нужны, кроме выбранного: иначе он пропал бы под пальцем.
  const subjects = counts.flatMap((count, site) => (count || site === district ? [{ value: String(site), label: t.subjects[site], icon: SITE_ICONS[site], count }] : []));
  return (
    <div className="flex h-[52px] items-center gap-2">
      <ChoiceMenu
        label={t.gradeLabel}
        value={String(grade ?? 'all')}
        onChange={onGrade}
        options={[{ value: 'all', label: t.anyGrade }, ...GRADES.map((n) => ({ value: String(n), label: t.grade(n) }))]}
      >
        <button
          type="button"
          className={`inline-flex min-h-[52px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[18px] pl-4 pr-3 text-[15px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-brand ${
            grade ? 'bg-marker text-on-marker' : 'bg-surface text-ink'
          }`}
        >
          {grade ? t.grade(grade) : t.gradeLabel}
          <Icon name="chevron-down" size={17} strokeWidth={2.4} />
        </button>
      </ChoiceMenu>
      {loaded && subjects.length > 0 && (
        <div className="aj-fade min-w-0">
          <Segmented
            label={t.subjectLabel}
            value={district === null ? 'all' : String(district)}
            onChange={(value) => onDistrict(value === 'all' ? null : Number(value))}
            options={[{ value: 'all', label: t.all, count: total }, ...subjects]}
            className="!bg-surface"
          />
        </div>
      )}
    </div>
  );
}

/** Есть мышь: камера смотрит туда, куда навели, а не туда, докуда долистали. */
const hovers = () => window.matchMedia('(hover: hover)').matches;

/** Лента сроков. На телефоне карточка по одной, на планшете две с краем третьей, на широком экране три. */
function Deck({ events, total, t, lang, onLead }: { events: SchoolEvent[]; total: number; t: Copy; lang: Language; onLead: (index: number | null) => void }) {
  const rail = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const [edge, setEdge] = useState<{ start: boolean; end: boolean }>({ start: true, end: false });
  const at = useRef(0);

  /** Камера летит, когда выбор устоялся: быстрый пролёт мимо пяти карточек её не дёргает. */
  const lead = (index: number | null, wait: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => onLead(index), wait);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onScroll = () => {
    const node = rail.current;
    if (!node) return;
    const start = node.scrollLeft < 8;
    const end = node.scrollLeft > node.scrollWidth - node.clientWidth - 8;
    if (start !== edge.start || end !== edge.end) setEdge({ start, end });
    if (hovers()) return;
    // Листают пальцем: ведёт карточка слева, а к концу ленты та, что справа, иначе до последних очередь не дойдёт.
    const cards = [...node.children] as HTMLElement[];
    const first = cards[0].offsetLeft + cards[0].offsetWidth / 2;
    const along = node.scrollLeft / Math.max(1, node.scrollWidth - node.clientWidth);
    const middle = node.scrollLeft + first + (node.clientWidth - first * 2) * along;
    const index = cards.reduce((best, card, i) => (Math.abs(card.offsetLeft + card.offsetWidth / 2 - middle) < Math.abs(cards[best].offsetLeft + cards[best].offsetWidth / 2 - middle) ? i : best), 0);
    if (index === at.current) return;
    at.current = index;
    lead(index < events.length ? index : null, 90);
  };
  const measure = useEffectEvent(onScroll);
  useEffect(() => measure(), []);

  const page = (side: number) => rail.current?.scrollBy({ left: side * rail.current.clientWidth, behavior: smooth() });
  /** Мышь и клавиатура: камера смотрит на здание той карточки, которую рассматривают. */
  const watch = (index: number | null) => {
    if (hovers()) lead(index, index === null ? 700 : 160);
  };

  return (
    <div className="relative">
      <div
        ref={rail}
        onScroll={onScroll}
        onPointerLeave={() => watch(null)}
        role="group"
        aria-label={t.deck}
        className="aj-deck -mx-4 -mb-9 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-12 pt-3 sm:-mx-6 sm:scroll-px-6 sm:px-6 md:gap-6 md:pt-4"
      >
        {events.map((event, index) => (
          <DeckCard key={event.id} event={event} index={index} t={t} lang={lang} onWatch={() => watch(index)} />
        ))}
        <Link
          href="/events"
          data-press
          className={`${CARD} aj-card relative isolate justify-end overflow-hidden text-white`}
        >
          <CityArt shot="wide" sizes="420px" className="absolute inset-0 -z-20" imgClassName="aj-zoom" />
          <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(3_38_52/.1),rgb(3_38_52/.82)_75%)]" />
          <span className="flex items-end gap-3">
            <span className="min-w-0 flex-1">
              <span className="block text-[21px] font-extrabold tracking-[-0.02em]">{t.allEvents}</span>
              <span className="mt-0.5 block text-[14.5px] text-white/90">{t.allEventsText(total)}</span>
            </span>
            <Icon name="arrow-right" size={22} className="mb-1 shrink-0" />
          </span>
        </Link>
      </div>
      {!(edge.start && edge.end) && (
        <div className="absolute -top-[52px] right-0 flex gap-2 max-md:hidden">
          <IconButton icon="arrow-left" label={t.prev} tone="surface" size={52} disabled={edge.start} onClick={() => page(-1)} />
          <IconButton icon="arrow-right" label={t.next} tone="surface" size={52} disabled={edge.end} onClick={() => page(1)} data-tip-align="end" />
        </div>
      )}
    </div>
  );
}

const CARD =
  'flex w-[calc(100vw-56px)] max-w-[420px] shrink-0 snap-center flex-col rounded-[26px] bg-surface p-4 shadow-[var(--shadow-2)] outline-none focus-visible:ring-2 focus-visible:ring-brand sm:snap-start md:w-[calc((100%-24px)/2.12)] md:max-w-none md:p-5 xl:w-[calc((100%-48px)/3)]';

function DeckCard({ event, index, t, lang, onWatch }: { event: SchoolEvent; index: number; t: Copy; lang: Language; onWatch: () => void }) {
  const days = daysLeftUntil(event.registrationDeadline);
  const hot = days <= 3;
  const date = formatShortDate(event.registrationDeadline, lang);
  // По-казахски месяц всегда полным словом: со словом «өтінім» строка не поместилась бы.
  const facts = [lang === 'kk' ? kkUntil(date) : t.until(date), gradesLabel(event.grades, t.gradeUnit)].filter(Boolean);
  return (
    // Появляется масштабом от левого края: лента прилипает к нему, и от сдвига края она прыгала бы при загрузке.
    <article className={`${CARD} aj-card aj-pop relative justify-between gap-3.5 sm:origin-left`} style={{ ['--i' as string]: Math.min(index, 3) }} onPointerEnter={onWatch} onFocus={onWatch}>
      <div className="flex gap-3.5 md:gap-5">
        <p className={`w-[60px] shrink-0 text-center md:w-[76px] ${hot ? 'text-hot' : 'text-ink'}`}>
          {days > 0 ? (
            <>
              <span className="block font-display text-[42px] font-extrabold leading-[0.9] tracking-[-0.05em] md:text-[58px]">{days}</span>
              <span className={`mt-1.5 block text-[13.5px] font-bold md:text-[15px] ${hot ? '' : 'text-ink-2'}`}>{t.days(days)}</span>
            </>
          ) : (
            <>
              <Icon name="clock" size={38} strokeWidth={2.2} className="mx-auto" />
              <span className="mt-1.5 block text-[13.5px] font-bold">{t.today}</span>
            </>
          )}
        </p>
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-bold leading-[1.28] tracking-[-0.01em] text-ink md:min-h-[2.6em] md:text-[18px]">
            <Link
              href={`/events/${event.id}`}
              className="line-clamp-2 outline-none after:absolute after:inset-0 after:z-[1] after:rounded-[26px] focus-visible:after:ring-2 focus-visible:after:ring-brand"
            >
              {glue(event.title)}
            </Link>
          </h3>
          <p className="mt-1.5 truncate text-[13.5px] text-ink-2 md:text-[14.5px]">{facts.join(' · ')}</p>
        </div>
      </div>
      <div className="relative z-[2] flex gap-2">
        <RemindButton event={event} className="flex-1 whitespace-nowrap !px-3 md:!bg-brand-soft md:!text-brand-ink" />
        <ButtonLink href={`/events/${event.id}`} variant="secondary" className="flex-1 whitespace-nowrap !px-3">
          {t.details}
        </ButtonLink>
      </div>
    </article>
  );
}

function DeckSkeleton() {
  return (
    <div aria-hidden className="flex gap-3 overflow-hidden pt-3 md:gap-6 md:pt-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className={`${CARD} gap-3.5`}>
          <div className="flex gap-3.5">
            <Skeleton className="h-[62px] w-[60px] !rounded-2xl" />
            <div className="flex-1 space-y-2 pt-1">
              <Skeleton className="h-4 !rounded-full" />
              <Skeleton className="h-4 w-3/5 !rounded-full" />
            </div>
          </div>
          <Skeleton className="h-11 !rounded-[var(--radius-control)]" />
        </div>
      ))}
    </div>
  );
}

const PANEL = 'aj-rise mt-3 rounded-[26px] bg-surface p-5 shadow-[var(--shadow-2)] md:mt-4 md:p-7';

function LoadFailed({ t, retry }: { t: Copy; retry: () => void }) {
  const problem = useLoadFailedText(true);
  return (
    <div role="alert" className={PANEL}>
      <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-ink">{t.failTitle}</h2>
      <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-ink-2">{problem.text}</p>
      <Button className="mt-4" onClick={retry}>
        {problem.retry}
      </Button>
    </div>
  );
}

function Nothing({ t, any, onReset }: { t: Copy; any: boolean; onReset: () => void }) {
  return (
    <div className={PANEL}>
      <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-ink">{t.emptyTitle}</h2>
      <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-ink-2">{any ? t.emptyFilter : t.emptyText}</p>
      {any ? (
        <Button className="mt-4" onClick={onReset}>
          {t.resetFilter}
        </Button>
      ) : (
        <ButtonLink href="/publish" className="mt-4">
          {t.suggest}
        </ButtonLink>
      )}
    </div>
  );
}

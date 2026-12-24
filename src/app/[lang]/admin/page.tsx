'use client';

/**
 * Сводка: первый экран администратора и модератора.
 *
 * Отвечает на один вопрос: ждёт ли сейчас что-то решения. Ждёт: число,
 * с какого дня и одна кнопка, с которой начинается проверка. Не ждёт: так
 * и сказано словами. Остальное ниже и тише: что сейчас на сайте и какие
 * сроки ближе всего.
 */

import { useCallback, useEffect, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { CityArt } from '@/components/city/CityArt';
import { EventMini } from '@/components/EventMini';
import { Icon, type IconName } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { useStore } from '@/components/StoreProvider';
import { ButtonLink, MoreLink, SectionHeader, Skeleton } from '@/components/ui';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { dateFormat } from '@/lib/dateFormat';
import { isRunning, type SchoolEvent } from '@/lib/events';
import type { Dict, Language } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { pluralEn, pluralRu } from '@/lib/plural';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { createClient } from '@/lib/supabase/client';
import { usePublishedEventsState } from '@/lib/supabase/events';
import { AdminShell, agoText, capital, personLine } from './parts';
import { KIND_ICON, TABLE, kindsFor, type Kind } from './moderation/queue';
import { TEXT as MODERATION } from './moderation/text';

interface Text {
  title: string;
  publish: string;
  waiting: (n: number) => string;
  /** С какого дня ждёт: одна заявка или самая давняя из нескольких. */
  since: (n: number, ago: string) => string;
  row: (n: number, ago: string) => string;
  start: string;
  done: string;
  doneText: string;
  content: string;
  onSite: string;
  open: string;
  listings: string;
  materials: string;
  students: string;
  week: (n: number) => string;
  newcomers: string;
  everyone: string;
  deadlines: string;
  allEvents: string;
}

const TEXT: Dict<Text> = {
  ru: {
    title: 'Сводка',
    publish: 'Опубликовать',
    waiting: (n) => pluralRu(n, 'заявка ждёт решения', 'заявки ждут решения', 'заявок ждут решения'),
    since: (n, ago) => (n === 1 ? `Отправлена ${ago}.` : `Самая давняя отправлена ${ago}.`),
    row: (n, ago) => (n === 1 ? `отправлена ${ago}` : `самая давняя ${ago}`),
    start: 'Начать проверку',
    done: 'Всё проверено',
    doneText: 'Новые заявки появятся здесь и числом в меню.',
    content: 'Открыть контент',
    onSite: 'Сейчас на сайте',
    open: 'Идёт регистрация',
    listings: 'Объявления',
    materials: 'Материалы',
    students: 'Ученики',
    week: (n) => `+${n} за неделю`,
    newcomers: 'Недавно пришли',
    everyone: 'Все',
    deadlines: 'Ближайшие сроки',
    allEvents: 'Вся афиша',
  },
  kk: {
    title: 'Шолу',
    publish: 'Жариялау',
    waiting: () => 'өтінім шешім күтіп тұр',
    since: (n, ago) => (n === 1 ? `${capital(ago)} жіберілген.` : `Ең ескісі ${ago} жіберілген.`),
    row: (n, ago) => (n === 1 ? `${ago} жіберілген` : `ең ескісі ${ago}`),
    start: 'Тексеруді бастау',
    done: 'Бәрі тексерілді',
    doneText: 'Жаңа өтінімдер осында және мәзірдегі санмен көрінеді.',
    content: 'Контентті ашу',
    onSite: 'Қазір сайтта',
    open: 'Тіркелу жүріп жатыр',
    listings: 'Хабарландырулар',
    materials: 'Материалдар',
    students: 'Оқушылар',
    week: (n) => `бір аптада +${n}`,
    newcomers: 'Жақында қосылғандар',
    everyone: 'Бәрі',
    deadlines: 'Жақын мерзімдер',
    allEvents: 'Бүкіл афиша',
  },
  en: {
    title: 'Overview',
    publish: 'Publish',
    waiting: (n) => pluralEn(n, 'submission is waiting', 'submissions are waiting'),
    since: (n, ago) => (n === 1 ? `Sent ${ago}.` : `The oldest was sent ${ago}.`),
    row: (n, ago) => (n === 1 ? `sent ${ago}` : `oldest ${ago}`),
    start: 'Start reviewing',
    done: 'All checked',
    doneText: 'New submissions will appear here and as a number in the menu.',
    content: 'Open content',
    onSite: 'On the site now',
    open: 'Open for registration',
    listings: 'Listings',
    materials: 'Materials',
    students: 'Students',
    week: (n) => `+${n} this week`,
    newcomers: 'New people',
    everyone: 'Everyone',
    deadlines: 'Nearest deadlines',
    allEvents: 'All events',
  },
};

interface Waiting {
  kind: Kind;
  count: number;
  oldest: string;
}

/** Сколько заявок каждого вида ждёт и с какого дня: по одной строке на вид. */
async function loadWaiting(admin: boolean): Promise<Waiting[]> {
  const db = createClient();
  const kinds = kindsFor(admin);
  const results = await Promise.all(
    kinds.map((kind) => db.from(TABLE[kind]).select('created_at', { count: 'exact' }).eq('status', 'pending').order('created_at').limit(1)),
  );
  return results.flatMap(({ data, count, error }, index) => {
    if (error) throw new Error(error.message);
    const first = data?.[0] as { created_at: string } | undefined;
    return first && count ? [{ kind: kinds[index], count, oldest: first.created_at }] : [];
  });
}

interface Person {
  id: string;
  name: string;
  role: string;
  grade: number | null;
  avatar_color: string | null;
  avatar_photo_path: string | null;
  created_at: string;
}

interface Numbers {
  listings: number | null;
  materials: number | null;
  students: number | null;
  /** Зарегистрировались за последние семь дней. */
  fresh: number | null;
  newcomers: Person[];
}

const NEWCOMERS = 5;

async function loadNumbers(admin: boolean): Promise<Numbers> {
  const db = createClient();
  const approved = (table: string) => db.from(table).select('id', { count: 'exact', head: true }).eq('status', 'approved');
  const students = () => db.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student');
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [listings, materials, all, fresh, people] = await Promise.all([
    approved('published_listings'),
    approved('archive_materials'),
    admin ? students() : null,
    admin ? students().gte('created_at', weekAgo) : null,
    admin ? db.from('profiles').select('id, name, role, grade, avatar_color, avatar_photo_path, created_at').order('created_at', { ascending: false }).limit(NEWCOMERS) : null,
  ]);
  return {
    listings: listings.count,
    materials: materials.count,
    students: all?.count ?? null,
    fresh: fresh?.count ?? null,
    newcomers: (people?.data ?? []) as Person[],
  };
}

export default function AdminPage() {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const today = dateFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' }).format(new Date());
  return (
    <AdminShell title={t.title} text={capital(today)} action={{ label: t.publish, href: '/publish' }}>
      {(profile) => <Overview admin={profile.role === 'admin'} lang={lang} />}
    </AdminShell>
  );
}

function Overview({ admin, lang }: { admin: boolean; lang: Language }) {
  const t = TEXT[lang];
  const [waiting, setWaiting] = useState<Waiting[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [numbers, setNumbers] = useState<Numbers | null>(null);
  const { events, error: eventsFailed, retry } = usePublishedEventsState();

  const load = useCallback(() => {
    loadWaiting(admin).then(
      (rows) => {
        setWaiting(rows);
        setFailed(false);
      },
      (error) => {
        console.error('admin overview:', error);
        setFailed(true);
      },
    );
    void loadNumbers(admin).then(setNumbers);
  }, [admin]);

  useEffect(() => {
    load();
    const back = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [load]);

  // Афиша не пришла: числа и списка сроков нет, а не «0».
  const running = eventsFailed ? [] : (events?.filter(isRunning) ?? null);

  return (
    <div className="grid grid-cols-1 items-start gap-x-6 gap-y-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,1fr)_380px]">
      {failed && waiting === null ? (
        <LoadFailed
          onRetry={() => {
            load();
            if (eventsFailed) retry();
          }}
        />
      ) : (
        <Queue waiting={waiting} t={t} lang={lang} />
      )}

      <div className="grid grid-cols-1 gap-5 lg:row-span-2">
        <section aria-labelledby="on-site" className="rounded-[28px] bg-surface p-2.5">
          <h2 id="on-site" className="px-3 pb-1.5 pt-3 text-[18px] font-extrabold leading-snug tracking-[-0.015em] text-ink">
            {t.onSite}
          </h2>
          <SiteRow icon="calendar" label={t.open} value={eventsFailed ? null : running?.length} href="/events" />
          <SiteRow icon="backpack" label={t.listings} value={numbers?.listings} href="/admin/content?type=listing" />
          <SiteRow icon="folder" label={t.materials} value={numbers?.materials} href="/admin/content?type=material" />
          {admin && <SiteRow icon="users" label={t.students} value={numbers?.students} href="/admin/users?role=student" note={numbers?.fresh ? t.week(numbers.fresh) : undefined} />}
        </section>
        {numbers && numbers.newcomers.length > 0 && <Newcomers people={numbers.newcomers} t={t} lang={lang} />}
      </div>

      {(running === null || running.length > 0) && <Deadlines events={running} t={t} lang={lang} />}
    </div>
  );
}

function Queue({ waiting, t, lang }: { waiting: Waiting[] | null; t: Text; lang: Language }) {
  const total = waiting?.reduce((sum, row) => sum + row.count, 0) ?? 0;
  const oldest = waiting?.map((row) => row.oldest).sort()[0];
  const kinds = MODERATION[lang].kinds;
  return (
    <section aria-busy={waiting === null} className="min-w-0 rounded-[28px] bg-surface p-2.5">
      <div className="flex flex-col sm:min-h-[260px] sm:flex-row-reverse sm:gap-2.5">
        <CityArt shot="wide" priority className="aspect-[2/1] rounded-[20px] sm:aspect-auto sm:flex-1" />
        <div className="flex flex-col items-start justify-center px-3 pb-4 pt-6 sm:w-[48%] sm:shrink-0 sm:px-6 sm:py-8">
          {waiting === null ? (
            <div aria-hidden className="w-full">
              <Skeleton className="h-14 w-20" />
              <Skeleton className="mt-3 h-6 w-4/5" />
              <Skeleton className="mt-3 h-4 w-3/5" />
              <Skeleton className="mt-6 h-[52px] w-44 !rounded-[var(--radius-control)]" />
            </div>
          ) : total > 0 ? (
            <>
              <h2 className="text-[22px] font-extrabold leading-[1.15] tracking-[-0.02em] text-ink sm:text-[24px]">
                <RollingNumber value={total} className="!block text-[64px] leading-[0.95] tracking-[-0.045em] !proportional-nums sm:text-[76px]" />
                {t.waiting(total)}
              </h2>
              {oldest && <p className="mt-2 text-[15px] leading-snug text-ink-2">{t.since(total, agoText(oldest, lang))}</p>}
              <ButtonLink href="/admin/moderation" size="lg" className="mt-5 max-sm:w-full">
                {t.start}
              </ButtonLink>
            </>
          ) : (
            <>
              <span className="aj-pop grid h-14 w-14 place-items-center rounded-[18px] bg-ok-soft text-ok">
                <Icon name="check" size={28} strokeWidth={2.4} className="aj-draw" />
              </span>
              <h2 className="mt-4 text-[26px] font-extrabold leading-[1.1] tracking-[-0.025em] text-ink sm:text-[30px]">{t.done}</h2>
              <p className="mt-2 max-w-[32ch] text-pretty text-[15px] leading-snug text-ink-2">{t.doneText}</p>
              <ButtonLink href="/admin/content" size="lg" variant="soft" className="mt-5 max-sm:w-full">
                {t.content}
              </ButtonLink>
            </>
          )}
        </div>
      </div>
      {(waiting === null || waiting.length > 0) && (
        <ul className="mt-2 grid gap-0.5 sm:grid-cols-2">
          {waiting === null && [0, 1].map((row) => <li key={row} aria-hidden className="p-2"><Skeleton className="h-11 w-full !rounded-[14px]" /></li>)}
          {waiting?.map((row, index) => (
            <li key={row.kind} className="aj-rise" style={{ '--i': index } as React.CSSProperties}>
              <SiteRow icon={KIND_ICON[row.kind]} label={kinds[row.kind]} value={row.count} href={`/admin/moderation?type=${row.kind}`} note={t.row(row.count, agoText(row.oldest, lang))} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Строка с числом, ведёт в свой раздел. undefined: число ещё загружается, null: не пришло. */
function SiteRow({ icon, label, value, href, note }: { icon: IconName; label: string; value: number | null | undefined; href: string; note?: string }) {
  return (
    <Link
      href={href}
      data-press
      className="group flex items-center gap-3.5 rounded-[20px] p-2 pr-3 outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-surface-2 text-ink-2 transition-colors duration-200 group-hover:bg-surface group-hover:text-brand-ink">
        <Icon name={icon} size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-bold leading-snug text-ink">{label}</span>
        {note && <span className="block text-[14px] leading-snug text-ink-3">{note}</span>}
      </span>
      {value === undefined ? (
        <Skeleton className="h-6 w-7" />
      ) : (
        value !== null && <RollingNumber value={value} className="text-[20px] font-extrabold tracking-[-0.02em] text-ink !proportional-nums" />
      )}
      <Icon name="chevron-right" size={18} className="shrink-0 text-ink-3" />
    </Link>
  );
}

function Newcomers({ people, t, lang }: { people: Person[]; t: Text; lang: Language }) {
  return (
    <section aria-labelledby="newcomers" className="aj-rise rounded-[28px] bg-surface p-2.5">
      <div className="flex items-center justify-between gap-3 px-3 pt-1">
        <h2 id="newcomers" className="text-[18px] font-extrabold leading-snug tracking-[-0.015em] text-ink">
          {t.newcomers}
        </h2>
        <MoreLink href="/admin/users">{t.everyone}</MoreLink>
      </div>
      <ul>
        {people.map((person) => (
          <li key={person.id}>
            <Link
              href={`/admin/users?q=${encodeURIComponent(person.name)}`}
              prefetch={false}
              data-press
              className="flex items-center gap-3.5 rounded-[20px] p-2 pr-3 outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
            >
              <Avatar name={person.name} colorId={person.avatar_color} photoUrl={avatarPhotoUrl(person.avatar_photo_path)} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15.5px] font-bold leading-snug text-ink">{person.name}</span>
                <span className="block truncate text-[14px] leading-snug text-ink-3">{personLine(person.role, person.grade, lang)}</span>
              </span>
              <span className="shrink-0 text-[14px] text-ink-3">{agoText(person.created_at, lang)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Deadlines({ events, t, lang }: { events: SchoolEvent[] | null; t: Text; lang: Language }) {
  const nearest = events && [...events].sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline)).slice(0, 6);
  return (
    <section className="min-w-0 lg:pt-3">
      <SectionHeader title={t.deadlines} action={<MoreLink href="/events">{t.allEvents}</MoreLink>} />
      <div className="grid gap-2.5 sm:grid-cols-2">
        {nearest ? nearest.map((event) => <EventMini key={event.id} event={event} lang={lang} />) : [0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-[72px] w-full !rounded-[18px]" />)}
      </div>
    </section>
  );
}

'use client';

/**
 * Контент: всё, что есть на сайте, чтобы найти запись и исправить или убрать.
 *
 * Решения здесь не ждут, заявки разбирают в «Модерации». Но события на
 * проверке и отклонённые тоже в списке: по названию ищут и их. Поиск идёт
 * сразу по всем видам, и числа на вкладках показывают, где нашлось.
 */

import { Suspense, useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { DaysChip } from '@/components/EventCard';
import { Icon } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { useStore } from '@/components/StoreProvider';
import { queueChanged } from '@/components/nav';
import { Badge, Button, ButtonLink, EmptyState, IconButton, Skeleton } from '@/components/ui';
import { confirmAction } from '@/components/ui/Confirm';
import { Menu, type MenuAction } from '@/components/ui/Menu';
import { Chip, Segmented } from '@/components/ui/Segmented';
import { SearchField } from '@/components/ui/fields';
import { toast } from '@/components/ui/Toast';
import { ARCHIVE_CATEGORIES } from '@/lib/archive';
import { EVENT_KIND, byUrgency, daysLeftUntil, eventStatus, eventSubjectTitle, formatEventDate, isRunning, kkUntil, type SchoolEvent } from '@/lib/events';
import type { Dict, Language } from '@/lib/i18n';
import { priceText } from '@/lib/listings';
import { localeFromLanguage } from '@/lib/locale';
import Link, { useRouter, useSearchParams } from '@/lib/navigation';
import { startNav } from '@/lib/navPending';
import { shareLink } from '@/lib/share';
import { SITE_URL } from '@/lib/site';
import { createClient } from '@/lib/supabase/client';
import { eventsChanged, rowToEvent } from '@/lib/supabase/events';
import { forgetListing, rowToListing, type ListingRow } from '@/lib/supabase/listings';
import { AdminShell, agoText, capital, plain, setAddress, useSearchText } from '../parts';
import { ItemCover } from '../moderation/Details';
import { KIND_ICON, TABLE, type EventRow, type Item, type MaterialRow } from '../moderation/queue';
import { TEXT as MODERATION } from '../moderation/text';

const KINDS = ['event', 'listing', 'material'] as const;
type Kind = (typeof KINDS)[number];

/** Состояние события; у объявлений и материалов здесь только опубликованные. */
const GROUPS = ['open', 'ended', 'pending', 'rejected'] as const;
type Group = (typeof GROUPS)[number];

const PAGE = 30;
/** Срок ближе стольких дней виден ещё и цветом. */
const SOON_DAYS = 7;
/** Строка сворачивается столько мс, потом уходит из списка. */
const COLLAPSE_MS = 280;

interface Text {
  title: string;
  text: string;
  publish: string;
  kind: string;
  status: string;
  search: Record<Kind, string>;
  groups: Record<Group, string>;
  declined: string;
  until: (date: string) => string;
  closed: string;
  ended: (date: string) => string;
  added: Record<'listing' | 'material', (ago: string) => string>;
  actions: string;
  edit: string;
  review: string;
  share: string;
  copied: string;
  remove: string;
  removeTitle: Record<Kind, string>;
  removeText: Record<Kind, string>;
  removed: Record<Kind, string>;
  removeFailed: string;
  none: Record<Kind, string>;
  nothing: string;
  nothingText: string;
  elsewhere: string;
  reset: string;
  more: (n: number) => string;
}

const TEXT: Dict<Text> = {
  ru: {
    title: 'Контент',
    text: 'Найдите публикацию, чтобы исправить или удалить её.',
    publish: 'Опубликовать',
    kind: 'Что показать',
    status: 'Состояние события',
    search: { event: 'Событие или организатор', listing: 'Объявление или автор', material: 'Материал или предмет' },
    groups: { open: 'Идёт запись', ended: 'Завершены', pending: 'На проверке', rejected: 'Отклонены' },
    declined: 'Отклонено',
    until: (date) => `Запись до ${date}`,
    closed: 'Запись закрыта',
    ended: (date) => `Прошло ${date}`,
    added: { listing: (ago) => `Добавлено ${ago}`, material: (ago) => `Добавлен ${ago}` },
    actions: 'Действия',
    edit: 'Исправить',
    review: 'Проверить заявку',
    share: 'Поделиться',
    copied: 'Ссылка скопирована',
    remove: 'Удалить',
    removeTitle: { event: 'Удалить событие?', listing: 'Удалить объявление?', material: 'Удалить материал?' },
    removeText: {
      event: 'Оно исчезнет из афиши и из сохранённых у учеников. Вернуть его не получится.',
      listing: 'Оно исчезнет с сайта. Вернуть его не получится.',
      material: 'Он исчезнет из архива вместе с заданиями. Вернуть его не получится.',
    },
    removed: { event: 'Событие удалено', listing: 'Объявление удалено', material: 'Материал удалён' },
    removeFailed: 'Не удалось удалить. Попробуйте ещё раз.',
    none: { event: 'Событий пока нет', listing: 'Объявлений пока нет', material: 'Материалов пока нет' },
    nothing: 'Ничего не нашлось',
    nothingText: 'Попробуйте другое слово или покажите всё.',
    elsewhere: 'Зато есть совпадения в другой вкладке.',
    reset: 'Показать всё',
    more: (n) => `Показать ещё ${n}`,
  },
  kk: {
    title: 'Контент',
    text: 'Жарияланымды тауып, түзетіңіз не өшіріңіз.',
    publish: 'Жариялау',
    kind: 'Нені көрсету керек',
    status: 'Іс-шараның күйі',
    search: { event: 'Іс-шара немесе ұйымдастырушы', listing: 'Хабарландыру немесе автор', material: 'Материал немесе пән' },
    groups: { open: 'Тіркелу жүріп жатыр', ended: 'Аяқталды', pending: 'Тексерілуде', rejected: 'Қабылданбады' },
    declined: 'Қабылданбады',
    until: (date) => `Тіркелу ${kkUntil(date)}`,
    closed: 'Тіркелу жабық',
    ended: (date) => `Аяқталды: ${date}`,
    added: { listing: (ago) => `${capital(ago)} қосылған`, material: (ago) => `${capital(ago)} қосылған` },
    actions: 'Әрекеттер',
    edit: 'Түзету',
    review: 'Өтінімді тексеру',
    share: 'Бөлісу',
    copied: 'Сілтеме көшірілді',
    remove: 'Өшіру',
    removeTitle: { event: 'Іс-шараны өшіру керек пе?', listing: 'Хабарландыруды өшіру керек пе?', material: 'Материалды өшіру керек пе?' },
    removeText: {
      event: 'Ол афишадан және оқушылардың сақтағандарынан жоғалады. Қайтару мүмкін болмайды.',
      listing: 'Ол сайттан жоғалады. Қайтару мүмкін болмайды.',
      material: 'Ол тапсырмаларымен бірге архивтен жоғалады. Қайтару мүмкін болмайды.',
    },
    removed: { event: 'Іс-шара өшірілді', listing: 'Хабарландыру өшірілді', material: 'Материал өшірілді' },
    removeFailed: 'Өшіру мүмкін болмады. Қайталап көріңіз.',
    none: { event: 'Әзірге іс-шара жоқ', listing: 'Әзірге хабарландыру жоқ', material: 'Әзірге материал жоқ' },
    nothing: 'Ештеңе табылмады',
    nothingText: 'Басқа сөз жазып көріңіз немесе бәрін көрсетіңіз.',
    elsewhere: 'Бірақ басқа қойындыда сәйкестік бар.',
    reset: 'Бәрін көрсету',
    more: (n) => `Тағы ${n} көрсету`,
  },
  en: {
    title: 'Content',
    text: 'Find a post to edit or delete it.',
    publish: 'Publish',
    kind: 'What to show',
    status: 'Event status',
    search: { event: 'Event or organiser', listing: 'Listing or author', material: 'Material or subject' },
    groups: { open: 'Open for sign-up', ended: 'Finished', pending: 'In review', rejected: 'Declined' },
    declined: 'Declined',
    until: (date) => `Sign-up by ${date}`,
    closed: 'Sign-up closed',
    ended: (date) => `Held on ${date}`,
    added: { listing: (ago) => `Added ${ago}`, material: (ago) => `Added ${ago}` },
    actions: 'Actions',
    edit: 'Edit',
    review: 'Review submission',
    share: 'Share',
    copied: 'Link copied',
    remove: 'Delete',
    removeTitle: { event: 'Delete this event?', listing: 'Delete this listing?', material: 'Delete this material?' },
    removeText: {
      event: 'It will disappear from the events page and from students’ saved events. This cannot be undone.',
      listing: 'It will disappear from the site. This cannot be undone.',
      material: 'It will disappear from the archive together with its tasks. This cannot be undone.',
    },
    removed: { event: 'Event deleted', listing: 'Listing deleted', material: 'Material deleted' },
    removeFailed: 'Could not delete. Try again.',
    none: { event: 'No events yet', listing: 'No listings yet', material: 'No materials yet' },
    nothing: 'Nothing found',
    nothingText: 'Try another word or show everything.',
    elsewhere: 'There are matches in another tab, though.',
    reset: 'Show everything',
    more: (n) => `Show ${n} more`,
  },
};

const HREF: Record<Kind, (id: string) => string> = {
  event: (id) => `/events/${id}`,
  listing: (id) => `/marketplace/${id}`,
  material: (id) => `/archive/community/${id}`,
};

type ContentItem = Extract<Item, { kind: Kind }>;
interface Entry {
  item: ContentItem;
  /** Готовое событие: по нему считаются срок и порядок. */
  event: SchoolEvent | null;
  group: Group | null;
}
type Content = Record<Kind, Entry[]>;

const groupOf = (row: EventRow, event: SchoolEvent): Group => (row.status === 'pending' || row.status === 'rejected' ? row.status : isRunning(event) ? 'open' : 'ended');

/** Сначала то, куда ещё записывают, по сроку. Ниже прошедшее, свежее сверху. */
const byState = (a: SchoolEvent, b: SchoolEvent) => (isRunning(a) || isRunning(b) ? byUrgency(a, b) : b.startsAt.localeCompare(a.startsAt));

async function loadContent(): Promise<Content> {
  const db = createClient();
  const [events, listings, materials] = await Promise.all([
    db
      .from(TABLE.event)
      .select('id, type, title, organizer, starts_at, registration_deadline, subject_id, cover_path, cover_paths, status, created_at')
      .order('starts_at', { ascending: false }),
    db
      .from(TABLE.listing)
      .select('id, type, title, author_name, category, price, price_note, cover_path, created_at')
      .eq('status', 'approved')
      .order('created_at', { ascending: false }),
    db.from(TABLE.material).select('id, title, category, subject, year, created_at').eq('status', 'approved').order('created_at', { ascending: false }),
  ]);
  const error = events.error ?? listings.error ?? materials.error;
  if (error) throw new Error(error.message);

  const base = (kind: Kind, row: { id: string; title: string; created_at?: string }) => ({
    key: `${kind}-${row.id}`,
    id: row.id,
    title: row.title,
    createdAt: row.created_at ?? '',
    authorId: null,
  });
  return {
    event: ((events.data ?? []) as unknown as EventRow[])
      .map((row) => {
        const event = rowToEvent(row);
        return { item: { kind: 'event' as const, ...base('event', row), row }, event, group: groupOf(row, event) };
      })
      .sort((a, b) => byState(a.event, b.event)),
    listing: ((listings.data ?? []) as unknown as (ListingRow & { created_at: string })[]).map((row) => ({
      item: { kind: 'listing' as const, ...base('listing', row), row },
      event: null,
      group: null,
    })),
    material: ((materials.data ?? []) as unknown as MaterialRow[]).map((row) => ({
      item: { kind: 'material' as const, ...base('material', row), row },
      event: null,
      group: null,
    })),
  };
}

/** Вторая строка: чьё это или о чём. */
function metaOf({ item }: Entry, lang: Language): string {
  if (item.kind === 'event') return item.row.organizer;
  if (item.kind === 'listing') return [item.row.author_name, priceText(rowToListing(item.row), lang)].filter(Boolean).join(' · ');
  const { category, subject, year } = item.row;
  const section = ARCHIVE_CATEGORIES.find((entry) => entry.id === category)?.title[lang];
  return [section, subject && (eventSubjectTitle(subject, lang) ?? subject), year].filter(Boolean).join(' · ');
}

/** По чему ищут: название, вторая строка и вид события. */
const haystack = (entry: Entry, lang: Language) =>
  plain([entry.item.title, metaOf(entry, lang), entry.event && EVENT_KIND[entry.event.type][lang], entry.event && eventSubjectTitle(entry.event.subjectId, lang)].filter(Boolean).join(' '));

export default function AdminContentPage() {
  const t = TEXT[useStore().state.language];
  return (
    <AdminShell title={t.title} text={t.text} action={{ label: t.publish, href: '/publish' }}>
      {() => (
        <Suspense fallback={null}>
          <Catalogue />
        </Suspense>
      )}
    </AdminShell>
  );
}

function Catalogue() {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const router = useRouter();
  const search = useSearchParams();
  const [content, setContent] = useState<Content | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useSearchText();
  const [limit, setLimit] = useState(PAGE);
  const [busy, setBusy] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);

  const load = useCallback(
    () =>
      loadContent().then(
        (next) => {
          setContent(next);
          setFailed(false);
        },
        (error) => {
          console.error('admin content:', error);
          setFailed(true);
        },
      ),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const kind = KINDS.find((entry) => entry === search.get('type')) ?? 'event';
  const wanted = GROUPS.find((entry) => entry === search.get('status')) ?? null;
  const needle = plain(text.trim());
  const found = useMemo(() => {
    if (!content) return null;
    const pick = (entries: Entry[]) => (needle ? entries.filter((entry) => haystack(entry, lang).includes(needle)) : entries);
    return { event: pick(content.event), listing: pick(content.listing), material: pick(content.material) };
  }, [content, needle, lang]);

  if (failed && !content) return <LoadFailed onRetry={() => void load()} />;

  const here = found?.[kind] ?? [];
  const groups = kind === 'event' ? GROUPS.filter((group) => group === wanted || content?.event.some((entry) => entry.group === group)) : [];
  const group = kind === 'event' ? wanted : null;
  const shown = group ? here.filter((entry) => entry.group === group) : here;
  // В этой вкладке пусто, а искомое лежит в соседней: предлагаем перейти туда.
  const elsewhere = needle && here.length === 0 ? KINDS.find((value) => found?.[value].length) : undefined;

  async function remove({ item }: Entry) {
    if (!(await confirmAction({ title: t.removeTitle[item.kind], subject: item.title, text: t.removeText[item.kind], confirm: t.remove }))) return;
    setBusy(item.id);
    // select('id'): отказ политики приходит без ошибки и с нулём строк.
    const { data, error } = await createClient().from(TABLE[item.kind]).delete().eq('id', item.id).select('id');
    setBusy(null);
    if (error || !data?.length) {
      if (error) console.error('admin remove:', error.message);
      toast.error(t.removeFailed);
      return;
    }
    if (item.kind === 'event') eventsChanged(item.id);
    if (item.kind === 'listing') forgetListing(item.id);
    queueChanged();
    toast(t.removed[item.kind], { icon: 'trash' });
    setLeaving(item.id);
    window.setTimeout(() => {
      setLeaving(null);
      setContent((current) => current && { ...current, [item.kind]: current[item.kind].filter((entry) => entry.item.id !== item.id) });
    }, COLLAPSE_MS);
  }

  function actionsFor(entry: Entry): MenuAction[] {
    const { item, group: state } = entry;
    const href = HREF[item.kind](item.id);
    const go = (to: string) => {
      startNav(to);
      router.push(to);
    };
    const list: MenuAction[] = [];
    if (state === 'pending') list.push({ icon: 'shieldCheck', label: t.review, onSelect: () => go(`/admin/moderation?item=${item.id}`) });
    if (item.kind !== 'material') list.push({ icon: 'pencil', label: t.edit, onSelect: () => go(`${href}?edit=1`) });
    if (state !== 'pending' && state !== 'rejected') {
      list.push({ icon: 'share', label: t.share, onSelect: () => void shareLink({ url: `${SITE_URL}/${localeFromLanguage(lang)}${href}`, title: item.title, copied: t.copied }) });
    }
    list.push({ icon: 'trash', label: t.remove, danger: true, onSelect: () => void remove(entry) });
    return list;
  }

  const show = (patch: { type?: Kind; status?: Group | null }) => {
    setLimit(PAGE);
    setAddress({ ...(patch.type && { type: patch.type === 'event' ? null : patch.type }), status: patch.status ?? null });
  };

  return (
    <>
      <div className="flex flex-col-reverse gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <Segmented
          tabs
          label={t.kind}
          value={kind}
          onChange={(type) => show({ type })}
          options={KINDS.map((value) => ({ value, label: MODERATION[lang].kinds[value], count: found?.[value].length }))}
          className="min-w-0 !bg-surface"
        />
        <SearchField
          value={text}
          onChange={(value) => {
            setText(value);
            setLimit(PAGE);
          }}
          label={t.search[kind]}
          className="lg:w-[360px] lg:shrink-0"
        />
      </div>

      {/* Место под фильтр занято сразу, чтобы список под ним не съехал. */}
      {!content && kind === 'event' && <Skeleton className="mt-3 h-12 w-[min(100%,420px)] rounded-[14px]" />}
      {groups.length > 1 && content && (
        <div role="group" aria-label={t.status} className="aj-rail -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:px-0">
          {groups.map((value) => {
            const selected = value === group;
            const count = here.filter((entry) => entry.group === value).length;
            return (
              <Chip key={value} selected={selected} disabled={count === 0 && !selected} onClick={() => show({ status: selected ? null : value })}>
                {t.groups[value]}
                <span className={`ml-1.5 text-[13px] ${selected ? 'text-on-marker/85' : 'text-ink-3'}`}>{count}</span>
              </Chip>
            );
          })}
        </div>
      )}

      <div className="mt-4 lg:mt-5">
        {found === null ? (
          <Loading />
        ) : shown.length === 0 ? (
          !content?.[kind].length ? (
            <EmptyState
              icon={KIND_ICON[kind]}
              title={t.none[kind]}
              action={
                <ButtonLink href="/publish" size="lg">
                  {t.publish}
                </ButtonLink>
              }
            />
          ) : (
            <EmptyState
              icon="search"
              title={t.nothing}
              description={elsewhere ? t.elsewhere : t.nothingText}
              action={
                elsewhere ? (
                  <Button size="lg" variant="soft" onClick={() => show({ type: elsewhere })}>
                    <Icon name={KIND_ICON[elsewhere]} size={19} />
                    {`${MODERATION[lang].kinds[elsewhere]}: ${found[elsewhere].length}`}
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    variant="soft"
                    onClick={() => {
                      setText('');
                      show({ status: null });
                    }}
                  >
                    {t.reset}
                  </Button>
                )
              }
            />
          )
        ) : (
          <ul key={`${kind}-${group ?? 'all'}`} className="rounded-[28px] bg-surface p-2">
            {shown.slice(0, limit).map((entry, index) => (
              <Row key={entry.item.id} entry={entry} index={index} t={t} lang={lang} busy={busy === entry.item.id} leaving={leaving === entry.item.id} actions={actionsFor(entry)} />
            ))}
          </ul>
        )}
      </div>

      {shown.length > limit && (
        <div className="mt-6 flex justify-center">
          <Button size="lg" variant="secondary" className="!bg-surface hover:!bg-brand-soft" onClick={() => setLimit((value) => value + PAGE)}>
            {t.more(Math.min(PAGE, shown.length - limit))}
          </Button>
        </div>
      )}
    </>
  );
}

function Row({
  entry,
  index,
  t,
  lang,
  busy,
  leaving,
  actions,
}: {
  entry: Entry;
  index: number;
  t: Text;
  lang: Language;
  busy: boolean;
  leaving: boolean;
  actions: MenuAction[];
}) {
  const { item } = entry;
  return (
    <li
      aria-busy={busy || undefined}
      className={`aj-rise grid transition-[grid-template-rows,opacity] duration-[280ms] ease-(--ease-out-expo) ${leaving ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr]'} ${busy ? 'opacity-50' : ''}`}
      style={{ '--i': Math.min(index, 8) } as CSSProperties}
    >
      <div className={`min-h-0 min-w-0 ${leaving ? 'overflow-clip' : ''}`}>
        <article className="relative flex items-center gap-3.5 rounded-[20px] p-2 pr-1 transition-colors duration-200 hover:bg-surface-2 lg:gap-5 lg:pr-2">
          <ItemCover item={item} lang={lang} className="h-14 w-[76px] shrink-0 rounded-[14px] lg:h-[60px] lg:w-[92px]" />
          <div className="min-w-0 flex-1 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-center lg:gap-6">
            <div className="min-w-0">
              <h2 className="text-[15.5px] font-bold leading-snug tracking-normal text-ink">
                <Link
                  href={HREF[item.kind](item.id)}
                  className="outline-none after:absolute after:inset-0 after:rounded-[20px] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-brand"
                >
                  <span className="line-clamp-2 [overflow-wrap:anywhere]">{item.title}</span>
                </Link>
              </h2>
              <p className="truncate text-[14px] leading-snug text-ink-3">{metaOf(entry, lang)}</p>
            </div>
            <div className="text-[14px] leading-snug text-ink-2 max-lg:mt-1">
              <State entry={entry} t={t} lang={lang} />
            </div>
          </div>
          <Menu actions={actions}>
            <IconButton icon="dots" label={`${t.actions}: ${item.title}`} tip={false} disabled={busy || leaving} className="relative z-[1]" />
          </Menu>
        </article>
      </div>
    </li>
  );
}

/** Что с записью сейчас: срок события, решение модератора или когда добавили. */
function State({ entry: { item, event, group }, t, lang }: { entry: Entry; t: Text; lang: Language }): ReactNode {
  if (item.kind !== 'event') return t.added[item.kind](agoText(item.createdAt, lang));
  if (group === 'pending') {
    return (
      <Badge tone="accent">
        <Icon name="clock" size={14} strokeWidth={2.2} />
        {t.groups.pending}
      </Badge>
    );
  }
  if (group === 'rejected') {
    return (
      <Badge tone="danger">
        <Icon name="ban" size={14} strokeWidth={2.2} />
        {t.declined}
      </Badge>
    );
  }
  if (!event) return null;
  if (group === 'open') {
    const days = daysLeftUntil(event.registrationDeadline);
    return (
      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {t.until(formatEventDate(event.registrationDeadline, lang))}
        {days <= SOON_DAYS && <DaysChip days={days} lang={lang} />}
      </span>
    );
  }
  return eventStatus(event) === 'past' ? t.ended(formatEventDate(event.startsAt, lang)) : t.closed;
}

function Loading() {
  return (
    <div aria-hidden className="rounded-[28px] bg-surface p-2">
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <div key={row} className="flex items-center gap-3.5 p-2 lg:gap-5">
          <Skeleton className="h-14 w-[76px] shrink-0 !rounded-[14px] lg:h-[60px] lg:w-[92px]" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3.5 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

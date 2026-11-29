'use client';

/**
 * Маркетплейс возможностей.
 *
 * Название в интерфейсе — «Возможности», а не «Маркетплейс»: половина ленты
 * бесплатна (школьные секции, волонтёрство), и слово «маркетплейс» создавало бы
 * ложное ощущение, что здесь всё продаётся.
 *
 * Порядок вывода задан сознательно: бесплатное и проверенное школой идёт выше
 * платного и внешнего. Платформа, которая поднимает наверх тех, кто больше
 * заплатил, перестаёт работать на ученика.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { LISTING_TYPES } from '@/lib/listings';
import type { Listing, ListingType } from '@/lib/listings';
import type { Dict } from '@/lib/i18n';
import { useStore } from '@/components/StoreProvider';
import { Icon } from '@/components/Icon';
import { EmptyState, Skeleton } from '@/components/ui';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { canPropose } from '@/lib/roles';
import { createClient } from '@/lib/supabase/client';

interface PublishedListingRow {
  id: string;
  type: ListingType;
  title: string;
  author_name: string;
  author_role: string;
  description: string;
  category: string;
  format: 'online' | 'offline' | 'both';
  price: number | null;
  price_note: string | null;
  spots: number | null;
  schedule: string;
  location: string | null;
  contact: string;
  verified: boolean;
  cover_path: string | null;
}

function rowToListing(row: PublishedListingRow): Listing {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    authorName: row.author_name,
    authorRole: row.author_role,
    description: row.description,
    category: row.category,
    price: row.price,
    priceNote: row.price_note ?? undefined,
    format: row.format,
    schedule: row.schedule,
    location: row.location,
    contact: row.contact,
    spots: row.spots ?? undefined,
    verified: row.verified,
    coverUrl: row.cover_path ? createClient().storage.from('card-covers').getPublicUrl(row.cover_path).data.publicUrl : null,
  };
}

/** Реальные одобренные объявления из Supabase — раньше здесь был захардкоженный массив. */
function usePublishedListings(refreshKey: number) {
  const [listings, setListings] = useState<Listing[] | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    supabase
      .from('published_listings')
      .select('*')
      // Отфильтровано явно, а не только через RLS: если страницу смотрит
      // сам admin или автор заявки, RLS вернёт им и pending-строки тоже —
      // а общая лента должна показывать только одобренное, без исключений.
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (!cancelled) setListings((data ?? []).map(rowToListing));
      });

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return listings;
}

const TEXT: Dict<{
  kicker: string;
  title: string;
  subtitle: string;
  all: string;
  free: string;
  perLesson: string;
  whoRuns: string;
  more: string;
  spots: (n: number) => string;
  noSpots: string;
  schedule: string;
  contact: string;
  online: string;
  offline: string;
  both: string;
  empty: string;
  safety: string;
  search: string;
  place: string;
  ad: string;
  verified: string;
}> = {
  ru: {
    kicker: 'Вокруг школы',
    title: 'Возможности',
    subtitle: 'Кружки, курсы, помощь старшеклассников и волонтёрство — всё, что есть вокруг школы.',
    all: 'Все',
    free: 'Бесплатно',
    perLesson: 'тг',
    whoRuns: 'Кто ведёт',
    more: 'Подробнее',
    spots: (n) => (n === 1 ? 'осталось 1 место' : n < 5 ? `осталось ${n} места` : `осталось ${n} мест`),
    noSpots: 'мест нет',
    schedule: 'Когда',
    contact: 'Как связаться',
    online: 'Онлайн',
    offline: 'Очно',
    both: 'Очно и онлайн',
    empty: 'В этой категории пока нет объявлений.',
    safety: 'Никогда не переводи деньги вперёд незнакомым людям и не встречайся один. Скажи об этом родителям.',
    search: 'Кружок, курс, предмет или автор',
    place: 'Разместить',
    ad: 'Реклама',
    verified: 'Проверено школой',
  },
  kk: {
    kicker: 'Мектеп айналасында',
    title: 'Мүмкіндіктер',
    subtitle: 'Үйірмелер, курстар, үлкендердің көмегі және волонтёрлық: мектеп айналасындағының бәрі.',
    all: 'Барлығы',
    free: 'Тегін',
    perLesson: 'тг',
    whoRuns: 'Кім жүргізеді',
    more: 'Толығырақ',
    spots: (n) => `${n} орын қалды`,
    noSpots: 'орын жоқ',
    schedule: 'Қашан',
    contact: 'Байланыс',
    online: 'Онлайн',
    offline: 'Қатысып',
    both: 'Қатысып және онлайн',
    empty: 'Бұл санатта әзірге хабарландыру жоқ.',
    safety: 'Бейтаныс адамдарға ақшаны алдын ала аударма және жалғыз кездеспе. Бұл туралы ата-анаңа айт.',
    search: 'Үйірме, курс, пән немесе автор',
    place: 'Орналастыру',
    ad: 'Жарнама',
    verified: 'Мектеп тексерген',
  },
  en: {
    kicker: 'Around the school',
    title: 'Opportunities',
    subtitle: 'Clubs, courses, peer tutoring and volunteering: everything around the school.',
    all: 'All',
    free: 'Free',
    perLesson: 'KZT',
    whoRuns: 'Who runs it',
    more: 'Details',
    spots: (n) => (n === 1 ? '1 spot left' : `${n} spots left`),
    noSpots: 'no spots left',
    schedule: 'When',
    contact: 'Contact',
    online: 'Online',
    offline: 'In person',
    both: 'In person and online',
    empty: 'No listings in this category yet.',
    safety: 'Never send money upfront to strangers and never meet alone. Tell your parents about it.',
    search: 'Club, course, subject or author',
    place: 'Post',
    ad: 'Ad',
    verified: 'Checked by school',
  },
};

/**
 * Цвет баннера карточки по виду объявления.
 * Фотографий у объявлений нет — вместо них цветная плашка с иконкой вида,
 * тот же приём, что и на афише.
 */
/** Цвет обложки по типу объявления — те же оттенки, что у видов событий. */
const TYPE_COLOR: Record<ListingType, string> = {
  'school-club': 'var(--color-kind-school)',
  'teacher-course': 'var(--color-kind-olymp)',
  'student-service': 'var(--color-kind-contest)',
  'external-center': 'var(--color-kind-course)',
};

function typeBackground(type: ListingType): string {
  const color = TYPE_COLOR[type];
  return `radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1.2px) 0 0 / 14px 14px, linear-gradient(140deg, color-mix(in oklab, ${color} 82%, white), color-mix(in oklab, ${color} 75%, black))`;
}

export default function MarketplacePage() {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const { profile } = useSchoolAuth();

  const [filter, setFilter] = useState<ListingType | 'all'>('all');
  const [query, setQuery] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [publishRefreshKey] = useState(0);
  const publishedListings = usePublishedListings(publishRefreshKey);

  if (publishedListings === null) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const q = query.trim().toLocaleLowerCase();
  const visible = publishedListings.filter((listing) => {
    if (filter !== 'all' && listing.type !== filter) return false;
    if (freeOnly && listing.price !== null) return false;
    if (q && !`${listing.title} ${listing.description} ${listing.authorName} ${listing.category}`.toLocaleLowerCase().includes(q))
      return false;
    return true;
  });
  const sorted = [...visible].sort((a, b) => {
    if (a.verified !== b.verified) return a.verified ? -1 : 1;
    return (a.price ?? 0) - (b.price ?? 0);
  });
  const formatLabel = { online: t.online, offline: t.offline, both: t.both };
  const count = (type: ListingType | 'all') =>
    type === 'all' ? publishedListings.length : publishedListings.filter((listing) => listing.type === type).length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold tracking-[-0.02em] text-ink-900 sm:text-[32px]">{t.title}</h1>
          <p className="mt-1 max-w-xl text-sm text-ink-3">{t.subtitle}</p>
        </div>
        {canPropose(profile?.role) && (
          <Link
            href="/marketplace/new"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[var(--radius-control)] border border-line-2 bg-raised px-3 text-sm font-semibold text-ink hover:bg-surface-2 sm:px-4"
          >
            <Icon name="plus" size={16} />
            <span className="hidden sm:inline">{t.place}</span>
          </Link>
        )}
      </header>

      {/* Типы — плитками с описанием: сразу видно, чем секция школы отличается от центра. */}
      <div className="-mx-4 mt-5 flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
        {LISTING_TYPES.map((type) => {
          const active = filter === type.id;
          return (
            <button
              key={type.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(active ? 'all' : type.id)}
              className={`flex w-[220px] shrink-0 items-start gap-3 rounded-[var(--radius-card)] p-3 text-left transition-colors sm:w-auto ${
                active ? 'bg-ink-900 text-bg' : 'bg-surface ring-1 ring-inset ring-line hover:ring-line-2'
              }`}
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ background: typeBackground(type.id) }}
              >
                <Icon name={type.icon} size={19} />
              </span>
              <span className="min-w-0">
                <span className="flex items-baseline gap-1.5 text-sm font-semibold">
                  {type.title[lang]}
                  <span className={`text-xs font-normal ${active ? 'opacity-70' : 'text-ink-3'}`}>{count(type.id)}</span>
                </span>
                <span className={`mt-0.5 block text-xs leading-snug ${active ? 'opacity-70' : 'text-ink-3'}`}>
                  {type.description[lang]}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="relative flex min-w-0 flex-1 items-center sm:max-w-md">
          <Icon name="search" size={17} className="pointer-events-none absolute left-3 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.search}
            aria-label={t.search}
            className="h-10 w-full rounded-[var(--radius-control)] border border-line bg-surface pl-9 pr-3 text-sm text-ink-900 outline-none placeholder:text-ink-3 focus:border-brand"
          />
        </label>
        <button
          type="button"
          aria-pressed={freeOnly}
          onClick={() => setFreeOnly((value) => !value)}
          className={`inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-control)] px-3 text-sm font-semibold ${
            freeOnly ? 'bg-ok-soft text-ok' : 'bg-surface text-ink-2 ring-1 ring-inset ring-line'
          }`}
        >
          {freeOnly && <Icon name="check" size={15} />}
          {t.free}
        </button>
        {filter !== 'all' && (
          <button type="button" onClick={() => setFilter('all')} className="text-sm font-semibold text-brand-ink hover:underline">
            {t.all}
          </button>
        )}
      </div>

      {/* Аудитория — подростки, и часть объявлений размещают посторонние: предупреждение тут же, а не в правилах. */}
      <p className="mt-4 flex items-start gap-2 rounded-[var(--radius-control)] bg-gold-soft px-3.5 py-2.5 text-sm text-gold-ink">
        <Icon name="shieldCheck" size={17} className="mt-px shrink-0" />
        {t.safety}
      </p>

      {sorted.length === 0 ? (
        <div className="mt-6">
          <EmptyState icon="backpack" title={t.empty} description="" />
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map((listing) => {
            const meta = LISTING_TYPES.find((type) => type.id === listing.type);
            const price =
              listing.price === null
                ? t.free
                : `${listing.price.toLocaleString('ru-RU')} ${t.perLesson}${listing.priceNote ? ` / ${listing.priceNote}` : ''}`;
            return (
              <article
                key={listing.id}
                className="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-[var(--shadow-2)]"
              >
                <div
                  className="relative aspect-[16/8] w-full"
                  style={listing.coverUrl ? undefined : { background: typeBackground(listing.type) }}
                >
                  {listing.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- обложки из Supabase Storage
                    <img src={listing.coverUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center text-white/95">
                      {meta && <Icon name={meta.icon} size={36} strokeWidth={1.6} />}
                    </span>
                  )}
                  <span className="absolute left-2.5 top-2.5 flex gap-1.5">
                    <span className="rounded-md bg-[#0d0c18]/45 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-white backdrop-blur-sm">
                      {meta?.title[lang]}
                    </span>
                    {listing.type === 'external-center' && (
                      <span className="rounded-md bg-gold px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#3a2a06]">
                        {t.ad}
                      </span>
                    )}
                  </span>
                  {listing.verified && (
                    <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-[#0f7f63]">
                      <Icon name="shieldCheck" size={11} />
                      {t.verified}
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-3.5">
                  <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink-900">
                    <Link
                      href={`/marketplace/${listing.id}`}
                      className="outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-brand-500"
                    >
                      {listing.title}
                    </Link>
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-ink-3">
                    {listing.authorName}
                    {listing.authorRole && ` · ${listing.authorRole}`}
                  </p>
                  <p className="mt-2 line-clamp-2 text-sm text-ink-2">{listing.description}</p>
                  {listing.schedule && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-3">
                      <Icon name="clock" size={13} />
                      <span className="truncate">{listing.schedule}</span>
                    </p>
                  )}
                  <div className="mt-auto pt-3">
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5 text-[11px] font-semibold">
                      <span
                        className={`rounded-md px-1.5 py-0.5 ${listing.price === null ? 'bg-ok-soft text-ok' : 'bg-surface-2 text-ink-900'}`}
                      >
                        {price}
                      </span>
                      <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-ink-2">
                        {formatLabel[listing.format]}
                        {listing.location ? ` · ${listing.location}` : ''}
                      </span>
                      {listing.spots !== undefined && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 ${listing.spots > 0 ? 'bg-gold-soft text-gold-ink' : 'bg-hot-soft text-hot'}`}
                        >
                          {listing.spots > 0 ? t.spots(listing.spots) : t.noSpots}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

'use client';

/**
 * «Возможности»: кружки, курсы, помощь старшеклассников и волонтёрство.
 *
 * Слова «маркетплейс» в интерфейсе нет: половина ленты бесплатна, и оно
 * создавало бы ложное ощущение, что здесь всё продаётся. Порядок задан
 * сознательно: проверенное школой и бесплатное стоит выше внешнего и
 * платного. Поднять себя за деньги нельзя.
 */

import { Suspense, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { ListingCard } from '@/components/ListingCard';
import { useStore } from '@/components/StoreProvider';
import { Button, ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { PageHeader } from '@/components/ui/PageHeader';
import { Chip, Segmented } from '@/components/ui/Segmented';
import { SearchField } from '@/components/ui/fields';
import type { Dict } from '@/lib/i18n';
import { LISTING_TYPES, authorRoleText, isFree, type Listing, type ListingType } from '@/lib/listings';
import { ENTER } from '@/lib/motion-config';
import { useSearchParams } from '@/lib/navigation';
import { canPropose } from '@/lib/roles';
import { usePublishedListings } from '@/lib/supabase/listings';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

const TEXT: Dict<{
  title: string;
  subtitle: string;
  place: string;
  search: string;
  types: string;
  all: string;
  free: string;
  online: string;
  quick: string;
  empty: string;
  emptyText: string;
  nothing: string;
  nothingText: string;
  reset: string;
  failTitle: string;
  safety: string;
  safetyAdult: string;
}> = {
  ru: {
    title: 'Возможности',
    subtitle: 'Кружки, курсы, помощь старшеклассников и волонтёрство вокруг школы.',
    place: 'Разместить',
    search: 'Кружок, предмет или автор',
    types: 'Кто предлагает',
    all: 'Все',
    free: 'Бесплатно',
    online: 'Онлайн',
    quick: 'Быстрые фильтры',
    empty: 'Пока пусто',
    emptyText: 'Здесь появятся кружки, курсы и помощь старшеклассников.',
    nothing: 'Ничего не нашлось',
    nothingText: 'Попробуй другое слово или убери фильтры.',
    reset: 'Сбросить фильтры',
    failTitle: 'Объявления не загрузились',
    safety: 'Не переводи деньги вперёд незнакомым людям и не встречайся с ними без взрослых. Сначала расскажи родителям.',
    safetyAdult: 'Не переводите деньги вперёд незнакомым людям и не отпускайте ребёнка на встречу без взрослых.',
  },
  kk: {
    title: 'Мүмкіндіктер',
    subtitle: 'Мектеп айналасындағы үйірмелер, курстар, үлкендердің көмегі және волонтёрлық.',
    place: 'Орналастыру',
    search: 'Үйірме, пән немесе автор',
    types: 'Кім ұсынады',
    all: 'Барлығы',
    free: 'Тегін',
    online: 'Онлайн',
    quick: 'Жылдам сүзгілер',
    empty: 'Әзірге бос',
    emptyText: 'Мұнда үйірмелер, курстар және жоғары сынып оқушыларының көмегі шығады.',
    nothing: 'Ештеңе табылмады',
    nothingText: 'Басқа сөзбен іздеп көр немесе сүзгілерді алып таста.',
    reset: 'Сүзгілерді тазарту',
    failTitle: 'Хабарландырулар жүктелмеді',
    safety: 'Бейтаныс адамдарға ақшаны алдын ала аударма және олармен жалғыз кездеспе. Алдымен ата-анаңа айт.',
    safetyAdult: 'Бейтаныс адамдарға ақшаны алдын ала аудармаңыз және баланы кездесуге ересексіз жібермеңіз.',
  },
  en: {
    title: 'Opportunities',
    subtitle: 'Clubs, courses, peer tutoring and volunteering around the school.',
    place: 'Post an offer',
    search: 'Club, subject or author',
    types: 'Who offers it',
    all: 'All',
    free: 'Free',
    online: 'Online',
    quick: 'Quick filters',
    empty: 'Nothing here yet',
    emptyText: 'Clubs, courses and help from older students will appear here.',
    nothing: 'Nothing found',
    nothingText: 'Try another word or remove the filters.',
    reset: 'Reset filters',
    failTitle: 'Offers did not load',
    safety: 'Never send money upfront to people you do not know, and do not meet them alone. Tell your parents first.',
    safetyAdult: 'Never send money upfront to people you do not know, and do not let a child meet them without an adult.',
  },
};

type TypeFilter = ListingType | 'all';

interface Filters {
  type: TypeFilter;
  free: boolean;
  online: boolean;
  text: string;
}

/* Фильтры живут в адресе, как в афише: вернулся со страницы объявления — подборка на месте. */
function readFilters(params: URLSearchParams): Filters {
  const type = params.get('type');
  return {
    type: LISTING_TYPES.some(({ id }) => id === type) ? (type as ListingType) : 'all',
    free: params.has('free'),
    online: params.has('online'),
    text: (params.get('q') ?? '').slice(0, 80),
  };
}

function writeFilters({ type, free, online, text }: Filters): string {
  const params = new URLSearchParams();
  if (text.trim()) params.set('q', text.trim());
  if (type !== 'all') params.set('type', type);
  if (free) params.set('free', '1');
  if (online) params.set('online', '1');
  return params.toString();
}

export default function MarketplacePage() {
  // Адрес читает useSearchParams, ему нужна граница Suspense.
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Marketplace />
    </Suspense>
  );
}

function ListSkeleton() {
  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:py-10" aria-hidden>
      <Skeleton className="h-11 w-64" />
      <Skeleton className="mt-7 h-[50px] !rounded-full" />
      <Skeleton className="mt-3 h-[52px] w-full max-w-[640px]" />
      <div className="mt-8 grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-28 !rounded-[var(--radius-card)] sm:h-80" />
        ))}
      </div>
    </div>
  );
}

function Marketplace() {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const { profile } = useSchoolAuth();
  const { listings, error, retry } = usePublishedListings();

  const search = useSearchParams().toString();
  const [filters, setFilters] = useState<Filters>(() => readFilters(new URLSearchParams(search)));
  const update = (patch: Partial<Filters>) => setFilters((current) => ({ ...current, ...patch }));
  const written = writeFilters(filters);
  const [seen, setSeen] = useState(search);
  if (search !== seen) {
    setSeen(search);
    if (search !== written) setFilters(readFilters(new URLSearchParams(search)));
  }
  useEffect(() => {
    if (written === window.location.search.slice(1)) return;
    // Печатают — пишем, когда закончили: Safari ограничивает частоту replaceState.
    const id = window.setTimeout(() => {
      window.history.replaceState(null, '', `${window.location.pathname}${written ? `?${written}` : ''}`);
    }, 250);
    return () => window.clearTimeout(id);
  }, [written]);

  // Всё, кроме вида: по этому списку считаются числа на вкладках.
  const suitable = useMemo(() => {
    const words = filters.text.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return (listings ?? []).filter((listing) => {
      if (filters.free && !isFree(listing)) return false;
      if (filters.online && listing.format === 'offline') return false;
      const hay = `${listing.title} ${listing.description} ${listing.authorName} ${listing.category} ${authorRoleText(listing.authorRole, lang)}`.toLocaleLowerCase();
      return words.every((word) => hay.includes(word));
    });
  }, [listings, filters.free, filters.online, filters.text, lang]);

  if (listings === null) return <ListSkeleton />;

  const header = (
    <PageHeader
      title={t.title}
      text={t.subtitle}
      action={canPropose(profile?.role) ? { href: '/marketplace/new', label: t.place } : undefined}
    />
  );

  if (error) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:py-10">
        {header}
        <div className="mt-6">
          <LoadFailed title={t.failTitle} onRetry={retry} guestCasual />
        </div>
      </div>
    );
  }

  const rank = (listing: Listing) => (listing.verified ? 0 : 2) + (isFree(listing) ? 0 : 1);
  const visible = suitable
    .filter((listing) => filters.type === 'all' || listing.type === filters.type)
    .sort((a, b) => rank(a) - rank(b));
  const count = (type: TypeFilter) => (type === 'all' ? suitable.length : suitable.filter((listing) => listing.type === type).length);
  const type = LISTING_TYPES.find(({ id }) => id === filters.type);
  const about = type?.description[lang];
  const filtered = filters.type !== 'all' || filters.free || filters.online || filters.text.trim() !== '';

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:py-10">
      {header}

      {listings.length > 0 && (
        <>
          <SearchField className="mt-6 sm:mt-7" label={t.search} value={filters.text} onChange={(text) => update({ text })} maxLength={80} />

          <div className="aj-rail -mx-4 mt-3 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
            <Segmented
              label={t.types}
              value={filters.type}
              onChange={(type) => update({ type })}
              options={[
                { value: 'all' as TypeFilter, label: t.all, count: count('all') },
                ...LISTING_TYPES.map(({ id, title }) => ({ value: id as TypeFilter, label: title[lang], count: count(id) })),
              ]}
              className="w-max"
            />
          </div>

          <div role="group" aria-label={t.quick} className="mt-3 flex flex-wrap items-center gap-2">
            <Chip selected={filters.free} onClick={() => update({ free: !filters.free })} icon="check">
              {t.free}
            </Chip>
            <Chip selected={filters.online} onClick={() => update({ online: !filters.online })} icon="globe">
              {t.online}
            </Chip>
            {about && (
              <p key={filters.type} className="aj-rise min-w-0 basis-full pt-1 text-[15px] text-ink-2 sm:basis-auto sm:pl-2 sm:pt-0">
                {about}
              </p>
            )}
          </div>
        </>
      )}

      {visible.length === 0 ? (
        <div className="mt-8">
          {filtered && listings.length > 0 ? (
            <EmptyState
              icon="search"
              title={t.nothing}
              description={t.nothingText}
              action={
                <Button variant="secondary" onClick={() => setFilters({ type: 'all', free: false, online: false, text: '' })}>
                  {t.reset}
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon="backpack"
              title={t.empty}
              description={t.emptyText}
              action={canPropose(profile?.role) ? <ButtonLink href="/marketplace/new">{t.place}</ButtonLink> : undefined}
            />
          )}
        </div>
      ) : (
        <section className="mt-7">
          <h2 className="sr-only">{type?.title[lang] ?? t.all}</h2>
          <motion.div layout="position" className="grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            <AnimatePresence mode="popLayout" initial={false}>
              {visible.map((listing) => (
                <motion.div
                  key={listing.id}
                  layout="position"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
                  transition={ENTER}
                  className="h-full min-w-0"
                >
                  <ListingCard listing={listing} lang={lang} morph />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        </section>
      )}

      {/* Аудитория — подростки, и часть объявлений размещают посторонние: предупреждение тут же, а не в правилах. */}
      {listings.length > 0 && (
        <p className="mt-8 flex max-w-3xl items-start gap-2.5 text-[15px] leading-snug text-ink-2">
          <Icon name="shieldCheck" size={20} className="mt-px shrink-0 text-gold-ink" />
          {profile && profile.role !== 'student' ? t.safetyAdult : t.safety}
        </p>
      )}
    </div>
  );
}

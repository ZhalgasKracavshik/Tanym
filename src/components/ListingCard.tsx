'use client';

/**
 * Карточка «Возможностей»: та же геометрия, что у события афиши.
 *
 * «auto»: строка на телефоне, карточка с картинкой от sm. «card» — всегда
 * карточка, для предпросмотра в форме. Цена стоит первой: для ученика это
 * первый вопрос. Реклама внешних центров подписана всегда.
 */

import { ViewTransition, type ReactNode } from 'react';
import { listingShot } from '@/lib/cityShot';
import type { Dict, Language } from '@/lib/i18n';
import { LISTING_TYPES, authorRoleText, isFree, priceText, type Listing } from '@/lib/listings';
import Link from '@/lib/navigation';
import { pluralRu } from '@/lib/plural';
import { glue } from '@/lib/typo';
import { CityArt } from './city/CityArt';
import { CoverPhoto } from './CoverPhoto';
import { Icon } from './Icon';

const TEXT: Dict<{ ad: string; verified: string; online: string; offline: string; both: string; spots: (n: number) => string; noSpots: string }> = {
  ru: {
    ad: 'Реклама',
    verified: 'Проверено школой',
    online: 'Онлайн',
    offline: 'Очно',
    both: 'Очно и онлайн',
    spots: (n) => `${n} ${pluralRu(n, 'место', 'места', 'мест')}`,
    noSpots: 'Мест нет',
  },
  kk: {
    ad: 'Жарнама',
    verified: 'Мектеп тексерген',
    online: 'Онлайн',
    offline: 'Офлайн',
    both: 'Офлайн және онлайн',
    spots: (n) => `${n} орын`,
    noSpots: 'Орын жоқ',
  },
  en: {
    ad: 'Ad',
    verified: 'Checked by school',
    online: 'Online',
    offline: 'In person',
    both: 'In person and online',
    spots: (n) => `${n} ${n === 1 ? 'spot' : 'spots'}`,
    noSpots: 'No spots left',
  },
};

/** «Онлайн», «Алматы, Абая 10» или «Очно и онлайн · Алматы». */
export function listingPlace(listing: Pick<Listing, 'format' | 'location'>, lang: Language): string {
  const t = TEXT[lang];
  const place = listing.location?.trim() ?? '';
  if (listing.format === 'offline') return place || t.offline;
  // «Где: онлайн» повторяло бы формат.
  return place && !/^(онлайн|online)$/i.test(place) ? `${t[listing.format]} · ${place}` : t[listing.format];
}

export function spotsText(spots: number, lang: Language): string {
  return spots > 0 ? TEXT[lang].spots(spots) : TEXT[lang].noSpots;
}

export function ListingCover({
  listing,
  morph = false,
  whole = false,
  sizes,
  className = '',
  children,
}: {
  listing: Pick<Listing, 'id' | 'type' | 'title' | 'category' | 'coverUrl'>;
  /** Картинка карточки перетекает в шапку страницы объявления. */
  morph?: boolean;
  whole?: boolean;
  /** Ширина картинки на экране, как у <img sizes>: мелкой плитке хватит лёгкой копии. */
  sizes?: string;
  className?: string;
  children?: ReactNode;
}) {
  const city = <CityArt shot={listingShot(listing)} sizes={sizes} under={whole} className="h-full w-full" imgClassName="aj-zoom" />;
  const picture = (
    <span className="absolute inset-0 block overflow-hidden rounded-[inherit]">
      {listing.coverUrl ? <CoverPhoto src={listing.coverUrl} whole={whole} fallback={city} /> : city}
    </span>
  );
  return (
    <div className={`relative overflow-hidden ${className}`}>
      {morph ? (
        <ViewTransition name={`listing-${listing.id}`} share="morph" default="none">
          {picture}
        </ViewTransition>
      ) : (
        picture
      )}
      {children}
    </div>
  );
}

const LAYOUT = {
  card: {
    card: 'flex flex-col',
    cover: 'aspect-[16/9] w-full rounded-t-[var(--radius-card)]',
    sizes: '400px',
    badge: 'flex',
    line: 'hidden',
    body: 'flex flex-1 flex-col p-5',
    title: 'text-[17px] line-clamp-3',
    author: 'line-clamp-1',
    foot: 'mt-auto pt-4',
    price: 'text-[17px]',
    extra: '',
  },
  auto: {
    card: 'flex gap-3.5 p-2.5 sm:flex-col sm:gap-0 sm:p-0',
    cover: 'w-24 self-stretch rounded-2xl sm:aspect-[16/9] sm:w-full sm:self-auto sm:rounded-b-none sm:rounded-t-[var(--radius-card)]',
    sizes: '(min-width: 640px) 400px, 96px',
    badge: 'hidden sm:flex',
    line: 'sm:hidden',
    body: 'py-1.5 pr-2 sm:flex sm:flex-1 sm:flex-col sm:p-5',
    title: 'text-[15px] line-clamp-2 sm:text-[17px] sm:line-clamp-3',
    author: 'hidden sm:line-clamp-1',
    foot: 'mt-1.5 sm:mt-auto sm:pt-4',
    price: 'text-[14px] sm:text-[17px]',
    extra: 'max-sm:hidden',
  },
} as const;

export function ListingCard({ listing, lang, variant = 'auto', morph = false }: { listing: Listing; lang: Language; variant?: 'card' | 'auto'; morph?: boolean }) {
  const t = TEXT[lang];
  const css = LAYOUT[variant];
  const kind = LISTING_TYPES.find(({ id }) => id === listing.type)?.one[lang] ?? '';
  const ad = listing.type === 'external-center';
  const author = [listing.authorName, authorRoleText(listing.authorRole, lang)].filter(Boolean).join(', ');
  const facts = [listing.schedule, listingPlace(listing, lang)].filter(Boolean).join(' · ');

  return (
    <article className={`aj-card relative h-full min-w-0 rounded-[var(--radius-card)] bg-surface ${css.card}`}>
      <ListingCover listing={listing} morph={morph} sizes={css.sizes} className={`shrink-0 ${css.cover}`}>
        <span className={`absolute left-3 top-3 h-8 items-center gap-2 rounded-full bg-glass px-3 text-[13px] font-bold text-ink backdrop-blur-md ${css.badge}`}>
          {kind}
          {ad && <span className="border-l border-ink/20 pl-2 text-ink-2">{t.ad}</span>}
        </span>
      </ListingCover>

      <div className={`min-w-0 flex-1 ${css.body}`}>
        <p className={`mb-1 truncate text-[12.5px] font-semibold leading-4 text-ink-3 ${css.line}`}>{ad ? `${t.ad} · ${kind}` : kind}</p>
        <h3 className={`font-bold leading-[1.28] tracking-[-0.01em] text-ink ${css.title}`}>
          <Link
            href={`/marketplace/${listing.id}`}
            className="outline-none after:absolute after:inset-0 after:z-[1] after:rounded-[var(--radius-card)] focus-visible:after:ring-2 focus-visible:after:ring-brand"
          >
            {glue(listing.title)}
          </Link>
        </h3>
        {author && <p className={`mt-1.5 text-[13.5px] text-ink-3 ${css.author}`}>{author}</p>}
        <div className={css.foot}>
          <p className={`flex items-baseline justify-between gap-3 font-bold leading-snug ${css.price}`}>
            <span className={`min-w-0 truncate ${isFree(listing) ? 'text-ok' : 'text-ink'}`}>{priceText(listing, lang)}</span>
            {listing.spots !== undefined && (
              <span className={`shrink-0 text-[13px] font-semibold ${listing.spots > 0 ? 'text-ink-2' : 'text-hot'}`}>{spotsText(listing.spots, lang)}</span>
            )}
          </p>
          {facts && <p className="mt-1 truncate text-[13px] text-ink-2">{facts}</p>}
          {listing.verified && (
            <p className={`mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-ok ${css.extra}`}>
              <Icon name="shieldCheck" size={15} className="shrink-0" />
              {t.verified}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

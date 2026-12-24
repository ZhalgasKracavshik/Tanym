'use client';

/**
 * «Мой город» в кабинете: живой 3D-город ученика с настоящими зданиями.
 *
 * Пока 3D загружается (или его нет в браузере), на месте стоит картинка
 * города того же уровня. Карточка целиком ведёт в /city.
 */

import Link from '@/lib/navigation';
import type { Dict, Language } from '@/lib/i18n';
import { pluralRu } from '@/lib/plural';
import { useMyCity } from '@/lib/supabase/myCity';
import { CityArt, type CityShot } from './city/CityArt';
import { LiveCity } from './city/LiveCity';
import { Icon } from './Icon';

const TEXT: Dict<{
  title: string;
  empty: string;
  progress: (districts: number, awards: number) => string;
  pending: (n: number) => string;
  open: string;
}> = {
  ru: {
    title: 'Мой город',
    empty: 'Первая подтверждённая награда построит здесь здание',
    progress: (d, a) => `${d} из 7 районов, ${a} ${pluralRu(a, 'награда', 'награды', 'наград')}`,
    pending: (n) => `${n} на проверке`,
    open: 'Зайти в город',
  },
  kk: {
    title: 'Менің қалам',
    empty: 'Алғашқы расталған марапат осында ғимарат тұрғызады',
    progress: (d, a) => `7 ауданның ${d}-і, ${a} марапат`,
    pending: (n) => `${n} тексерілуде`,
    open: 'Қалаға кіру',
  },
  en: {
    title: 'My city',
    empty: 'Your first confirmed award will raise a building here',
    progress: (d, a) => `${d} of 7 districts, ${a} ${a === 1 ? 'award' : 'awards'}`,
    pending: (n) => `${n} under review`,
    open: 'Enter the city',
  },
};

const EMPTY = [0, 0, 0, 0, 0, 0, 0, 1];
/** Смотрим чуть выше города: сверху остаётся море, и подпись стоит на нём, а не на деревьях. */
const VIEW = { angle: 0.39, incline: 0.62, zoom: 1.28, aim: [0, 6, 0] as [number, number, number] };

export function MyCityCard({ lang, className = '' }: { lang: Language; className?: string }) {
  const t = TEXT[lang];
  const { city, settled } = useMyCity();
  const tiers = city?.tiers ?? EMPTY;
  const level = Math.min(3, Math.max(...tiers.slice(0, 7)));
  return (
    <Link
      href="/city"
      prefetch={false}
      className={`aj-card group relative isolate flex min-h-[340px] flex-col justify-between overflow-hidden rounded-[28px] bg-sea p-5 outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${className}`}
    >
      <span aria-hidden className="absolute inset-0 -z-10">
        {settled && <CityArt shot={`grow${level}` as CityShot} sizes="(min-width: 1024px) 640px, 92vw" className="aj-fade absolute inset-0" />}
        <LiveCity tiers={tiers} view={VIEW} always />
        <span className="absolute inset-0 bg-[linear-gradient(180deg,var(--haze)_18%,transparent_46%)]" />
      </span>
      <span>
        <span className="block font-display text-[26px] font-extrabold leading-none tracking-[-0.03em] text-ink">{t.title}</span>
        <span className="mt-2 block max-w-[28ch] text-[15px] font-semibold text-ink">
          {city && city.awards === 0 ? t.empty : city ? t.progress(city.districts, city.awards) : ' '}
        </span>
      </span>
      <span className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <span className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-glass px-4 sm:px-5 text-[15px] font-bold text-ink backdrop-blur-md">
          {t.open}
          <Icon name="arrow-right" size={17} className="transition-transform duration-200 group-hover:translate-x-1 max-[379px]:hidden" />
        </span>
        {city && city.pending > 0 && (
          <span className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-gold px-3 text-[13px] font-bold text-[#3a2500]">
            <Icon name="clock" size={15} className="max-[379px]:hidden" />
            {t.pending(city.pending)}
          </span>
        )}
      </span>
    </Link>
  );
}

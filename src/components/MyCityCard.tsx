'use client';

/**
 * «Мой город» в кабинете: живой 3D-город ученика с настоящими зданиями.
 *
 * Пока 3D загружается (или его нет в браузере), на месте стоит картинка
 * города того же уровня. Карточка целиком ведёт в /city.
 *
 * Администратор подтвердил результат, и карточка показывает именно это: сначала
 * город, каким он был, потом камера летит к зданию, и оно вырастает на глазах.
 * Без 3D вместо этого появляется снимок здания. Один раз для каждого ответа.
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useInView } from 'framer-motion';
import type { CityView } from '@/app/[lang]/city/scene';
import { celebrate } from '@/lib/celebrate';
import { districtFor } from '@/lib/city';
import { buildingShot } from '@/lib/cityShot';
import Link from '@/lib/navigation';
import type { Dict, Language } from '@/lib/i18n';
import { pluralEn, pluralRu } from '@/lib/plural';
import type { MyCity } from '@/lib/supabase/myCity';
import { glue } from '@/lib/typo';
import { CityArt, type CityShot } from './city/CityArt';
import { FACE, LiveCity } from './city/LiveCity';
import { Icon } from './Icon';

const TEXT: Dict<{
  title: string;
  empty: string;
  progress: (districts: number, awards: number) => string;
  pending: (n: number) => string;
  open: string;
  grown: (n: number) => string;
  /** Подтвердили сразу несколько: здесь название самого свежего. */
  andMore: (title: string, n: number) => string;
  points: (n: number) => string;
}> = {
  ru: {
    title: 'Мой город',
    empty: 'Первая подтверждённая награда построит здесь здание',
    progress: (d, a) => `${d} из 7 районов, ${a} ${pluralRu(a, 'награда', 'награды', 'наград')}`,
    pending: (n) => `${n} на проверке`,
    open: 'Зайти в город',
    grown: (n) => (n > 1 ? `Подтвердили ${n}\u00a0${pluralRu(n, 'результат', 'результата', 'результатов')}` : 'Результат подтверждён'),
    andMore: (title, n) => `${title} и ещё\u00a0${n}`,
    points: (n) => `+${n} ${pluralRu(n, 'балл', 'балла', 'баллов')}`,
  },
  kk: {
    title: 'Менің қалам',
    empty: 'Алғашқы расталған марапат осында ғимарат тұрғызады',
    progress: (d, a) => `7 ауданның ${d}-і, ${a} марапат`,
    pending: (n) => `${n} тексерілуде`,
    open: 'Қалаға кіру',
    grown: (n) => (n > 1 ? `${n} нәтиже расталды` : 'Нәтиже расталды'),
    andMore: (title, n) => `${title} және тағы\u00a0${n}`,
    points: (n) => `+${n} балл`,
  },
  en: {
    title: 'My city',
    empty: 'Your first confirmed award will raise a building here',
    progress: (d, a) => `${d} of 7 districts, ${a} ${a === 1 ? 'award' : 'awards'}`,
    pending: (n) => `${n} under review`,
    open: 'Enter the city',
    grown: (n) => (n > 1 ? `${n} results confirmed` : 'Result confirmed'),
    andMore: (title, n) => `${title} and ${n} more`,
    points: (n) => `+${n} ${pluralEn(n, 'point', 'points')}`,
  },
};

const EMPTY = [0, 0, 0, 0, 0, 0, 0, 1];
/** Смотрим чуть выше города: сверху остаётся море, и подпись стоит на нём, а не на деревьях. */
const VIEW: CityView = { angle: 0.39, incline: 0.62, zoom: 1.28, aim: [0, 6, 0] };
/** Одно здание крупно: между подписью сверху и кнопкой снизу. */
const closeUp = (site: number, { w, h }: Box): CityView => ({ site, angle: FACE[site], incline: 0.5, fit: [w * 0.94, h * 0.62], place: [0.5, 0.57] });

interface Box {
  w: number;
  h: number;
}

/** Сколько смотрим на прежний город, прежде чем полететь к зданию. */
const BEFORE_MS = 900;
/** Сколько ждём 3D, прежде чем показать снимок здания. */
const PATIENCE_MS = 6000;

const PILL = 'inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-gold px-3 text-[13px] font-bold text-[#3a2500]';

export function MyCityCard({
  lang,
  city,
  settled,
  onSeen,
  className = '',
}: {
  lang: Language;
  city: MyCity | null;
  /** Ответ о городе пришёл, даже если это отказ. */
  settled: boolean;
  /** Ученик увидел новые здания. */
  onSeen: (ids: string[]) => void;
  className?: string;
}) {
  const t = TEXT[lang];
  const card = useRef<HTMLAnchorElement>(null);
  const inView = useInView(card, { amount: 0.6 });
  const [live, setLive] = useState(false);
  /** Здание выросло. Размер карточки снят в этот момент: по нему камера выбирает, насколько приблизиться. */
  const [risen, setRisen] = useState<Box | null>(null);

  const grown = city?.grown ?? [];
  const award = grown[0];
  const site = award ? districtFor(award.category, award.title) : -1;
  const fresh = grown.map((row) => row.id).join(' ');
  const points = grown.reduce((sum, row) => sum + row.points, 0);

  useEffect(() => {
    if (!fresh || risen || !inView) return;
    const timer = window.setTimeout(
      () => setRisen({ w: card.current?.clientWidth ?? 360, h: card.current?.clientHeight ?? 340 }),
      live ? BEFORE_MS : PATIENCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [fresh, risen, inView, live]);

  // Салют в тот миг, когда здание встаёт в полный рост. Ушли раньше — покажем в следующий раз.
  useEffect(() => {
    if (!fresh || !risen) return;
    const cheer = window.setTimeout(() => void celebrate(card.current), 750);
    const seen = window.setTimeout(() => onSeen(fresh.split(' ')), 2500);
    return () => {
      window.clearTimeout(cheer);
      window.clearTimeout(seen);
    };
  }, [fresh, risen, onSeen]);

  const tiers = !city ? EMPTY : award && !risen ? city.before : city.tiers;
  // На картинках застроены все районы сразу. Пока их мало, честнее пустой город:
  // настоящие здания встанут на него вместе с 3D, а не исчезнут.
  const districts = tiers.slice(0, 7);
  const level = districts.filter(Boolean).length < 5 ? 0 : Math.min(3, Math.max(...districts));

  return (
    <Link
      ref={card}
      href={award ? `/city?site=${site}` : '/city'}
      prefetch={false}
      className={`aj-card group relative isolate flex min-h-[340px] flex-col justify-between overflow-hidden rounded-[28px] bg-sea p-5 outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${className}`}
    >
      <span aria-hidden className="absolute inset-0 -z-10">
        {settled && <CityArt shot={`grow${level}` as CityShot} sizes="(min-width: 1024px) 640px, 92vw" className="aj-fade absolute inset-0" />}
        {award && risen && !live && <CityArt shot={buildingShot(site)} sizes="(min-width: 1024px) 640px, 92vw" className="aj-fade absolute inset-0" />}
        <LiveCity tiers={tiers} view={award && risen ? closeUp(site, risen) : VIEW} always onLive={setLive} />
        <span className="absolute inset-0 bg-[linear-gradient(180deg,var(--haze)_18%,transparent_46%)]" />
      </span>
      <span>
        <span className="block font-display text-[26px] font-extrabold leading-none tracking-[-0.03em] text-ink">{award ? t.grown(grown.length) : t.title}</span>
        <span className={`mt-2 block text-[15px] font-semibold text-ink ${award ? 'line-clamp-2 leading-snug' : 'max-w-[28ch]'}`}>
          {award
            ? glue(grown.length > 1 ? t.andMore(award.title, grown.length - 1) : award.title)
            : city && city.awards === 0
              ? t.empty
              : city
                ? t.progress(city.districts, city.awards)
                : ' '}
        </span>
      </span>
      <span className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <span className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-glass px-4 sm:px-5 text-[15px] font-bold text-ink backdrop-blur-md">
          {t.open}
          <Icon name="arrow-right" size={17} className="transition-transform duration-200 group-hover:translate-x-1 max-[379px]:hidden" />
        </span>
        {award ? (
          // Баллы приходят вместе с салютом: --i 16 — это 720 мс после старта роста.
          risen && points > 0 && (
            <span className={`aj-pop ${PILL}`} style={{ '--i': 16 } as CSSProperties}>
              {t.points(points)}
            </span>
          )
        ) : city && city.pending > 0 ? (
          <span className={PILL}>
            <Icon name="clock" size={15} className="max-[379px]:hidden" />
            {t.pending(city.pending)}
          </span>
        ) : null}
      </span>
    </Link>
  );
}

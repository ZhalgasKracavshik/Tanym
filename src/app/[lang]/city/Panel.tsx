'use client';

/**
 * Панель районов: список и один район. На телефоне это шторка снизу,
 * город над ней остаётся виден; её можно потянуть вверх и смахнуть вниз.
 * На широком экране — колонка справа.
 */

import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { CITY_CATEGORIES, type CityEntry, type cityProgress } from '@/lib/city';
import { formatEventDate, type SchoolEvent } from '@/lib/events';
import Link from '@/lib/navigation';
import type { Language } from '@/lib/types';
import { useMedia } from '@/lib/useMedia';
import { useSheetDrag } from '@/lib/useSheetDrag';
import { copy } from './copy';
import { Tool } from './Tool';
import s from './city.module.css';

/** Та же граница, с которой камера ставит здание над шторкой (scene.js). */
const SHEET = '(max-width: 720px)';
const TOWER = 7;

export const SITE_ICONS: IconName[] = ['cap', 'star', 'code', 'palette', 'trophy', 'biology', 'heart', 'building'];

/** Ссылка на форму: направление района выбрано заранее. */
export const submitHref = (site: number) => {
  const category = CITY_CATEGORIES[site];
  return category ? `/city/submit?category=${category}` : '/city/submit';
};

function Level({ value, label }: { value: number; label: string }) {
  return (
    <span className={s.level} role="img" aria-label={label}>
      {[1, 2, 3].map((n) => (
        <i key={n} data-lit={value >= n || undefined} />
      ))}
    </span>
  );
}

export function Panel({
  language,
  selected,
  stats,
  entries,
  events,
  fallback,
  onSelect,
  onClose,
  format,
}: {
  language: Language;
  /** Номер участка или -1 для списка районов. */
  selected: number;
  stats: ReturnType<typeof cityProgress>;
  entries: CityEntry[];
  /** Открытые события, чей результат построит район; null — район не выбран или афиша не загрузилась. */
  events: SchoolEvent[] | null;
  /** 3D не открылось: панель занимает экран и не закрывается. */
  fallback: boolean;
  onSelect: (site: number) => void;
  onClose: () => void;
  format: (entry: CityEntry) => string;
}) {
  const t = copy[language];
  const sheet = useMedia(SHEET) && !fallback;
  const root = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const site = selected >= 0;
  const tier = site ? stats.tiers[selected] : 0;

  // Программа чтения с экрана узнаёт, что открылось; содержимое всегда с начала.
  useEffect(() => {
    if (!fallback) root.current?.focus({ preventScroll: true });
    if (body.current) body.current.scrollTop = 0;
  }, [selected, fallback]);

  // Вверх — развернуть, вниз — свернуть, ещё ниже — закрыть.
  const grip = useSheetDrag(root, {
    enabled: () => sheet,
    onRelease: (shift, speed) => {
      if (shift > 90 || (shift > 20 && speed > 0.5)) {
        if (full && shift < 260) setFull(false);
        else onClose();
      } else if (shift < -30) setFull(true);
    },
  });

  const away = sheet ? { y: '108%' } : { x: 32, opacity: 0 };

  return (
    <motion.aside
      ref={root}
      tabIndex={-1}
      className={fallback ? s.fallback : s.panel}
      data-full={full || undefined}
      aria-label={site ? t.sites[selected] : t.districts}
      initial={fallback ? false : away}
      animate={sheet ? { y: 0 } : { x: 0, opacity: 1 }}
      exit={{ ...away, transition: { duration: 0.2, ease: 'easeIn' } }}
      transition={{ type: 'spring', stiffness: 380, damping: 38 }}
    >
      <header className={s.head} {...grip}>
        {!fallback && (
          <button type="button" className={s.grip} onClick={() => setFull(!full)} aria-label={t.expand} aria-expanded={full}>
            <i />
          </button>
        )}
        {site ? (
          <>
            <button type="button" className={s.toList} onClick={() => onSelect(-1)}>
              <Icon name="chevron-left" size={18} />
              {t.allDistricts}
            </button>
            <span className={s.steps}>
              <Tool icon="chevron-left" label={t.previous} onClick={() => onSelect((selected + TOWER) % (TOWER + 1))} />
              <Tool icon="chevron-right" label={t.next} onClick={() => onSelect((selected + 1) % (TOWER + 1))} />
            </span>
          </>
        ) : (
          <h2>{t.districts}</h2>
        )}
        {!fallback && <Tool icon="close" label={t.close} onClick={onClose} side="left" />}
      </header>

      <div ref={body} className={s.body}>
        <div key={selected} className={s.swap}>
          {fallback && !site && (
            <p role="status" className={s.note}>
              {t.unavailable}
            </p>
          )}
          {site ? (
            <>
              <div className={s.site}>
                <span className={s.tile}>
                  <Icon name={SITE_ICONS[selected]} size={24} />
                </span>
                <span>
                  <h2>{t.sites[selected]}</h2>
                  <small>{t.topics[selected]}</small>
                </span>
              </div>
              <p className={s.rank}>
                <Level value={tier} label={t.level(tier)} />
                <b aria-hidden>{t.level(tier)}</b>
              </p>
              <p>
                {selected !== TOWER
                  ? t.grow[tier]
                  : tier === 3
                    ? t.towerTop
                    : t.tower((tier === 1 ? 3 : 6) - stats.districts, (tier === 1 ? 30 : 100) - stats.points)}
              </p>
            </>
          ) : (
            <>
              <p className={s.summary}>
                {t.opened(stats.districts)}
                {stats.points > 0 && ` · ${t.points(stats.points)}`}
              </p>
              <ul className={s.list}>
                {t.sites.map((name, i) => (
                  <li key={name}>
                    <button type="button" onClick={() => onSelect(i)}>
                      <span className={s.tile} data-open={stats.tiers[i] > 0 || undefined}>
                        <Icon name={SITE_ICONS[i]} size={20} />
                      </span>
                      <span>
                        <b>{name}</b>
                        <small>{t.topics[i]}</small>
                      </span>
                      <Level value={stats.tiers[i]} label={t.level(stats.tiers[i])} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {events && (
            <>
              <h3>{t.find}</h3>
              {events.length ? (
                <ul className={s.events}>
                  {events.map((event) => (
                    <li key={event.id}>
                      <Link href={`/events/${event.id}`} prefetch={false} data-press>
                        <span>
                          <b>{event.title}</b>
                          <small>{t.until(formatEventDate(event.registrationDeadline, language))}</small>
                        </span>
                        <Icon name="arrow-right" size={17} />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  {t.findEmpty}{' '}
                  <Link href="/events" prefetch={false} className={s.link}>
                    {t.findAll}
                  </Link>
                </p>
              )}
            </>
          )}

          {(entries.length > 0 || site) && <h3>{t.mine}</h3>}
          {site && !entries.length && <p>{t.mineEmpty}</p>}
          {entries.length > 0 && (
            <ol className={s.entries}>
              {[...entries].reverse().map((entry, i) => (
                <li key={`${entry.date}-${entry.title}-${i}`}>
                  <span className={s.mark} data-verified={entry.source === 'portfolio' || undefined}>
                    <Icon name={entry.source === 'portfolio' ? 'check' : 'flag'} size={15} strokeWidth={2.2} />
                  </span>
                  <span>
                    <b>{entry.title}</b>
                    <small>
                      {format(entry)}, {entry.source === 'portfolio' ? t.verified(t.points(entry.points)) : t.personal}
                    </small>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      <footer className={s.foot}>
        <Link href={submitHref(selected)} prefetch={false} data-press className={s.action}>
          <Icon name="plus" size={18} strokeWidth={2.2} />
          {t.submit}
        </Link>
      </footer>
    </motion.aside>
  );
}

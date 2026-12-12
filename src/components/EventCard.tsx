'use client';

/**
 * Карточка события в виде билета.
 *
 * Слева корешок с датой закрытия регистрации: крупное число, месяц и
 * подпись «заявки до». Его отделяет пунктир перфорации с двумя вырезами.
 * Справа вид события, название, место и классы, а в углу плашка дней.
 *
 *  - «card»: высокий билет для сетки на ПК, с организатором и плашками.
 *  - «row»: компактный билет для списка на телефоне.
 *  - «auto»: строка на телефоне, плитка от sm.
 *
 * Цвет здесь означает только срочность. Корешок ярко-лаймовый, когда до
 * закрытия три дня и меньше, бледно-лаймовый, пока запись открыта, и серый,
 * когда она закрыта. Плашка дней красная до трёх дней, жёлтая до недели.
 * Вся карточка одна ссылка (растянутая ссылка заголовка), «сохранить»
 * отдельная кнопка поверх: отметить можно, не открывая событие.
 */

import { useState } from 'react';
import Link from 'next/link';
import {
  EVENT_KIND,
  daysLeftUntil,
  eventStatus,
  gradesLabel,
  type SchoolEvent,
} from '@/lib/events';
import type { Dict, Language } from '@/lib/i18n';
import { pluralRu } from '@/lib/plural';
import { Icon } from './Icon';
import { KIND_COLOR } from './EventCover';

const TEXT: Dict<{
  days: (n: number) => string;
  lastDay: string;
  stub: string;
  closed: string;
  past: string;
  online: string;
  free: string;
  verified: string;
  save: string;
  saved: string;
  saveLogin: string;
  gradeShort: string;
}> = {
  ru: {
    days: (n) => `${n} ${pluralRu(n, 'день', 'дня', 'дней')}`,
    lastDay: 'сегодня',
    stub: 'заявки до',
    closed: 'Запись закрыта',
    past: 'Прошло',
    online: 'Онлайн',
    free: 'Бесплатно',
    verified: 'Сверено',
    save: 'Сохранить',
    saved: 'Сохранено',
    saveLogin: 'Войдите, чтобы сохранить',
    gradeShort: 'кл',
  },
  kk: {
    days: (n) => `${n} күн`,
    lastDay: 'бүгін',
    stub: 'өтінім',
    closed: 'Тіркеу жабық',
    past: 'Өтті',
    online: 'Онлайн',
    free: 'Тегін',
    verified: 'Тексерілді',
    save: 'Сақтау',
    saved: 'Сақталды',
    saveLogin: 'Сақтау үшін кіріңіз',
    gradeShort: 'сын',
  },
  en: {
    days: (n) => `${n} ${n === 1 ? 'day' : 'days'}`,
    lastDay: 'today',
    stub: 'apply by',
    closed: 'Sign-up closed',
    past: 'Past',
    online: 'Online',
    free: 'Free',
    verified: 'Verified',
    save: 'Save',
    saved: 'Saved',
    saveLogin: 'Log in to save',
    gradeShort: 'gr.',
  },
};

function monthShort(iso: string, lang: Language) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return { day: '—', month: '' };
  const locale = lang === 'en' ? 'en-GB' : lang === 'kk' ? 'kk-KZ' : 'ru-RU';
  const month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, d, 12)))
    .replace('.', '')
    .slice(0, 3);
  return { day: String(d).padStart(2, '0'), month };
}

/** Плашка «сколько дней осталось». Цвет означает срочность. */
export function DaysChip({ days, lang, className = '' }: { days: number; lang: Language; className?: string }) {
  const t = TEXT[lang];
  if (days < 0) return null;
  const tone = days <= 3 ? 'bg-hot text-white' : days <= 7 ? 'bg-gold text-[#3d3000]' : 'bg-surface-2 text-ink-2';
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-bold leading-none tabular-nums ${tone} ${className}`}
    >
      {days === 0 ? t.lastDay : t.days(days)}
    </span>
  );
}

function SaveButton({
  saved,
  onToggle,
  lang,
  eventId,
  compact,
}: {
  saved: boolean | null;
  onToggle?: () => void;
  lang: Language;
  eventId: string;
  compact: boolean;
}) {
  const t = TEXT[lang];
  // «Впрыгивание» звезды только в момент сохранения, не при каждом рендере.
  const [pop, setPop] = useState(false);
  const size = compact ? 'h-10 w-10' : 'h-11 w-11';
  // relative z-10: поверх растянутой ссылки заголовка.
  if (saved === null) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/events/${eventId}`)}`}
        aria-label={t.saveLogin}
        title={t.saveLogin}
        className={`t-lift relative z-10 flex ${size} shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-2 hover:text-ink-900`}
      >
        <Icon name="star" size={16} />
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        if (!saved) setPop(true);
        onToggle?.();
      }}
      onAnimationEnd={() => setPop(false)}
      aria-pressed={saved}
      aria-label={saved ? t.saved : t.save}
      title={saved ? t.saved : t.save}
      className={`t-lift relative z-10 flex ${size} shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ink ${
        saved ? 'bg-marker text-on-marker' : 'bg-surface-2 text-ink-2 hover:text-ink-900'
      } ${pop ? 't-pop' : ''}`}
    >
      <Icon name="star" size={16} className={saved ? 'fill-current' : ''} />
    </button>
  );
}

/** Корешок билета с датой и пунктир перфорации с вырезами. */
function Stub({ iso, lang, tone, wide }: { iso: string; lang: Language; tone: 'hot' | 'open' | 'off'; wide: boolean }) {
  const t = TEXT[lang];
  const { day, month } = monthShort(iso, lang);
  const bg = tone === 'hot' ? 'bg-marker text-on-marker' : tone === 'open' ? 'bg-brand-soft text-brand-ink' : 'bg-surface-2 text-ink-3';
  return (
    <div
      className={`relative flex shrink-0 flex-col items-center justify-center rounded-l-[var(--radius-card)] text-center leading-none ${bg} ${
        wide ? 'w-[92px] py-5' : 'w-[72px] py-3'
      }`}
    >
      <span className={`font-display font-extrabold tabular-nums tracking-[-0.04em] ${wide ? 'text-[34px]' : 'text-[26px]'}`}>{day}</span>
      <span className="mt-1 text-[12px] font-bold">{month}</span>
      {wide && <span className="mt-1.5 text-[10px] font-semibold opacity-70">{t.stub}</span>}
      {/* Перфорация: пунктир по правому краю корешка и два полукруглых выреза. */}
      <span aria-hidden className="absolute inset-y-3 right-0 border-r-2 border-dashed border-[color:var(--bg)] opacity-90" />
      <span aria-hidden className="t-notch -top-2 left-full" />
      <span aria-hidden className="t-notch -bottom-2 left-full" />
    </div>
  );
}

export function EventCard({
  event,
  lang,
  saved,
  onToggleSave,
  variant = 'auto',
}: {
  event: SchoolEvent;
  lang: Language;
  /** null: гость или ещё грузим, вместо кнопки ссылка на вход. */
  saved: boolean | null;
  onToggleSave?: () => void;
  variant?: 'card' | 'row' | 'auto';
}) {
  if (variant === 'auto') {
    return (
      <>
        <div className="sm:hidden">
          <EventCard event={event} lang={lang} saved={saved} onToggleSave={onToggleSave} variant="row" />
        </div>
        <div className="hidden h-full sm:block">
          <EventCard event={event} lang={lang} saved={saved} onToggleSave={onToggleSave} variant="card" />
        </div>
      </>
    );
  }

  const t = TEXT[lang];
  const status = eventStatus(event);
  const days = daysLeftUntil(event.registrationDeadline);
  const running = status === 'open' || status === 'closing-soon';
  const grades = gradesLabel(event.grades, t.gradeShort);
  const kind = EVENT_KIND[event.type][lang];
  const where = event.online ? t.online : event.location;
  const tone = !running ? 'off' : days <= 3 ? 'hot' : 'open';
  const dim = status === 'past' ? 'opacity-60' : '';
  const wide = variant === 'card';

  const title = (
    <Link
      href={`/events/${event.id}`}
      className="outline-none after:absolute after:inset-0 after:z-[1] after:rounded-[var(--radius-card)] focus-visible:after:ring-2 focus-visible:after:ring-ink"
    >
      {event.title}
    </Link>
  );

  const statusLine = running ? (
    <DaysChip days={days} lang={lang} />
  ) : (
    <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[11.5px] font-bold leading-none text-ink-3">
      {status === 'past' ? t.past : t.closed}
    </span>
  );

  return (
    <article className={`t-ticket group flex min-w-0 rounded-[var(--radius-card)] bg-surface ${wide ? 'h-full' : ''} ${dim}`}>
      <Stub iso={event.registrationDeadline} lang={lang} tone={tone} wide={wide} />
      <div className={`flex min-w-0 flex-1 flex-col ${wide ? 'p-5' : 'py-3 pl-4 pr-3'}`}>
        <div className="flex items-start justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1.5 truncate pt-0.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-3">
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: KIND_COLOR[event.type] }} />
            <span className="truncate">{kind}</span>
          </p>
          {wide ? statusLine : null}
        </div>
        <h3
          className={`mt-1 line-clamp-2 font-extrabold leading-[1.2] tracking-[-0.01em] text-ink-900 ${
            wide ? 'text-[17px]' : 'pr-10 text-[15px]'
          }`}
        >
          {title}
        </h3>
        {wide && event.organizer && <p className="mt-1 truncate text-[13px] text-ink-3">{event.organizer}</p>}
        <p className={`flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] text-ink-3 ${wide ? 'mt-auto pt-4' : 'mt-1.5'}`}>
          {!wide && statusLine}
          {[where, grades].filter(Boolean).map((part) => (
            <span key={part} className="truncate">
              {part}
            </span>
          ))}
          {wide && event.free && <span className="rounded-full bg-ok-soft px-2 py-0.5 text-[11px] font-semibold text-ok">{t.free}</span>}
          {wide && event.prize && (
            <span className="inline-flex min-w-0 max-w-[10rem] items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">
              <Icon name="trophy" size={11} className="shrink-0" />
              <span className="truncate">{event.prize}</span>
            </span>
          )}
          {event.verifiedAt && <Icon name="shieldCheck" size={13} className="text-ok" aria-label={t.verified} />}
          {wide && (
            <span className="ml-auto">
              <SaveButton saved={saved} onToggle={onToggleSave} lang={lang} eventId={event.id} compact />
            </span>
          )}
        </p>
      </div>
      {!wide && (
        <div className="absolute right-3 top-3">
          <SaveButton saved={saved} onToggle={onToggleSave} lang={lang} eventId={event.id} compact />
        </div>
      )}
    </article>
  );
}

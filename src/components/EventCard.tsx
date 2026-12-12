'use client';

/**
 * Карточка события — плиткой или строкой.
 *
 *  - «card»: обложка сверху, под ней вид · место, название, организатор,
 *    срок регистрации с числом дней и плашки (классы, бесплатно, приз,
 *    «сверено»). Для сетки на ПК.
 *  - «row»: колонка даты слева, справа то же самое в три строки. На
 *    телефоне в экран входит 4–5 событий вместо полутора.
 *  - «auto»: строка на телефоне, плитка от sm.
 *
 * Главный факт — срок регистрации, а цвет плашки дней — срочность:
 * три дня и меньше — коралловая с огоньком, до двух недель — бирюзовая.
 * Золото в карточке не используется: оно для наград.
 * Вся карточка — одна ссылка (растянутая ссылка заголовка), «сохранить» —
 * отдельная кнопка поверх: отметить можно, не открывая событие.
 */

import { useState } from 'react';
import Link from 'next/link';
import {
  EVENT_KIND,
  daysLeftUntil,
  eventStatus,
  formatEventDate,
  formatShortDate,
  gradesLabel,
  type SchoolEvent,
} from '@/lib/events';
import type { Dict, Language } from '@/lib/i18n';
import { pluralRu } from '@/lib/plural';
import { Icon } from './Icon';
import { EventCover, KIND_COLOR } from './EventCover';

const TEXT: Dict<{
  deadline: string;
  until: string;
  days: (n: number) => string;
  lastDay: string;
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
    deadline: 'Регистрация до',
    until: 'до',
    days: (n) => `${n} ${pluralRu(n, 'день', 'дня', 'дней')}`,
    lastDay: 'сегодня',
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
    deadline: 'Тіркелу мерзімі',
    until: 'дейін',
    days: (n) => `${n} күн`,
    lastDay: 'бүгін',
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
    deadline: 'Register by',
    until: 'by',
    days: (n) => `${n} ${n === 1 ? 'day' : 'days'}`,
    lastDay: 'today',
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

/**
 * Колонка даты в строке афиши: число крупно, месяц под ним — как в
 * расписании. Дата — день закрытия регистрации, главный факт строки.
 */
function DateBlock({ iso, lang, muted, tint }: { iso: string; lang: Language; muted: boolean; tint: string }) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const ok = Boolean(y && m && d);
  const locale = lang === 'en' ? 'en-GB' : lang === 'kk' ? 'kk-KZ' : 'ru-RU';
  const month = ok
    ? new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
        .format(new Date(Date.UTC(y, m - 1, d, 12)))
        .replace('.', '')
        .slice(0, 3)
        .toUpperCase()
    : '';
  return (
    <span
      className={`flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-[10px] border-2 border-edge leading-none ${muted ? 'text-ink-3' : 'text-ink-900'}`}
      style={{ background: muted ? 'var(--surface-2)' : `color-mix(in oklab, ${tint} 20%, var(--surface))` }}
    >
      <span className="font-display text-[20px] font-black tabular-nums">{ok ? String(d).padStart(2, '0') : '—'}</span>
      <span className="mt-1 text-[10.5px] font-semibold text-ink-3">{month}</span>
    </span>
  );
}

/** Плашка «сколько дней осталось». Цвет — срочность. */
export function DaysChip({ days, lang, className = '' }: { days: number; lang: Language; className?: string }) {
  const t = TEXT[lang];
  if (days < 0) return null;
  const tone =
    days <= 3 ? 'bg-hot text-bg' : days <= 14 ? 'bg-marker text-on-marker' : 'bg-surface-2 text-ink-2';
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${tone} ${className}`}
    >
      {days <= 3 ? <Icon name="flame" size={12} /> : days <= 14 ? <Icon name="clock" size={12} /> : null}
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
  // «Впрыгивание» звезды — только в момент сохранения, не при каждом рендере.
  const [pop, setPop] = useState(false);
  const size = compact ? 'h-10 w-10' : 'h-11 w-11';
  // relative z-10 — поверх растянутой ссылки заголовка.
  if (saved === null) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/events/${eventId}`)}`}
        aria-label={t.saveLogin}
        title={t.saveLogin}
        className={`relative z-10 flex ${size} shrink-0 items-center justify-center rounded-[var(--radius-control)] border-2 border-line-2 bg-raised text-ink-2 transition-colors hover:border-edge hover:text-ink-900`}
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
      className={`t-press relative z-10 flex ${size} shrink-0 items-center justify-center rounded-[var(--radius-control)] border-2 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
        saved ? 'border-edge bg-marker text-on-marker' : 'border-line-2 bg-raised text-ink-2 hover:border-edge hover:text-ink-900'
      } ${pop ? 't-pop' : ''}`}
    >
      <Icon name="star" size={16} className={saved ? 'fill-current' : ''} />
    </button>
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
  /** null — гость или ещё грузим: вместо кнопки ссылка на вход. */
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
  const meta = [kind, where].filter(Boolean).join(' · ');
  const photo = event.coverUrls?.[0];
  const dim = status === 'past' ? 'opacity-60' : '';

  const title = (
    <Link
      href={`/events/${event.id}`}
      className="outline-none after:absolute after:inset-0 after:rounded-[var(--radius-card)] focus-visible:after:ring-2 focus-visible:after:ring-brand-500"
    >
      {event.title}
    </Link>
  );

  if (variant === 'row') {
    return (
      <article
        className={`group relative flex min-w-0 items-center gap-3 rounded-[var(--radius-card)] border-2 border-edge bg-surface p-3 transition-[transform,box-shadow] duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[var(--hard)] ${dim}`}
      >
        <DateBlock iso={event.registrationDeadline} lang={lang} muted={!running} tint={KIND_COLOR[event.type]} />
        <div className="flex min-w-0 flex-1 flex-col justify-center py-0.5 pr-11">
          <p className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-ink-3">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: KIND_COLOR[event.type] }} />
            <span className="truncate">{meta}</span>
          </p>
          <h3 className="mt-0.5 line-clamp-2 text-[14.5px] font-semibold leading-snug text-ink-900">{title}</h3>
          <p className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-ink-3">
            {running ? (
              <>
                <span className="font-semibold text-ink-900">
                  {lang === 'kk'
                    ? `${formatShortDate(event.registrationDeadline, lang)} ${t.until}`
                    : `${t.until} ${formatShortDate(event.registrationDeadline, lang)}`}
                </span>
                <DaysChip days={days} lang={lang} />
              </>
            ) : (
              <span className="font-semibold">{status === 'past' ? t.past : t.closed}</span>
            )}
            {grades && <span>· {grades}</span>}
            {event.verifiedAt && <Icon name="shieldCheck" size={13} className="text-ok" aria-label={t.verified} />}
          </p>
        </div>
        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          <SaveButton saved={saved} onToggle={onToggleSave} lang={lang} eventId={event.id} compact />
        </div>
      </article>
    );
  }

  return (
    <article
      className={`group relative flex h-full min-w-0 flex-col overflow-hidden rounded-[var(--radius-card)] border-2 border-edge bg-surface shadow-[var(--hard)] transition-[box-shadow,transform] duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[var(--hard-lift)] ${dim}`}
    >
      <EventCover type={event.type} photo={photo} iconSize={36} className="aspect-[16/7] w-full border-b-2 border-edge">
        <span className="absolute left-2.5 top-2.5 rounded-md border-2 border-edge bg-surface px-2 py-0.5 text-[11px] font-bold text-ink-900">
          {running ? kind : status === 'past' ? t.past : t.closed}
        </span>
        <span className="absolute right-2.5 top-2.5">
          <SaveButton saved={saved} onToggle={onToggleSave} lang={lang} eventId={event.id} compact={false} />
        </span>
      </EventCover>

      <div className="flex min-w-0 flex-1 flex-col p-3.5">
        <p className="truncate text-[10.5px] font-bold uppercase tracking-[0.06em] text-ink-3">{meta}</p>
        <h3 className="mt-1 line-clamp-2 text-[15.5px] font-bold leading-snug text-ink-900">{title}</h3>
        {event.organizer && <p className="mt-0.5 truncate text-xs text-ink-3">{event.organizer}</p>}

        <div className="mt-auto pt-3">
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] text-ink-3">{t.deadline}</p>
              <p className={`text-[15px] font-semibold tabular-nums ${running ? 'text-ink-900' : 'text-ink-3'}`}>
                {formatEventDate(event.registrationDeadline, lang)}
              </p>
            </div>
            {running && <DaysChip days={days} lang={lang} />}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5 text-[11px] font-semibold">
            {grades && <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-ink-2">{grades}</span>}
            {event.free && <span className="rounded-md bg-ok-soft px-1.5 py-0.5 text-ok">{t.free}</span>}
            {event.prize && (
              <span className="inline-flex min-w-0 max-w-[10rem] items-center gap-1 rounded-md bg-surface-2 px-1.5 py-0.5 text-ink-2">
                <Icon name="trophy" size={11} className="shrink-0" />
                <span className="truncate">{event.prize}</span>
              </span>
            )}
            {event.verifiedAt && (
              <span className="ml-auto inline-flex items-center gap-1 text-ok">
                <Icon name="shieldCheck" size={12} />
                {t.verified}
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

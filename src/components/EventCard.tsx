'use client';

/**
 * Карточка события. Спокойная: белая плитка с тонкой рамкой, без цветных
 * корешков и крупных цифр.
 *
 *  - «card»: плитка для сетки на ПК.
 *  - «row»: компактная строка для списка на телефоне.
 *  - «auto»: строка на телефоне, плитка от sm.
 *
 * Цвет означает только срочность и занимает мало места: точка и текст
 * «3 дня» красные до трёх дней, янтарные до недели, серые дальше. Вся
 * карточка одна ссылка (растянутая ссылка заголовка), «сохранить»
 * отдельная кнопка поверх.
 */

import { useState } from 'react';
import Link from '@/lib/navigation';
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
    stub: 'до',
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
    stub: 'дейін',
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
    stub: 'by',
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

/** Тихая плашка «сколько дней осталось»: точка и текст, цвет означает срочность. */
export function DaysChip({ days, lang, className = '' }: { days: number; lang: Language; className?: string }) {
  const t = TEXT[lang];
  if (days < 0) return null;
  const tone = days <= 3 ? 'text-hot' : days <= 7 ? 'text-gold-ink' : 'text-ink-3';
  const dot = days <= 3 ? 'bg-hot' : days <= 7 ? 'bg-gold' : 'bg-ink-3/50';
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[12px] font-semibold leading-none tabular-nums ${tone} ${className}`}
    >
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {days === 0 ? t.lastDay : t.days(days)}
    </span>
  );
}

function SaveButton({
  saved,
  onToggle,
  lang,
  eventId,
}: {
  saved: boolean | null;
  onToggle?: () => void;
  lang: Language;
  eventId: string;
}) {
  const t = TEXT[lang];
  const [pop, setPop] = useState(false);
  const base =
    't-lift relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ink';
  if (saved === null) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/events/${eventId}`)}`}
        aria-label={t.saveLogin}
        title={t.saveLogin}
        className={`${base} text-ink-3 hover:bg-surface-2 hover:text-ink-900`}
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
      className={`${base} ${saved ? 'text-ink-900' : 'text-ink-3 hover:bg-surface-2 hover:text-ink-900'} ${pop ? 't-pop' : ''}`}
    >
      <Icon name="star" size={16} className={saved ? 'fill-[var(--marker)] text-[color:var(--on-marker)]' : ''} />
    </button>
  );
}

function shortDate(iso: string, lang: Language) {
  const { day, month } = monthShort(iso, lang);
  return `${Number(day) || day} ${month}`;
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
  const dim = status === 'past' ? 'opacity-60' : '';
  const wide = variant === 'card';
  const deadline = `${t.stub} ${shortDate(event.registrationDeadline, lang)}`;
  const deadlineText = lang === 'kk' ? `${shortDate(event.registrationDeadline, lang)} ${t.stub}` : deadline;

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
    <span className="text-[12px] font-semibold leading-none text-ink-3">{status === 'past' ? t.past : t.closed}</span>
  );

  const kindLine = (
    <p className="flex min-w-0 items-center gap-1.5 text-[12px] font-medium text-ink-3">
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: KIND_COLOR[event.type] }} />
      <span className="truncate">{kind}</span>
    </p>
  );

  const meta = [where, grades].filter(Boolean) as string[];

  if (!wide) {
    return (
      <article
        className={`t-lift relative flex min-w-0 gap-3 rounded-[var(--radius-card)] border border-line bg-surface py-3 pl-4 pr-2 transition-colors hover:border-ink-3/40 ${dim}`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            {kindLine}
            <span className="ml-auto shrink-0">{statusLine}</span>
          </div>
          <h3 className="mt-1.5 line-clamp-2 text-[15px] font-bold leading-[1.3] text-ink-900">{title}</h3>
          <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 text-[12.5px] text-ink-3">
            <span className="whitespace-nowrap">{deadlineText}</span>
            {meta.map((part) => (
              <span key={part} className="truncate before:mr-2 before:content-['·']">
                {part}
              </span>
            ))}
          </p>
        </div>
        <div className="self-center">
          <SaveButton saved={saved} onToggle={onToggleSave} lang={lang} eventId={event.id} />
        </div>
      </article>
    );
  }

  return (
    <article
      className={`t-lift relative flex h-full min-w-0 flex-col rounded-[var(--radius-card)] border border-line bg-surface p-5 transition-colors hover:border-ink-3/40 ${dim}`}
    >
      <div className="flex items-center justify-between gap-3">
        {kindLine}
        {statusLine}
      </div>
      <h3 className="mt-3 line-clamp-3 text-[16.5px] font-bold leading-[1.3] tracking-[-0.005em] text-ink-900">{title}</h3>
      {event.organizer && <p className="mt-1.5 line-clamp-1 text-[13px] text-ink-3">{event.organizer}</p>}
      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
        <div className="min-w-0 space-y-1 text-[12.5px] text-ink-2">
          <p className="flex items-center gap-1.5">
            <Icon name="calendar" size={13} className="shrink-0 text-ink-3" />
            <span className="truncate">{deadlineText}</span>
            {event.verifiedAt && <Icon name="shieldCheck" size={13} className="shrink-0 text-ok" aria-label={t.verified} />}
          </p>
          {meta.length > 0 && (
            <p className="flex items-center gap-1.5">
              <Icon name="pin" size={13} className="shrink-0 text-ink-3" />
              <span className="truncate">{meta.join(' · ')}</span>
            </p>
          )}
          {(event.free || event.prize) && (
            <p className="flex min-w-0 items-center gap-1.5 text-ink-3">
              <Icon name="trophy" size={13} className="shrink-0" />
              <span className="truncate">{[event.free ? t.free : null, event.prize].filter(Boolean).join(' · ')}</span>
            </p>
          )}
        </div>
        <SaveButton saved={saved} onToggle={onToggleSave} lang={lang} eventId={event.id} />
      </div>
    </article>
  );
}

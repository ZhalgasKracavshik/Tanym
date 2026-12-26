'use client';

/**
 * Карточка события: картинка района города, срок и «сохранить».
 *
 *  - «card»: картинка сверху, для сетки.
 *  - «row»: картинка слева, для списков и узких колонок.
 *  - «auto»: строка на телефоне, карточка с картинкой от sm.
 *  - «wide»: первое событие раздела, когда их одно или два. Лежит во всю
 *    ширину, с описанием и крупным сроком. Обёртке нужен класс @container.
 *
 * Цвет означает только срочность: плашка срока красная до трёх дней, золотая
 * до недели, спокойная дальше. Заявка подана, и считаются дни до самого
 * события, уже без красного: торопиться некуда. Вся карточка одна ссылка (растянутая ссылка
 * заголовка), «сохранить» отдельная кнопка поверх.
 */

import { useState } from 'react';
import Link from '@/lib/navigation';
import {
  EVENT_KIND,
  eventStatus,
  formatShortDate,
  gradesLabel,
  isRunning,
  keyDate,
  kkUntil,
  type SchoolEvent,
} from '@/lib/events';
import type { Dict, Language } from '@/lib/i18n';
import type { SaveStatus } from '@/lib/supabase/events';
import { pluralRu } from '@/lib/plural';
import { glue } from '@/lib/typo';
import { Icon } from './Icon';
import { EventCover } from './EventCover';
import { useGuest, useGuestReminder } from './Remind';

const TEXT: Dict<{
  days: (n: number) => string;
  lastDay: string;
  left: (n: number) => string;
  stub: string;
  closed: string;
  past: string;
  applied: string;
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
    left: (n) => (n === 0 ? 'последний день записи' : `${pluralRu(n, 'день', 'дня', 'дней')} до конца записи`),
    stub: 'до',
    closed: 'Запись закрыта',
    past: 'Прошло',
    applied: 'Заявка подана',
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
    left: (n) => (n === 0 ? 'тіркелудің соңғы күні' : 'күн тіркелудің соңына дейін'),
    stub: 'дейін',
    closed: 'Тіркеу жабық',
    past: 'Өтті',
    applied: 'Өтінім берілді',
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
    left: (n) => (n === 0 ? 'is the last day to sign up' : `${n === 1 ? 'day' : 'days'} left to sign up`),
    stub: 'by',
    closed: 'Sign-up closed',
    past: 'Past',
    applied: 'Applied',
    online: 'Online',
    free: 'Free',
    verified: 'Verified',
    save: 'Save',
    saved: 'Saved',
    saveLogin: 'Log in to save',
    gradeShort: 'gr.',
  },
};

/** Тихая плашка «сколько дней осталось»: часы и текст, цвет означает срочность. calm: ждём события, а не срока. */
export function DaysChip({ days, lang, calm = false, className = '' }: { days: number; lang: Language; calm?: boolean; className?: string }) {
  const t = TEXT[lang];
  if (days < 0) return null;
  const tone = calm ? 'text-brand-ink' : days <= 3 ? 'text-hot' : days <= 7 ? 'text-gold-ink' : 'text-ink-3';
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12.5px] font-semibold leading-none ${tone} ${className}`}
    >
      <Icon name="clock" size={13} strokeWidth={2.4} />
      {days === 0 ? t.lastDay : t.days(days)}
    </span>
  );
}

/** Плашка срока поверх картинки: крупнее чипа и читается на любом фоне. */
export function DaysBadge({
  days,
  lang,
  calm = false,
  className = '',
  show = 'inline-flex',
}: {
  days: number;
  lang: Language;
  calm?: boolean;
  className?: string;
  /** Класс отображения: на узкой раскладке плашку заменяет DaysChip. */
  show?: string;
}) {
  const t = TEXT[lang];
  if (days < 0) return null;
  const tone = calm ? 'bg-glass text-ink backdrop-blur-md' : days <= 3 ? 'bg-[#c93222] text-white' : days <= 7 ? 'bg-gold text-[#3a2500]' : 'bg-glass text-ink backdrop-blur-md';
  return (
    <span className={`h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-bold ${show} ${tone} ${className}`}>
      <Icon name="clock" size={14} strokeWidth={2.4} />
      {days === 0 ? t.lastDay : t.days(days)}
    </span>
  );
}

const SPARKS = [0, 45, 90, 135, 180, 225, 270, 315];

/** «Сохранить»: закладка заливается золотом, вокруг разлетаются искры. */
export function SaveButton({
  saved,
  onToggle,
  lang,
  event,
  className = '',
}: {
  /** null: гость или ещё грузим. */
  saved: boolean | null;
  onToggle?: () => void;
  lang: Language;
  event: SchoolEvent;
  className?: string;
}) {
  const t = TEXT[lang];
  const [burst, setBurst] = useState(0);
  const guest = useGuest();
  const { ask, sheet } = useGuestReminder(event);
  const base = `grid h-10 w-10 shrink-0 place-items-center rounded-full outline-none [--press:.88] focus-visible:ring-2 focus-visible:ring-brand pointer-coarse:h-11 pointer-coarse:w-11 ${className}`;
  if (saved === null) {
    // Напоминать о закрывшейся регистрации не о чем: гость может только войти и сохранить.
    if (!isRunning(event)) {
      return (
        <Link href={`/login?next=${encodeURIComponent(`/events/${event.id}`)}`} aria-label={t.saveLogin} data-tip={t.saveLogin} data-tip-align="end" data-press className={base}>
          <Icon name="bookmark" size={18} />
        </Link>
      );
    }
    return (
      <>
        <button type="button" disabled={!guest} onClick={ask} aria-haspopup="dialog" aria-label={t.save} data-tip={t.save} data-tip-align="end" className={`${base} disabled:!opacity-100`}>
          <Icon name="bookmark" size={18} />
        </button>
        {sheet}
      </>
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        if (!saved) setBurst((n) => n + 1);
        onToggle?.();
      }}
      aria-pressed={saved}
      aria-label={saved ? t.saved : t.save}
      data-tip={saved ? t.saved : t.save}
      data-tip-align="end"
      className={base}
    >
      <span key={`icon-${burst}`} className={`grid place-items-center ${burst && saved ? 't-pop' : ''}`}>
        <Icon name="bookmark" size={18} className={saved ? 'fill-gold text-gold-ink' : ''} />
      </span>
      {burst > 0 && saved && (
        <span key={burst} aria-hidden className="aj-burst">
          {SPARKS.map((angle) => (
            <i key={angle} style={{ ['--a' as string]: `${angle}deg` }} />
          ))}
        </span>
      )}
    </button>
  );
}

/* Tailwind видит только целые классы, поэтому раскладки выписаны полностью. */
const LAYOUT = {
  row: {
    card: 'flex gap-3.5 p-2.5 pr-12',
    cover: 'w-24 self-stretch rounded-2xl',
    sizes: '96px',
    badge: 'hidden',
    chip: 'flex',
    body: 'py-1.5',
    title: 'text-[15px] line-clamp-2',
    org: 'hidden',
    foot: 'mt-1.5 -mr-9',
    extra: 'hidden',
    save: 'right-1.5 top-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink',
  },
  card: {
    card: 'flex flex-col',
    cover: 'aspect-[16/9] w-full rounded-t-[var(--radius-card)]',
    sizes: '400px',
    badge: 'inline-flex',
    chip: 'hidden',
    body: 'flex flex-1 flex-col p-5',
    title: 'text-[17px] line-clamp-3',
    org: 'line-clamp-1',
    foot: 'mt-auto pt-4',
    extra: '',
    save: 'right-3 top-3 bg-glass text-ink backdrop-blur-md',
  },
  auto: {
    card: 'flex gap-3.5 p-2.5 pr-12 sm:flex-col sm:gap-0 sm:p-0',
    cover: 'w-24 self-stretch rounded-2xl sm:aspect-[16/9] sm:w-full sm:self-auto sm:rounded-b-none sm:rounded-t-[var(--radius-card)]',
    sizes: '(min-width: 640px) 400px, 96px',
    badge: 'hidden sm:inline-flex',
    chip: 'flex sm:hidden',
    body: 'py-1.5 sm:flex sm:flex-1 sm:flex-col sm:p-5',
    title: 'text-[15px] line-clamp-2 sm:text-[17px] sm:line-clamp-3',
    org: 'hidden sm:line-clamp-1',
    foot: 'mt-1.5 -mr-9 sm:mr-0 sm:mt-auto sm:pt-4',
    extra: 'max-sm:hidden',
    save: 'right-1.5 top-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink sm:right-3 sm:top-3 sm:bg-glass sm:text-ink sm:backdrop-blur-md',
  },
  wide: {
    card: 'flex gap-3.5 p-2.5 pr-12 sm:flex-col sm:gap-0 sm:p-0 sm:@min-[480px]:flex-row sm:@min-[480px]:gap-6 sm:@min-[480px]:p-3',
    cover:
      'w-24 self-stretch rounded-2xl sm:aspect-[16/9] sm:w-full sm:self-auto sm:rounded-b-none sm:rounded-t-[var(--radius-card)] sm:@min-[480px]:aspect-auto sm:@min-[480px]:min-h-[224px] sm:@min-[480px]:w-[42%] sm:@min-[480px]:self-stretch sm:@min-[480px]:rounded-[18px] sm:@min-[1080px]:w-[400px]',
    sizes: '(min-width: 640px) 400px, 96px',
    badge: 'hidden sm:inline-flex sm:@min-[1080px]:hidden',
    chip: 'flex sm:hidden',
    body: 'py-1.5 sm:flex sm:flex-1 sm:flex-col sm:p-5 sm:@min-[480px]:py-3 sm:@min-[480px]:pl-0 sm:@min-[480px]:pr-12 sm:@min-[1080px]:pr-0',
    title: 'text-[15px] line-clamp-2 sm:text-[17px] sm:line-clamp-3 sm:@min-[480px]:text-[22px] sm:@min-[480px]:tracking-[-0.02em] sm:@min-[1080px]:text-[28px] sm:@min-[1080px]:font-extrabold sm:@min-[1080px]:leading-[1.15]',
    org: 'hidden sm:line-clamp-1',
    foot: 'mt-1.5 -mr-9 sm:mr-0 sm:mt-auto sm:pt-4',
    extra: 'max-sm:hidden',
    save: 'right-1.5 top-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink sm:right-3 sm:top-3 sm:bg-glass sm:text-ink sm:backdrop-blur-md sm:@min-[480px]:right-4 sm:@min-[480px]:top-4 sm:@min-[480px]:bg-surface-2 sm:@min-[1080px]:right-6 sm:@min-[1080px]:top-6 sm:@min-[1080px]:bg-surface',
  },
} as const;

export function EventCard({
  event,
  lang,
  saved,
  onToggleSave,
  variant = 'auto',
  morph = false,
  progress = 'saved',
}: {
  event: SchoolEvent;
  lang: Language;
  /** null: гость или ещё грузим. */
  saved: boolean | null;
  onToggleSave?: () => void;
  variant?: 'card' | 'row' | 'auto' | 'wide';
  /** Картинка перетекает в страницу события. Событие на странице должно быть одно. */
  morph?: boolean;
  /** Что с заявкой у того, чей это список. */
  progress?: SaveStatus;
}) {
  const t = TEXT[lang];
  const css = LAYOUT[variant];
  const status = eventStatus(event);
  const applied = progress !== 'saved';
  const { kind, date: day, days, ahead } = keyDate(event, applied);
  const calm = kind === 'start';
  const date = formatShortDate(day, lang);
  const facts = [
    calm ? date : lang === 'kk' ? kkUntil(date) : `${t.stub} ${date}`,
    gradesLabel(event.grades, t.gradeShort),
    event.online ? t.online : event.location,
  ].filter(Boolean);
  const stopped = status === 'past' ? t.past : applied ? t.applied : t.closed;

  return (
    <article className={`aj-card relative h-full min-w-0 rounded-[var(--radius-card)] bg-surface ${css.card}`}>
      <EventCover event={event} morph={morph} sizes={css.sizes} className={`shrink-0 ${css.cover} ${ahead || (applied && status !== 'past') ? '' : 'grayscale'}`}>
        {ahead ? (
          <DaysBadge days={days} lang={lang} calm={calm} className="absolute left-3 top-3" show={css.badge} />
        ) : (
          <span className={`absolute left-3 top-3 h-8 items-center rounded-full bg-glass px-3 text-[13px] font-bold text-ink-2 backdrop-blur-md ${css.badge}`}>{stopped}</span>
        )}
      </EventCover>

      <div className={`min-w-0 flex-1 ${css.body}`}>
        <div className={`mb-1 h-4 items-center gap-2 text-[12.5px] font-semibold text-ink-3 ${css.chip}`}>
          {ahead ? <DaysChip days={days} lang={lang} calm={calm} /> : stopped}
          <span className="truncate font-medium">{EVENT_KIND[event.type][lang]}</span>
        </div>
        <h3 className={`font-bold leading-[1.28] tracking-[-0.01em] text-ink ${css.title}`}>
          <Link
            href={`/events/${event.id}`}
            className="outline-none after:absolute after:inset-0 after:z-[1] after:rounded-[var(--radius-card)] focus-visible:after:ring-2 focus-visible:after:ring-brand"
          >
            {glue(event.title)}
          </Link>
        </h3>
        {event.organizer && <p className={`mt-1.5 text-[13.5px] text-ink-3 ${css.org}`}>{event.organizer}</p>}
        {variant === 'wide' && event.description && (
          <p className="mt-3 hidden max-w-[62ch] text-pretty text-[15px] leading-snug text-ink-2 sm:@min-[480px]:line-clamp-3">{event.description}</p>
        )}
        <div className={css.foot}>
          <p className="flex items-center gap-1.5 text-[13px] text-ink-2">
            <span className="truncate">
              {facts.join(' · ')}
              {/* В узкой строке «бесплатно» обрезалось бы на полуслове. */}
              {event.free && <span className={css.extra}> · {t.free}</span>}
            </span>
            {event.verifiedAt && <Icon name="shieldCheck" size={14} className="shrink-0 text-ok" aria-label={t.verified} />}
          </p>
          {event.prize && (
            <p className={`mt-1.5 items-center gap-1.5 text-[13px] font-medium text-gold-ink ${css.badge === 'hidden' ? 'hidden' : 'hidden sm:flex'}`}>
              <Icon name="trophy" size={14} className="shrink-0" />
              <span className="truncate">{event.prize}</span>
            </p>
          )}
        </div>
      </div>

      {variant === 'wide' && ahead && (
        <p
          className={`hidden w-[256px] shrink-0 flex-col justify-end rounded-[18px] p-6 sm:@min-[1080px]:flex ${
            days <= 3 ? 'bg-hot-soft text-hot' : days <= 7 ? 'bg-gold-soft text-ink' : 'bg-surface-2 text-ink'
          }`}
        >
          <span className={`font-extrabold tracking-[-0.05em] ${days === 0 ? 'text-[44px] leading-[0.95] first-letter:uppercase' : 'text-[88px] leading-[0.8]'}`}>{days === 0 ? t.lastDay : days}</span>
          <span className="mt-3.5 text-[17px] font-bold leading-tight text-ink">{t.left(days)}</span>
        </p>
      )}

      <SaveButton saved={saved} onToggle={onToggleSave} lang={lang} event={event} className={`!absolute z-10 ${css.save}`} />
    </article>
  );
}

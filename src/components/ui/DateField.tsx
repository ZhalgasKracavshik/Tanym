'use client';

/**
 * Дата: свой календарь вместо системного поля.
 *
 * Системное поле на каждом устройстве выглядит по-разному, а на казахском
 * показывает русские или английские месяцы. Здесь дата видна словами
 * («чт, 24 декабря 2026»), частые варианты нажимаются одной кнопкой, а
 * месяц и год выбираются сеткой, без долгого пролистывания.
 *
 * Значение — строка «ГГГГ-ММ-ДД» или пустая. Все расчёты в UTC: у дня нет
 * часового пояса, и перевод через местное время сдвигал бы его на сутки.
 */

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useStore } from '@/components/StoreProvider';
import { Icon } from '@/components/Icon';
import { almatyDateIso } from '@/lib/date';
import { dateFormat } from '@/lib/dateFormat';
import { haptic } from '@/lib/haptics';
import type { Dict } from '@/lib/i18n';
import { smooth } from '@/lib/scroll';
import type { Language } from '@/lib/types';
import { PHONE, useMedia } from '@/lib/useMedia';
import { IconButton } from './index';
import { FieldShell } from './fields';
import { Sheet } from './Sheet';

const DAY = 86_400_000;
/** Высота календаря с отступом и высота шапки сайта на компьютере. */
const HEIGHT = 490;
const TOPBAR = 68;

const TEXT: Dict<{
  choose: string;
  clear: string;
  prevMonth: string;
  nextMonth: string;
  prevYear: string;
  nextYear: string;
  pickMonth: string;
  week: string[];
  future: [string, string, string, string];
  past: [string, string];
}> = {
  ru: {
    choose: 'Выберите дату',
    clear: 'Убрать дату',
    prevMonth: 'Предыдущий месяц',
    nextMonth: 'Следующий месяц',
    prevYear: 'Предыдущий год',
    nextYear: 'Следующий год',
    pickMonth: 'Выбрать месяц и год',
    week: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
    future: ['Сегодня', 'Завтра', 'Через неделю', 'Через месяц'],
    past: ['Сегодня', 'Вчера'],
  },
  kk: {
    choose: 'Күнді таңдаңыз',
    clear: 'Күнді алып тастау',
    prevMonth: 'Алдыңғы ай',
    nextMonth: 'Келесі ай',
    prevYear: 'Алдыңғы жыл',
    nextYear: 'Келесі жыл',
    pickMonth: 'Ай мен жылды таңдау',
    week: ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб', 'Жс'],
    future: ['Бүгін', 'Ертең', 'Бір аптадан кейін', 'Бір айдан кейін'],
    past: ['Бүгін', 'Кеше'],
  },
  en: {
    choose: 'Choose a date',
    clear: 'Clear the date',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    prevYear: 'Previous year',
    nextYear: 'Next year',
    pickMonth: 'Choose month and year',
    week: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
    future: ['Today', 'Tomorrow', 'In a week', 'In a month'],
    past: ['Today', 'Yesterday'],
  },
};

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (iso: string, days: number) => toIso(new Date(toDate(iso).getTime() + days * DAY));

/** Тот же день через месяц; 31-е в коротком месяце становится последним днём. */
function addMonths(iso: string, months: number): string {
  const date = toDate(iso);
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(date.getUTCDate(), last));
  return toIso(first);
}

const monthOf = (iso: string) => iso.slice(0, 7);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const monthName = (language: Language, month: string, style: 'long' | 'short' = 'long') =>
  capital(dateFormat(language, { month: style, timeZone: 'UTC' }).format(toDate(`${month}-01`))).replace(/\.$/, '');

/** Дата словами: так она читается без расшифровки. */
export function spellDate(language: Language, iso: string): string {
  return dateFormat(language, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(toDate(iso));
}

export function DateField({
  label,
  hint,
  error,
  optional,
  className,
  value,
  onChange,
  min,
  max,
  presets = 'future',
  plain = false,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  optional?: boolean;
  className?: string;
  value: string;
  onChange: (value: string) => void;
  /** Крайние даты «ГГГГ-ММ-ДД»: дни за ними недоступны. */
  min?: string;
  max?: string;
  presets?: 'future' | 'past' | 'none';
  plain?: boolean;
}) {
  const { state } = useStore();
  const { language } = state;
  const t = TEXT[language];
  const id = useId();
  const phone = useMedia(PHONE);
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Нажали мимо или ушли клавишей Tab: календарь под полем закрывается.
  useEffect(() => {
    if (!open || phone) return;
    const outside = (event: Event) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open, phone]);

  // Вверх календарь раскрывается, только если помещается под шапкой сайта.
  function toggle() {
    if (!open) {
      const box = triggerRef.current!.getBoundingClientRect();
      setAbove(window.innerHeight - box.bottom < HEIGHT && box.top - TOPBAR > HEIGHT);
    }
    setOpen(!open);
  }

  // Не поместился ни вверх, ни вниз: страница подъезжает, чтобы был виден весь месяц.
  useEffect(() => {
    if (open && !phone) popoverRef.current?.scrollIntoView({ block: 'nearest', behavior: smooth() });
  }, [open, phone]);

  function pick(iso: string) {
    haptic();
    onChange(iso);
    // Выбранный день успевает закраситься, потом окно уходит.
    window.setTimeout(() => {
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    }, 170);
  }

  const calendar = <Calendar value={value} onPick={pick} min={min} max={max} presets={presets} language={language} />;

  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional} className={className}>
      <div ref={wrapRef} className="relative">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          data-nopress
          data-open={open || undefined}
          aria-haspopup="dialog"
          aria-expanded={open}
          data-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          onClick={toggle}
          className={`aj-field ${plain ? 'aj-field-plain' : ''} truncate pl-12 ${optional && value ? 'pr-12' : ''} ${value ? '' : 'text-ink-3'}`}
        >
          {value ? spellDate(language, value) : t.choose}
        </button>
        <Icon name="calendar" size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-3" />
        {optional && value && (
          <IconButton icon="close" label={t.clear} tip={false} size={40} iconSize={17} className="aj-pop !absolute right-[5px] top-[5px]" onClick={() => onChange('')} />
        )}
        {open && !phone && (
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={label}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.stopPropagation();
              event.preventDefault();
              setOpen(false);
              triggerRef.current?.focus();
            }}
            className={`aj-popover absolute left-0 z-40 w-[344px] scroll-mb-4 scroll-mt-[84px] rounded-[24px] bg-raised p-4 ${above ? 'bottom-[calc(100%+8px)] origin-bottom-left' : 'top-[calc(100%+8px)] origin-top-left'}`}
          >
            {calendar}
          </div>
        )}
      </div>
      {phone && (
        <Sheet open={open} onClose={() => setOpen(false)} title={label}>
          {calendar}
        </Sheet>
      )}
    </FieldShell>
  );
}

function Calendar({
  value,
  onPick,
  min,
  max,
  presets,
  language,
}: {
  value: string;
  onPick: (iso: string) => void;
  min?: string;
  max?: string;
  presets: 'future' | 'past' | 'none';
  language: Language;
}) {
  const t = TEXT[language];
  const today = almatyDateIso();
  const allowed = (iso: string) => (!min || iso >= min) && (!max || iso <= max);
  const clamp = (iso: string) => (min && iso < min ? min : max && iso > max ? max : iso);

  const [cursor, setCursor] = useState(() => clamp(value || today));
  const [picked, setPicked] = useState(value);
  // Куда листнули: новый месяц въезжает с этой стороны.
  const [direction, setDirection] = useState(0);
  const [mode, setMode] = useState<'days' | 'months'>('days');
  const gridRef = useRef<HTMLDivElement>(null);
  const followFocus = useRef(true);

  // Стрелки двигают выбранный день вместе с фокусом, в том числе через месяц.
  useEffect(() => {
    if (mode !== 'days' || !followFocus.current) return;
    followFocus.current = false;
    gridRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
  }, [cursor, mode]);

  const month = monthOf(cursor);
  const first = toDate(`${month}-01`);
  const lead = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const days = Array.from({ length }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`);
  const year = Number(month.slice(0, 4));

  function go(iso: string, focus = false) {
    const next = clamp(iso);
    if (next === cursor) return;
    followFocus.current = focus;
    setDirection(monthOf(next) === month ? 0 : next > cursor ? 1 : -1);
    setCursor(next);
  }

  function choose(iso: string) {
    setPicked(iso);
    if (monthOf(iso) !== month) go(iso);
    onPick(iso);
  }

  function onKeyDown(event: KeyboardEvent) {
    const weekday = (toDate(cursor).getUTCDay() + 6) % 7;
    const target: Record<string, () => string> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      Home: () => addDays(cursor, -weekday),
      End: () => addDays(cursor, 6 - weekday),
      PageUp: () => addMonths(cursor, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(cursor, event.shiftKey ? 12 : 1),
    };
    const move = target[event.key];
    if (!move) return;
    event.preventDefault();
    go(move(), true);
  }

  const step = mode === 'days' ? 1 : 12;
  const previous = addMonths(`${month}-01`, -step);
  const following = addMonths(`${month}-01`, step);
  const hasPrevious = !min || monthOf(previous) >= monthOf(min) || (mode === 'months' && previous.slice(0, 4) >= min.slice(0, 4));
  const hasNext = !max || monthOf(following) <= monthOf(max) || (mode === 'months' && following.slice(0, 4) <= max.slice(0, 4));

  const quick: [string, string][] =
    presets === 'future'
      ? [
          [t.future[0], today],
          [t.future[1], addDays(today, 1)],
          [t.future[2], addDays(today, 7)],
          [t.future[3], addMonths(today, 1)],
        ]
      : presets === 'past'
        ? [
            [t.past[0], today],
            [t.past[1], addDays(today, -1)],
          ]
        : [];

  return (
    <div>
      {quick.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {quick
            .filter(([, iso]) => allowed(iso))
            .map(([name, iso]) => (
              <button
                key={name}
                type="button"
                aria-pressed={picked === iso}
                onClick={() => choose(iso)}
                className={`min-h-9 rounded-full px-3 text-[13.5px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand pointer-coarse:min-h-11 pointer-coarse:px-4 pointer-coarse:text-[14.5px] ${
                  picked === iso ? 'bg-marker text-on-marker' : 'bg-surface-2 text-ink-2 hover:text-ink'
                }`}
              >
                {name}
              </button>
            ))}
        </div>
      )}

      <div className="mb-1 flex items-center">
        <button
          type="button"
          aria-expanded={mode === 'months'}
          title={t.pickMonth}
          onClick={() => setMode(mode === 'days' ? 'months' : 'days')}
          className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-[14px] px-2 text-[17px] font-extrabold tracking-[-0.01em] text-ink outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand"
        >
          {mode === 'days' ? `${monthName(language, month)} ${year}` : year}
          <span className={`inline-grid transition-[rotate] duration-300 ease-(--ease-out-expo) ${mode === 'months' ? 'rotate-180' : ''}`}>
            <Icon name="chevron-down" size={18} className="text-ink-3" />
          </span>
        </button>
        <span className="ml-auto flex">
          <IconButton icon="chevron-left" label={mode === 'days' ? t.prevMonth : t.prevYear} tip={false} disabled={!hasPrevious} onClick={() => go(addMonths(cursor, -step))} />
          <IconButton icon="chevron-right" label={mode === 'days' ? t.nextMonth : t.nextYear} tip={false} disabled={!hasNext} onClick={() => go(addMonths(cursor, step))} />
        </span>
      </div>

      {/* Высота одна на все месяцы: окно не прыгает при листании. */}
      <div className="h-[304px] overflow-hidden pointer-coarse:h-[330px]">
        {mode === 'days' ? (
          <div key={month} ref={gridRef} className="aj-slide" style={{ '--from': `${direction * 28}px` } as React.CSSProperties} onKeyDown={onKeyDown}>
            <div className="grid grid-cols-7 pb-1" aria-hidden>
              {t.week.map((day, index) => (
                <span key={day} className={`grid h-8 place-items-center text-[13px] font-semibold ${index > 4 ? 'text-hot' : 'text-ink-3'}`}>
                  {day}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 justify-items-center gap-y-0.5">
              {days.map((iso, index) => {
                const chosen = iso === picked;
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={!allowed(iso)}
                    tabIndex={iso === cursor ? 0 : -1}
                    aria-pressed={chosen}
                    aria-current={iso === today ? 'date' : undefined}
                    aria-label={spellDate(language, iso)}
                    style={index === 0 ? { gridColumnStart: lead + 1 } : undefined}
                    onClick={() => choose(iso)}
                    className={`relative isolate grid h-11 w-11 place-items-center rounded-full text-[15px] font-semibold tabular-nums outline-none [--press:.86] focus-visible:ring-2 focus-visible:ring-brand disabled:text-ink-3 disabled:opacity-45 ${
                      chosen ? 'text-on-marker' : 'text-ink hover:bg-surface-2'
                    }`}
                  >
                    {chosen && <span className="aj-pop absolute inset-0 -z-10 rounded-full bg-marker" />}
                    {index + 1}
                    {iso === today && <span className={`absolute bottom-[5px] h-[5px] w-[5px] rounded-full ${chosen ? 'bg-on-marker' : 'bg-brand'}`} />}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div key={year} className="aj-slide grid h-full grid-cols-3 gap-2 pt-1" style={{ '--from': `${direction * 28}px` } as React.CSSProperties}>
            {Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`).map((item) => {
              const current = item === month;
              const off = (min && item < monthOf(min)) || (max && item > monthOf(max));
              return (
                <button
                  key={item}
                  type="button"
                  disabled={!!off}
                  aria-pressed={current}
                  aria-label={`${monthName(language, item)} ${year}`}
                  onClick={() => {
                    setDirection(0);
                    setCursor(clamp(`${item}-01`));
                    setMode('days');
                  }}
                  className={`rounded-[16px] text-[15px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40 ${
                    current ? 'bg-brand-soft text-brand-ink' : 'bg-surface-2 text-ink-2 hover:text-ink'
                  }`}
                >
                  {monthName(language, item, 'short')}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

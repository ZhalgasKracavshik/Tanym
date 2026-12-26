'use client';

/**
 * Переключатель из нескольких вариантов: плашка перетекает к выбранному.
 *
 * Один на весь сайт вместо пяти похожих. `tabs` — когда варианты меняют
 * содержимое страницы под ними, без него это выбор одного значения (тема,
 * язык, роль). Стрелки на клавиатуре переключают, как у системного.
 */

import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { NavPill } from '@/components/NavPill';
import { haptic } from '@/lib/haptics';
import { smooth } from '@/lib/scroll';
import { FieldShell } from './fields';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: IconName;
  /** Число рядом с подписью: сколько внутри. */
  count?: number;
  /** Когда на экране только значок. */
  title?: string;
}

/** Стрелки, Home и End переключают выбор и ведут за собой фокус. */
function moveChoice<T extends string>(event: KeyboardEvent<HTMLElement>, options: { value: T }[], value: T, onChange: (value: T) => void) {
  const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
  const edge = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : null;
  if (!step && edge === null) return;
  event.preventDefault();
  const index = options.findIndex((option) => option.value === value);
  const next = edge ?? (index + step + options.length) % options.length;
  onChange(options[next].value);
  event.currentTarget.querySelectorAll<HTMLElement>('[data-segment]')[next]?.focus();
}

const SIZES = {
  sm: 'min-h-9 px-3 text-[13.5px] pointer-coarse:min-h-11',
  md: 'min-h-11 px-4 text-[15px]',
  lg: 'min-h-12 px-4 text-[15px]',
} as const;

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = 'md',
  tone = 'brand',
  fill = false,
  tabs = false,
  className = '',
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  /** Что здесь выбирают: читает программа чтения с экрана. */
  label: string;
  size?: keyof typeof SIZES;
  /** soft — светлая плашка на сером: для настроек, где бирюзовый лишний. */
  tone?: 'brand' | 'soft';
  /** Варианты делят всю ширину поровну. */
  fill?: boolean;
  tabs?: boolean;
  className?: string;
}) {
  const id = useId();
  const trackRef = useRef<HTMLDivElement>(null);

  // Выбранный пункт длинного ряда не остаётся за краем экрана.
  useEffect(() => {
    const track = trackRef.current;
    const active = track?.querySelector<HTMLElement>('[data-active="true"]');
    if (!track || !active || track.scrollWidth <= track.clientWidth) return;
    track.scrollTo({ left: active.offsetLeft - (track.clientWidth - active.offsetWidth) / 2, behavior: smooth() });
  }, [value]);

  return (
    <div
      ref={trackRef}
      role={tabs ? 'tablist' : 'radiogroup'}
      aria-label={label}
      onKeyDown={(event) => moveChoice(event, options, value, onChange)}
      className={`aj-rail relative flex max-w-full overflow-x-auto rounded-[18px] bg-surface-2 p-1 ${fill ? 'w-full' : 'w-fit'} ${className}`}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role={tabs ? 'tab' : 'radio'}
            aria-selected={tabs ? active : undefined}
            aria-checked={tabs ? undefined : active}
            aria-label={option.title}
            title={option.title}
            tabIndex={active ? 0 : -1}
            data-segment
            data-active={active}
            onClick={() => onChange(option.value)}
            className={`relative isolate inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${SIZES[size]} ${fill ? 'flex-1 basis-0 !px-2 max-[374px]:!px-1.5 max-[374px]:text-[14px]' : ''} ${
              active ? (tone === 'brand' ? 'text-on-marker focus-visible:ring-on-marker' : 'text-ink') : 'text-ink-2 hover:text-ink'
            }`}
          >
            {active && <NavPill id={`seg-${id}`} className={`rounded-[14px] ${tone === 'soft' ? '!bg-thumb shadow-[0_1px_3px_rgb(3_24_38/.14)]' : ''}`} />}
            {option.icon && <Icon name={option.icon} size={17} />}
            {option.label}
            {option.count !== undefined && (
              <span className={`text-[13px] font-semibold ${active && tone === 'brand' ? 'text-on-marker/85' : 'text-ink-3'}`}>{option.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Выбор одного варианта крупными плитками: вид события, тип материала.
 * Для форм, где варианты важнее показать целиком, чем уместить в строку.
 */
export function Choices<T extends string>({
  value,
  onChange,
  options,
  label,
  hint,
  rows = false,
  className = 'grid-cols-2 sm:grid-cols-4',
}: {
  value: T;
  onChange: (value: T) => void;
  /** У плитки значок или свой рисунок (mark). */
  options: ({ value: T; label: string; text?: string } & ({ icon: IconName } | { mark: ReactNode }))[];
  label: string;
  hint?: ReactNode;
  /** На телефоне плитки ложатся строками, значок слева: так помещаются варианты с пояснением. */
  rows?: boolean;
  /** Сетка плиток. */
  className?: string;
}) {
  const id = useId();
  return (
    <FieldShell id={id} group="radiogroup" label={label} hint={hint} onKeyDown={(event) => moveChoice(event, options, value, onChange)}>
      <div className={`grid gap-2 ${className}`}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              data-segment
              onClick={() => {
                haptic();
                onChange(option.value);
              }}
              className={`relative isolate flex min-h-[76px] flex-col ${option.text ? '' : 'justify-between'} ${rows ? 'max-sm:min-h-0 max-sm:flex-row max-sm:gap-3' : ''} gap-2.5 rounded-[18px] p-3.5 text-left outline-none [--press:.96] max-[339px]:px-2 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                active ? 'text-on-marker' : 'bg-surface-2 text-ink hover:bg-line'
              }`}
            >
              {active && <NavPill id={`choice-${id}`} className="rounded-[18px]" />}
              {'icon' in option ? <Icon name={option.icon} size={21} className={`shrink-0 ${active ? '' : 'text-ink-3'}`} /> : <span className={active ? '' : 'text-ink-3'}>{option.mark}</span>}
              <span className="min-w-0">
                <span className="block text-[15px] font-bold leading-tight max-[339px]:text-[14px]">{option.label}</span>
                {option.text && <span className={`mt-1 block text-[13px] leading-snug ${active ? '' : 'text-ink-3'}`}>{option.text}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </FieldShell>
  );
}

/**
 * Выбор одного варианта из коротких кнопок, которые переносятся по строкам:
 * классы школы. Пока ничего не выбрано, value пустой.
 */
export function ChipChoices<T extends string>({
  value,
  onChange,
  options,
  label,
  hint,
  error,
}: {
  value: T | '';
  onChange: (value: T) => void;
  /** Число рядом с подписью и слова к нему для программы чтения с экрана. */
  options: { value: T; label: string; count?: number; countLabel?: string }[];
  label: string;
  hint?: ReactNode;
  error?: string | null;
}) {
  const id = useId();
  const none = !options.some((option) => option.value === value);
  return (
    <FieldShell id={id} group="radiogroup" label={label} hint={hint} error={error} onKeyDown={(event) => moveChoice<string>(event, options, value, (next) => onChange(next as T))}>
      <div className="flex flex-wrap gap-2">
        {options.map((option, index) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={option.countLabel ? `${option.label}, ${option.countLabel}` : undefined}
              data-invalid={(error && index === 0) || undefined}
              tabIndex={active || (none && index === 0) ? 0 : -1}
              data-segment
              onClick={() => {
                haptic();
                onChange(option.value);
              }}
              className={`relative isolate inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-[14px] px-4 text-[15px] font-bold outline-none [--press:.94] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                active ? 'text-on-marker' : 'bg-surface-2 text-ink hover:bg-line'
              }`}
            >
              {active && <NavPill id={`chips-${id}`} className="rounded-[14px]" />}
              {option.label}
              {option.count !== undefined && <span className={`text-[13px] font-semibold ${active ? 'text-on-marker/85' : 'text-ink-3'}`}>{option.count}</span>}
            </button>
          );
        })}
      </div>
    </FieldShell>
  );
}

/**
 * Кнопка-фильтр, которая остаётся нажатой. У выбранной выезжает галочка:
 * состояние видно и без цвета. Чипы, которые переносятся по строкам, берут
 * `steady`: от галочки они становились шире, и соседи прыгали из-под пальца.
 */
export function Chip({
  selected,
  onClick,
  children,
  icon,
  onSurface = false,
  steady = false,
  disabled = false,
  className = '',
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  icon?: IconName;
  onSurface?: boolean;
  /** Ширина одна и та же, выбран чип или нет. */
  steady?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-[14.5px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50 pointer-coarse:min-h-11 ${
        selected ? 'bg-marker text-on-marker' : `${onSurface ? 'bg-surface-2' : 'bg-surface'} text-ink-2 hover:text-ink`
      } ${className}`}
    >
      {(!steady || icon) && (
        <span aria-hidden className={`grid overflow-hidden transition-[width,opacity] duration-300 ease-(--ease-out-expo) ${selected || icon ? 'w-[22px] opacity-100' : 'w-0 opacity-0'}`}>
          {selected ? <Icon key="on" name="check" size={16} strokeWidth={2.6} className="aj-draw" /> : icon ? <Icon key="off" name={icon} size={16} /> : null}
        </span>
      )}
      {children}
    </button>
  );
}

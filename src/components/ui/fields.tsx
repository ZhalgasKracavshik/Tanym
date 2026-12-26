'use client';

/**
 * Поля форм: один вид, одна высота, подпись всегда над полем.
 *
 * Подпись не прячется в подсказку внутри поля: начал печатать, и уже не
 * видно, что спрашивали. Ошибка стоит под своим полем и появляется
 * плавно. Вид самих полей — .aj-field в styles/controls.css.
 */

import {
  useId,
  useRef,
  useState,
  type DragEvent,
  type HTMLInputTypeAttribute,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { useStore } from '@/components/StoreProvider';
import { Icon, type IconName } from '@/components/Icon';
import { haptic } from '@/lib/haptics';
import type { Dict } from '@/lib/i18n';
import { SCHOOL_GRADES } from '@/lib/schools';
import { smooth } from '@/lib/scroll';
import { IconButton } from './index';

const TEXT: Dict<{ optional: string; clear: string; remove: string; choose: string; drop: string; kb: string; mb: string; all: string; grades: string; grade: (n: number) => string }> = {
  ru: { optional: 'необязательно', clear: 'Очистить', remove: 'Убрать файл', choose: 'Выбрать файл', drop: 'или перетащите сюда', kb: 'КБ', mb: 'МБ', all: 'Для всех', grades: 'Классы', grade: (n) => `${n} класс` },
  kk: { optional: 'міндетті емес', clear: 'Тазалау', remove: 'Файлды алып тастау', choose: 'Файл таңдау', drop: 'немесе осында сүйреңіз', kb: 'КБ', mb: 'МБ', all: 'Барлығына', grades: 'Сыныптар', grade: (n) => `${n}-сынып` },
  en: { optional: 'optional', clear: 'Clear', remove: 'Remove file', choose: 'Choose a file', drop: 'or drop it here', kb: 'KB', mb: 'MB', all: 'Everyone', grades: 'Grades', grade: (n) => `Grade ${n}` },
};

/** Последний непустой текст: сообщение тает целиком, а не обрывается. */
function useSticky(value?: string | null): string | undefined {
  const [sticky, setSticky] = useState(value ?? undefined);
  if (value && value !== sticky) setSticky(value);
  return sticky;
}

interface ShellProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  /** Пометка «необязательно» рядом с подписью. */
  optional?: boolean;
  className?: string;
}

/** Подпись, поле, подсказка и ошибка. Нужен и для нестандартных полей. */
export function FieldShell({
  id,
  label,
  hint,
  error,
  optional,
  aside,
  group = false,
  onKeyDown,
  className = '',
  children,
}: ShellProps & {
  id: string;
  aside?: ReactNode;
  /** Внутри несколько кнопок, а не одно поле: подпись становится заголовком группы. */
  group?: boolean | 'radiogroup';
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  children: ReactNode;
}) {
  const { state } = useStore();
  const caption = (
    <>
      {label}
      {optional && <span className="inline-block font-medium text-ink-3">&ensp;{TEXT[state.language].optional}</span>}
    </>
  );
  const captionClass = 'text-[15px] font-bold leading-snug text-ink';
  return (
    <div className={`min-w-0 ${className}`} role={group === true ? 'group' : group || undefined} aria-labelledby={group ? `${id}-label` : undefined} onKeyDown={onKeyDown}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        {group ? (
          <span id={`${id}-label`} className={captionClass}>
            {caption}
          </span>
        ) : (
          <label htmlFor={id} className={captionClass}>
            {caption}
          </label>
        )}
        {aside}
      </div>
      {children}
      <ErrorNote id={`${id}-error`} error={error} />
      {hint && !error && (
        <p id={`${id}-hint`} className="pt-2 text-sm leading-snug text-ink-3">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Ошибка под полем: раздвигает место плавно и так же плавно уходит. */
function ErrorNote({ id, error, className = '' }: { id: string; error?: string | null; className?: string }) {
  const shown = useSticky(error);
  return (
    <div className="aj-note" data-show={!!error}>
      <div>
        <p id={id} role={error ? 'alert' : undefined} className={`flex items-start gap-1.5 pt-2 text-sm font-semibold leading-snug text-hot ${className}`}>
          {shown && <Icon name="alert" size={16} className="mt-px shrink-0" />}
          {shown}
        </p>
      </div>
    </div>
  );
}

/** Раздел длинной формы: заголовок и поля под ним на одной карточке. */
export function FormSection({ title, hint, children, className = '' }: { title: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[28px] bg-surface p-5 sm:p-7 ${className}`}>
      <h2 className="text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{title}</h2>
      {hint && <p className="mt-1.5 text-[15px] leading-snug text-ink-3">{hint}</p>}
      <div className="mt-5 space-y-6">{children}</div>
    </section>
  );
}

const described = (id: string, error?: string | null, hint?: ReactNode) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

/** Сколько осталось до предела: видно, только когда он близко. */
function Counter({ length, max }: { length: number; max?: number }) {
  if (!max || length < max * 0.7) return null;
  return <span className={`aj-rise shrink-0 text-[13px] font-semibold tabular-nums ${length >= max ? 'text-hot' : 'text-ink-3'}`}>{`${length} / ${max}`}</span>;
}

type NativeInput = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'className' | 'type'>;

export function TextField({
  label,
  hint,
  error,
  optional,
  className,
  value,
  onChange,
  icon,
  suffix,
  type = 'text',
  id,
  plain = false,
  ...props
}: ShellProps &
  NativeInput & {
    value: string;
    onChange: (value: string) => void;
    type?: HTMLInputTypeAttribute;
    icon?: IconName;
    /** Единица измерения справа внутри поля: «₸», «мест». */
    suffix?: string;
    /** Поле лежит прямо на фоне страницы, а не на карточке. */
    plain?: boolean;
  }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} optional={optional} className={className} aside={<Counter length={value.length} max={props.maxLength} />}>
      <div className="relative">
        <input
          {...props}
          id={fieldId}
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={described(fieldId, error, hint)}
          className={`aj-field ${plain ? 'aj-field-plain' : ''} ${icon ? 'pl-11' : ''} ${suffix ? 'pr-16' : ''}`}
        />
        {icon && <Icon name={icon} size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-3" />}
        {suffix && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-ink-3">{suffix}</span>}
      </div>
    </FieldShell>
  );
}

export function TextArea({
  label,
  hint,
  error,
  optional,
  className,
  value,
  onChange,
  id,
  plain = false,
  ...props
}: ShellProps &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange' | 'className'> & {
    value: string;
    onChange: (value: string) => void;
    plain?: boolean;
  }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} optional={optional} className={className} aside={<Counter length={value.length} max={props.maxLength} />}>
      <textarea
        rows={3}
        {...props}
        id={fieldId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={described(fieldId, error, hint)}
        className={`aj-field ${plain ? 'aj-field-plain' : ''}`}
      />
    </FieldShell>
  );
}

export function SelectField({
  label,
  hint,
  error,
  optional,
  className,
  value,
  onChange,
  options,
  placeholder,
  disabled,
  id,
  plain = false,
}: ShellProps & {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  /** Пустой вариант в начале списка. */
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  plain?: boolean;
}) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} optional={optional} className={className}>
      <SelectBox id={fieldId} value={value} onChange={onChange} options={options} placeholder={placeholder} disabled={disabled} plain={plain} invalid={!!error} describedBy={described(fieldId, error, hint)} />
    </FieldShell>
  );
}

/** Список без подписи над ним: для строк фильтров. Имя даёт `label`. */
export function SelectBox({
  id,
  label,
  value,
  onChange,
  options,
  placeholder,
  disabled,
  plain = false,
  invalid = false,
  describedBy,
  className = '',
}: {
  id?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  disabled?: boolean;
  plain?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <select
        id={id}
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        className={`aj-field ${plain ? 'aj-field-plain' : ''} ${value === '' ? 'text-ink-3' : ''}`}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <Icon name="chevron-down" size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-ink-3" />
    </div>
  );
}

/** Поиск: лупа слева, крестик появляется вместе с текстом, Esc очищает. */
export function SearchField({
  value,
  onChange,
  label,
  placeholder,
  plain = true,
  className = '',
  ...props
}: NativeInput & {
  value: string;
  onChange: (value: string) => void;
  label: string;
  plain?: boolean;
  className?: string;
}) {
  const { state } = useStore();
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className={`relative ${className}`}>
      <Icon name="search" size={20} className="pointer-events-none absolute left-4 top-1/2 z-[1] -translate-y-1/2 text-ink-3" />
      <input
        {...props}
        ref={inputRef}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        value={value}
        aria-label={label}
        placeholder={placeholder ?? label}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value) {
            event.preventDefault();
            onChange('');
          }
        }}
        className={`aj-field rounded-full pl-12 ${plain ? 'aj-field-plain' : ''} ${value ? 'pr-12' : 'pr-4'}`}
      />
      {value && (
        <IconButton
          icon="close"
          label={TEXT[state.language].clear}
          tip={false}
          size={40}
          iconSize={17}
          className="aj-pop !absolute right-[5px] top-[5px]"
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}

/** Галочка со строкой текста: нажимается вся строка. */
export function CheckRow({
  checked,
  onChange,
  children,
  hint,
  error,
  disabled,
  className = '',
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label className={`flex min-h-11 cursor-pointer items-start gap-3 py-2.5 ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}>
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => {
            haptic();
            onChange(event.target.checked);
          }}
          className="aj-check"
        />
        <span className="min-w-0 pt-px text-[15px] leading-snug text-ink">
          {children}
          {hint && <span className="mt-0.5 block text-sm text-ink-3">{hint}</span>}
        </span>
      </label>
      <ErrorNote id={`${id}-error`} error={error} className="-mt-1 pl-9" />
    </div>
  );
}

/** Тумблер. Настоящий переключатель браузера, поэтому на iPhone отзывается вибрацией. */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label?: string; disabled?: boolean }) {
  // Атрибут switch понимает только Safari; React о нём не знает.
  const native = { switch: '' } as Record<string, string>;
  return (
    <span className="aj-switch">
      <input
        type="checkbox"
        role="switch"
        {...native}
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => {
          haptic();
          onChange(event.target.checked);
        }}
      />
      <span aria-hidden />
    </span>
  );
}

/** Строка настройки с тумблером справа: нажимается целиком. */
export function SwitchRow({
  checked,
  onChange,
  label,
  hint,
  icon,
  disabled,
  className = '',
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  icon?: IconName;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label className={`flex cursor-pointer items-start gap-4 py-3 ${disabled ? 'cursor-not-allowed' : ''} ${className}`}>
      {icon && (
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[14px] transition-colors duration-200 ${checked ? 'bg-brand-soft text-brand-ink' : 'bg-surface-2 text-ink-3'}`}>
          <Icon name={icon} size={19} />
        </span>
      )}
      {/* Одна строка встаёт вровень со значком, длинное пояснение растёт вниз. */}
      <span className="flex min-h-10 min-w-0 flex-1 flex-col justify-center">
        <span className="block text-[15px] font-bold leading-snug text-ink">{label}</span>
        {hint && <span className="mt-0.5 block text-pretty text-sm leading-snug text-ink-3">{hint}</span>}
      </span>
      <span className="flex h-10 shrink-0 items-center">
        <Switch checked={checked} onChange={onChange} disabled={disabled} />
      </span>
    </label>
  );
}

const GRADE_SETS: [number, number][] = [
  [1, 4],
  [5, 8],
  [9, 11],
];

/**
 * Классы кнопками вместо «9,10,11» текстом: не ошибёшься и сразу видно.
 * Пустой список значит «для всех».
 */
export function GradePicker({
  value,
  onChange,
  label,
  hint,
  error,
  optional,
  className,
}: Omit<ShellProps, 'label'> & { value: number[]; onChange: (value: number[]) => void; label?: ReactNode }) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const id = useId();
  const has = (list: number[]) => list.length === value.length && list.every((grade) => value.includes(grade));
  const range = (from: number, to: number) => SCHOOL_GRADES.filter((grade) => grade >= from && grade <= to);
  const toggle = (grade: number) => onChange(value.includes(grade) ? value.filter((item) => item !== grade) : [...value, grade].sort((a, b) => a - b));
  const pick = (list: number[]) => {
    haptic();
    onChange(has(list) ? [] : list);
  };
  const quickClass = (on: boolean) =>
    `min-h-9 rounded-full px-3 text-[13.5px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-brand pointer-coarse:min-h-11 ${on ? 'text-brand-ink' : 'text-ink-3 hover:text-ink'}`;

  return (
    <FieldShell id={id} group label={label ?? t.grades} hint={hint} error={error} optional={optional} className={className}>
      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
        {SCHOOL_GRADES.map((grade) => {
          const on = value.includes(grade);
          return (
            <button
              key={grade}
              type="button"
              aria-pressed={on}
              aria-label={t.grade(grade)}
              onClick={() => {
                haptic();
                toggle(grade);
              }}
              className={`h-12 rounded-[14px] text-base font-bold outline-none [--press:.9] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                on ? 'bg-marker text-on-marker' : 'bg-surface-2 text-ink-2 hover:bg-line hover:text-ink'
              }`}
            >
              {grade}
            </button>
          );
        })}
      </div>
      <div className="-mx-3 mt-1 flex flex-wrap">
        <button type="button" onClick={() => pick([])} aria-pressed={!value.length} className={quickClass(!value.length)}>
          {t.all}
        </button>
        {GRADE_SETS.map(([from, to]) => (
          <button key={from} type="button" onClick={() => pick(range(from, to))} aria-pressed={has(range(from, to))} className={quickClass(has(range(from, to)))}>
            {`${from}–${to}`}
          </button>
        ))}
      </div>
    </FieldShell>
  );
}

function fileSize(bytes: number, t: { kb: string; mb: string }) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} ${t.kb}` : `${(bytes / 1024 / 1024).toFixed(1)} ${t.mb}`;
}

/** Файл: нажать или перетащить. Выбранный виден именем и размером, его можно убрать. */
export function FileDrop({
  file,
  onFile,
  accept,
  label,
  hint,
  error,
  optional,
  icon = 'file',
  className,
}: ShellProps & {
  file: File | null;
  onFile: (file: File | null) => void;
  accept: string;
  icon?: IconName;
}) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) onFile(dropped);
  }

  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional} className={className}>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        aria-invalid={error ? true : undefined}
        aria-describedby={described(id, error, hint)}
        className="peer sr-only"
        onChange={(event) => {
          onFile(event.target.files?.[0] ?? null);
          // Тот же файл можно выбрать снова после «Убрать».
          event.target.value = '';
        }}
      />
      {file ? (
        <div className="aj-rise flex min-h-[72px] items-center gap-3 rounded-[18px] bg-surface-2 py-2.5 pl-3 pr-2">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand-ink">
            <Icon name={file.type.startsWith('image/') ? 'image' : 'file'} size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-bold text-ink">{file.name}</span>
            <span className="block text-sm text-ink-3">{fileSize(file.size, t)}</span>
          </span>
          <IconButton icon="close" label={t.remove} tip={false} onClick={() => onFile(null)} />
        </div>
      ) : (
        <label
          htmlFor={id}
          data-press
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
          className={`flex min-h-[72px] cursor-pointer items-center gap-3 rounded-[18px] py-2.5 pl-3 pr-4 [--press:.985] peer-focus-visible:ring-2 peer-focus-visible:ring-brand ${
            over ? 'bg-brand-soft' : 'bg-surface-2 hover:bg-line'
          }`}
        >
          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-surface text-brand-ink transition-transform duration-300 ease-(--ease-spring) ${over ? '-translate-y-1 scale-105' : ''}`}>
            <Icon name={over ? 'download' : icon} size={22} />
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-bold text-ink">{t.choose}</span>
            <span className="hidden text-sm text-ink-3 pointer-fine:block">{t.drop}</span>
          </span>
        </label>
      )}
    </FieldShell>
  );
}

/**
 * После неудачной отправки: все поля с ошибкой вздрагивают, к первому
 * прокручивает и ставит туда курсор. Без этого на телефоне ошибка остаётся
 * выше экрана, и кажется, что кнопка не работает.
 */
export function revealFirstError(root: ParentNode = document) {
  // Два кадра: за первый React успевает пометить поля и после запроса.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const fields = [...root.querySelectorAll<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')];
      if (!fields.length) return;
      fields[0].scrollIntoView({ block: 'center', behavior: smooth() });
      fields[0].focus({ preventScroll: true });
      for (const field of fields) {
        // Вторая ошибка подряд на том же поле тоже должна быть заметна.
        field.classList.remove('aj-shake');
        void field.offsetWidth;
        field.classList.add('aj-shake');
      }
    }),
  );
}

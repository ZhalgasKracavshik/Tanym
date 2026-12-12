'use client';

/**
 * Кирпичики экранов входа, регистрации и сброса пароля.
 *
 * Раньше эти экраны были тёмным стеклянным дизайном поверх WebGL-дыма —
 * ровно тем, что не совпадает со стилем остального сайта: Taным нигде
 * больше не тёмный, у него белые карточки на `--radius-card`,
 * `--shadow-rest` и терракотовый акцент. Теперь форма живёт на такой же
 * белой карточке, а тёмная дымка осталась только в декоративной левой
 * колонке — том же приёме, что уже используется в кабинете и профиле
 * (тёмная панель-акцент внутри светлой страницы).
 */

import { useEffect, useId, useRef, useState } from 'react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import Link from 'next/link';
import { AnimatePresence } from 'framer-motion';
import { Icon, type IconName } from './Icon';
import { Logo } from './Logo';
import { EASE_OUT, PressButton, Reveal, SuccessCheck, Spinner, motion } from './motion';
import { EventCover } from './EventCover';
import { LanguageSwitch } from './Switches';
import { useLang, type Dict } from '@/lib/i18n';
import { usePublishedEvents } from '@/lib/supabase/events';
import { daysLeftUntil, eventStatus, formatEventDate } from '@/lib/events';
import { pluralRu } from '@/lib/plural';

/* ------------------------------------------------------------------ */
/*  Оболочка: форма слева, индиговая панель с превью продукта справа   */
/* ------------------------------------------------------------------ */

interface HeroFeature {
  icon: IconName;
  text: string;
}

const heroParent = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09, delayChildren: 0.1 } },
};
const heroChild = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: EASE_OUT },
};

const PREVIEW_TEXT: Dict<{
  nearest: string;
  days: (n: number) => string;
  until: (date: string) => string;
  empty: string;
  emptyText: string;
}> = {
  ru: {
    nearest: 'Ближайший дедлайн',
    days: (n) => pluralRu(n, 'день', 'дня', 'дней'),
    until: (date) => `до ${date}`,
    empty: 'Пока ни одного открытого события',
    emptyText: 'Первые олимпиады появятся в афише, как только модератор сверит их сроки.',
  },
  kk: {
    nearest: 'Ең жақын мерзім',
    days: () => 'күн',
    until: (date) => `${date} дейін`,
    empty: 'Әзірге ашық іс-шара жоқ',
    emptyText: 'Модератор мерзімдерін тексергеннен кейін алғашқы олимпиадалар афишада шығады.',
  },
  en: {
    nearest: 'Nearest deadline',
    days: (n) => (n === 1 ? 'day' : 'days'),
    until: (date) => `by ${date}`,
    empty: 'No open events yet',
    emptyText: 'The first olympiads show up here once a moderator has checked their dates.',
  },
};

/**
 * Превью продукта в правой панели: тот же «ближайший дедлайн» и строки
 * афиши, что человек увидит после входа. Раньше здесь была WebGL-дымка —
 * красиво, но ни слова о том, что внутри, и лишний вес на каждой загрузке.
 *
 * События берём из той же афиши, а не из списка в коде. Раньше здесь
 * стояли три выдуманных строки с датами («до 1 декабря», «3 дня»):
 * написанные однажды, они устарели молча, и человек регистрировался ради
 * олимпиады, которой нет. Пока афиша пуста, об этом и говорим.
 */
function ProductPreview() {
  const lang = useLang();
  const t = PREVIEW_TEXT[lang];
  const events = usePublishedEvents();

  // Только то, куда ещё можно успеть, — ближайшие сроки первыми.
  const upcoming = (events ?? [])
    .filter((event) => ['open', 'closing-soon'].includes(eventStatus(event)))
    .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline));

  const first = upcoming[0];
  const rows = upcoming.slice(1, 3);

  /*
    Пока список грузится, не показываем ни дедлайн, ни «событий нет»:
    мигание пустым состоянием читалось бы как ответ, которого ещё нет.
  */
  if (events === null) return <div className="h-[196px]" aria-hidden />;

  if (!first) {
    return (
      <motion.div variants={heroChild} className="rounded-2xl bg-white/[0.07] p-4 ring-1 ring-inset ring-white/10">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-gold">
          <Icon name="calendar" size={12} />
          {t.empty}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-hero-ink-2">{t.emptyText}</p>
      </motion.div>
    );
  }

  const days = daysLeftUntil(first.registrationDeadline);

  return (
    <div className="space-y-2.5">
      <motion.div variants={heroChild} className="rounded-2xl bg-white/[0.07] p-4 ring-1 ring-inset ring-white/10">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-gold">
          <Icon name="flame" size={12} />
          {t.nearest}
        </p>
        <div className="mt-1 flex items-end gap-2">
          <span className="font-display text-5xl font-semibold leading-[0.9] tabular-nums text-gold">{days}</span>
          <span className="pb-0.5 text-lg font-semibold text-hero-ink">{t.days(days)}</span>
          <span className="pb-1 text-xs text-hero-ink-2">{t.until(formatEventDate(first.registrationDeadline, lang))}</span>
        </div>
        <p className="mt-2 text-sm font-semibold text-hero-ink">{first.title}</p>
      </motion.div>
      {rows.map((row) => (
        <motion.div key={row.id} variants={heroChild} className="flex items-center gap-3 rounded-2xl bg-white/[0.05] p-2.5 ring-1 ring-inset ring-white/10">
          <EventCover type={row.type} iconSize={18} className="h-11 w-11 shrink-0 rounded-xl" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-hero-ink">{row.title}</span>
            <span className="block text-xs text-hero-ink-2">{t.until(formatEventDate(row.registrationDeadline, lang))}</span>
          </span>
          <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-hero-ink">
            {daysLeftUntil(row.registrationDeadline)} {t.days(daysLeftUntil(row.registrationDeadline))}
          </span>
        </motion.div>
      ))}
    </div>
  );
}

export function AuthShell({
  heroTitle,
  heroText,
  heroFeatures,
  title,
  subtitle,
  children,
  footer,
}: {
  heroTitle: string;
  /** Необязателен: список фактов о продукте иногда достаточен сам по себе. */
  heroText?: string;
  heroFeatures?: HeroFeature[];
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    // div, а не main: AppShell уже оборачивает бесшовные маршруты в свой <main>.
    <div className="flex min-h-screen w-full bg-bg lg:h-screen">
      {/* --- Форма --- */}
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-8">
          <Link href="/" className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
            <Logo size={26} className="text-ink-900" />
          </Link>
          <LanguageSwitch className="w-40" />
        </div>
        {/* items-center-safe: длинная форма регистрации доскролливается до заголовка. */}
        <div className="flex flex-1 items-center-safe justify-center px-5 py-10 sm:px-8">
          <Reveal immediate className="w-full max-w-[400px]">
            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-ink-900">{title}</h1>
            <p className="mt-1.5 text-[15px] text-ink-3">{subtitle}</p>
            <div className="mt-7">{children}</div>
            {footer && <p className="mt-6 text-center text-sm text-ink-3">{footer}</p>}
          </Reveal>
        </div>
      </div>

      {/* --- Панель продукта (ПК) --- */}
      <div className="relative isolate hidden w-[46%] max-w-[640px] shrink-0 overflow-hidden bg-hero p-10 text-hero-ink lg:flex lg:flex-col lg:justify-center xl:p-14">
        <span aria-hidden className="absolute -right-24 -top-32 -z-10 h-[140%] w-64 rotate-[20deg] rounded-full bg-white/[0.05]" />
        <span aria-hidden className="absolute -bottom-40 left-10 -z-10 h-[90%] w-40 rotate-[20deg] rounded-full bg-gold/[0.07]" />
        <motion.div variants={heroParent} initial="hidden" animate="show" className="mx-auto w-full max-w-md">
          <motion.div variants={heroChild}>
            <h2 className="text-[30px] font-bold leading-[1.15] tracking-[-0.02em] text-balance">{heroTitle}</h2>
            {heroText && <p className="mt-3 text-[15px] leading-relaxed text-hero-ink-2">{heroText}</p>}
          </motion.div>
          <div className="mt-8">
            <ProductPreview />
          </div>
          {heroFeatures && (
            <ul className="mt-8 space-y-3">
              {heroFeatures.map((feature) => (
                <motion.li key={feature.text} variants={heroChild} className="flex items-start gap-3">
                  <Icon name={feature.icon} size={17} className="mt-0.5 shrink-0 text-gold" />
                  <span className="text-[15px] leading-snug text-hero-ink-2">{feature.text}</span>
                </motion.li>
              ))}
            </ul>
          )}
        </motion.div>
      </div>
    </div>
  );
}

/**
 * Переключатель из двух вариантов вместо нативного `<select>`.
 *
 * Роль — не поле ввода, а решение из ровно двух вариантов, и нативный
 * список с плавающей подписью выглядел как обычное текстовое поле: подпись
 * «Я» из одной буквы зависала над значением почти без связи с ним, а сам
 * факт выбора терялся за выпадающим списком. Две видимые кнопки читаются
 * как переключатель сразу, без разворачивания.
 */
export function SegmentedToggle<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; icon: IconName }[];
}) {
  const groupId = useId();
  return (
    <div>
      <span id={groupId} className="text-sm font-medium text-ink-700">
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={groupId} className="mt-2 grid grid-cols-2 gap-2.5">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option.value)}
              className={`flex items-center justify-center gap-2 rounded-[var(--radius-control)] border-2 py-3 text-sm font-semibold outline-none transition-all duration-150 focus-visible:ring-2 focus-visible:ring-brand-500 ${
                active
                  ? 'border-brand-500 bg-brand-50 text-brand-700'
                  : 'border-ink-200 text-ink-500 hover:border-ink-300'
              }`}
            >
              <Icon name={option.icon} size={16} className={active ? 'text-brand-600' : 'text-ink-400'} />
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Поля                                                               */
/* ------------------------------------------------------------------ */

/**
 * Держит последний непустой текст ошибки.
 *
 * Нужен ради самого перехода: `.t-error-msg` тает по `opacity` 220 мс, а
 * если текст убрать из React в тот же момент, что и класс `is-error`,
 * сообщение исчезнет мгновенно и будет таять уже пустая строка — на
 * глаз это читалось бы как «текст оборвался», а не «сообщение аккуратно ушло».
 *
 * setState вызывается прямо в теле рендера, а не в эффекте: это тот самый
 * официально одобренный React случай «подстроить состояние под новый
 * проп» (сравнение с предыдущим значением перед вызовом не даёт уйти в
 * бесконечный цикл). Через эффект пришлось бы ждать лишний кадр после
 * покраски — сообщение на мгновение показывало бы старый текст, прежде
 * чем эффект успевал его обновить.
 */
function useStickyMessage(value?: string): string | undefined {
  const [sticky, setSticky] = useState(value);
  if (value && value !== sticky) setSticky(value);
  return sticky;
}

/**
 * Запускает встряску поля заново на каждую новую попытку отправки.
 *
 * `shakeKey` — счётчик, который растёт при каждом submit(), а не только
 * при неудачном: поле само решает, трясти ли себя, глядя на `error` в
 * момент изменения счётчика. Класс снимается, вызывается reflow и
 * добавляется заново — иначе повторная ошибка на том же поле не
 * переиграла бы анимацию, потому что класс формально не менялся.
 */
function useShake(elementRef: React.RefObject<HTMLElement | null>, error: string | undefined, shakeKey?: number) {
  const lastKey = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (shakeKey === undefined || shakeKey === lastKey.current) return;
    lastKey.current = shakeKey;
    if (!error) return;
    const el = elementRef.current;
    if (!el) return;
    el.classList.remove('is-shaking');
    void el.offsetWidth;
    el.classList.add('is-shaking');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shakeKey, error]);
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  /** Текст ошибки. Пока задан — рамка красная, поле трясётся при новом shakeKey. */
  error?: string;
  /** Счётчик попыток отправки формы — растёт на каждый submit(), см. useShake. */
  shakeKey?: number;
};

export function Field({ label, hint, error, shakeKey, id, className, ...props }: FieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const inputRef = useRef<HTMLInputElement>(null);
  const displayError = useStickyMessage(error);
  useShake(inputRef, error, shakeKey);

  return (
    <div className={`t-input-wrap relative z-0 ${error ? 'is-error' : ''}`}>
      <input
        {...props}
        ref={inputRef}
        id={fieldId}
        placeholder=" "
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={`t-input peer block w-full appearance-none border-0 border-b-2 bg-transparent px-0 pt-5 pb-1.5 text-[15px] text-ink-900 outline-none transition-colors focus:ring-0 ${
          error ? 'is-error' : ''
        } ${className ?? ''}`}
      />
      {/*
        peer-autofill добавлен отдельно от peer-[:not(:placeholder-shown)] —
        не косметика, а обход реального расхождения. У автозаполненного
        браузером поля value меняется не так, как при наборе текста рукой,
        и Chrome не всегда пересчитывает :placeholder-shown у него вовремя.
        Подпись оставалась в «пустой» крупной позиции и печаталась прямо
        поверх значения. :autofill матчится у браузера безошибочно, поэтому
        подпись сворачивается и в этом случае тоже.
      */}
      <label
        htmlFor={fieldId}
        className="absolute top-4 -z-10 origin-[0] -translate-y-0 scale-100 transform text-sm text-ink-400 duration-300 peer-focus:-translate-y-7 peer-focus:scale-75 peer-focus:text-brand-600 peer-[:not(:placeholder-shown)]:-translate-y-7 peer-[:not(:placeholder-shown)]:scale-75 peer-autofill:-translate-y-7 peer-autofill:scale-75"
      >
        {label}
      </label>
      {hint && !error && <span className="mt-1.5 block text-xs text-ink-400">{hint}</span>}
      <p id={`${fieldId}-error`} className="t-error-msg mt-1.5 text-xs font-medium text-danger-600" role="alert">
        {displayError}
      </p>
    </div>
  );
}

/**
 * Пароль с переключателем видимости и той же тряской при ошибке.
 */
export function PasswordField({
  label,
  hint,
  error,
  shakeKey,
  id,
  className,
  ...props
}: FieldProps) {
  const [visible, setVisible] = useState(false);
  const autoId = useId();
  const fieldId = id ?? autoId;
  const inputRef = useRef<HTMLInputElement>(null);
  const displayError = useStickyMessage(error);
  useShake(inputRef, error, shakeKey);

  return (
    <div className={`t-input-wrap relative z-0 ${error ? 'is-error' : ''}`}>
      <input
        {...props}
        ref={inputRef}
        id={fieldId}
        type={visible ? 'text' : 'password'}
        placeholder=" "
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={`t-input peer block w-full appearance-none border-0 border-b-2 bg-transparent px-0 pt-5 pb-1.5 pr-8 text-[15px] text-ink-900 outline-none transition-colors focus:ring-0 ${
          error ? 'is-error' : ''
        } ${className ?? ''}`}
      />
      <label
        htmlFor={fieldId}
        className="absolute top-4 -z-10 origin-[0] -translate-y-0 scale-100 transform text-sm text-ink-400 duration-300 peer-focus:-translate-y-7 peer-focus:scale-75 peer-focus:text-brand-600 peer-[:not(:placeholder-shown)]:-translate-y-7 peer-[:not(:placeholder-shown)]:scale-75 peer-autofill:-translate-y-7 peer-autofill:scale-75"
      >
        {label}
      </label>
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
        className="absolute right-0 top-4 flex h-8 w-8 items-center justify-center text-ink-400 transition-colors hover:text-ink-700"
      >
        <Icon name={visible ? 'eyeOff' : 'eye'} size={16} />
      </button>
      {hint && !error && <span className="mt-1.5 block text-xs text-ink-400">{hint}</span>}
      <p id={`${fieldId}-error`} className="t-error-msg mt-1.5 text-xs font-medium text-danger-600" role="alert">
        {displayError}
      </p>
    </div>
  );
}

/**
 * Поле кода класса: моноширинный шрифт и разрядка.
 */
export function ClassCodeField({
  value,
  onValueChange,
  label,
  hint,
  error,
  shakeKey,
}: {
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  hint?: string;
  error?: string;
  shakeKey?: number;
}) {
  const autoId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const displayError = useStickyMessage(error);
  useShake(inputRef, error, shakeKey);

  return (
    <div className={`t-input-wrap relative z-0 ${error ? 'is-error' : ''}`}>
      <input
        ref={inputRef}
        id={autoId}
        value={value}
        onChange={(event) => onValueChange(event.target.value.toUpperCase())}
        maxLength={6}
        placeholder=" "
        autoCapitalize="characters"
        spellCheck={false}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${autoId}-error` : undefined}
        className={`t-input peer block w-full appearance-none border-0 border-b-2 bg-transparent px-0 pt-5 pb-1.5 text-center font-mono text-lg font-medium tracking-[0.3em] text-ink-900 outline-none transition-colors focus:ring-0 ${
          error ? 'is-error' : ''
        }`}
      />
      <label
        htmlFor={autoId}
        className="absolute top-4 -z-10 origin-[0] -translate-y-0 scale-100 transform text-sm text-ink-400 duration-300 peer-focus:-translate-y-7 peer-focus:scale-75 peer-focus:text-brand-600 peer-[:not(:placeholder-shown)]:-translate-y-7 peer-[:not(:placeholder-shown)]:scale-75"
      >
        {label}
      </label>
      {hint && !error && <span className="mt-1.5 block text-xs text-ink-400">{hint}</span>}
      <p id={`${autoId}-error`} className="t-error-msg mt-1.5 text-xs font-medium text-danger-600" role="alert">
        {displayError}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Кнопки и состояния                                                 */
/* ------------------------------------------------------------------ */

export function SubmitButton({
  children,
  loading,
  success,
  disabled,
  onClick,
  type = 'submit',
}: {
  children: ReactNode;
  loading?: boolean;
  success?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  type?: 'submit' | 'button';
}) {
  return (
    <PressButton
      type={type}
      onClick={onClick}
      disabled={disabled || loading || success}
      className="group flex h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] text-[15px] font-semibold bg-brand text-on-brand hover:bg-brand-600 shadow-[var(--shadow-1)] transition-all duration-300 hover:brightness-105 focus:outline-none focus:ring-2 focus:ring-brand-400 focus:ring-offset-2 focus:ring-offset-bg disabled:opacity-60"
    >
      <AnimatePresence mode="wait" initial={false}>
        {success ? (
          <motion.span
            key="success"
            className="flex items-center gap-2"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <SuccessCheck size={18} />
            Готово
          </motion.span>
        ) : loading ? (
          <motion.span
            key="loading"
            className="flex items-center gap-2"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Spinner />
            Секунду…
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            className="flex items-center gap-2"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {children}
            <svg
              className="h-5 w-5 transform transition-transform group-hover:translate-x-1"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </motion.span>
        )}
      </AnimatePresence>
    </PressButton>
  );
}

/** Сообщение о ходе дела, ошибке или успехе, не привязанное к полю. */
const MESSAGE_TONES = {
  error: 'border-danger-200 bg-danger-50 text-danger-700',
  success: 'border-success-200 bg-success-50 text-success-700',
  // Нейтральный тон: «проверяем ссылку» — не ошибка и не успех, и красным
  // это писать нельзя, иначе человек читает промежуточное состояние как отказ.
  info: 'border-ink-200 bg-ink-50 text-ink-600',
} as const;

export function FormMessage({
  tone,
  children,
}: {
  tone: keyof typeof MESSAGE_TONES;
  children: ReactNode;
}) {
  return (
    <motion.p
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-[var(--radius-control)] border px-4 py-3 text-sm font-medium ${MESSAGE_TONES[tone]}`}
    >
      {children}
    </motion.p>
  );
}

/* ------------------------------------------------------------------ */
/*  Вход через провайдеров                                             */
/* ------------------------------------------------------------------ */

function GoogleMark() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039L38.802 8.841C34.553 4.806 29.613 2.5 24 2.5C11.983 2.5 2.5 11.983 2.5 24s9.483 21.5 21.5 21.5S45.5 36.017 45.5 24c0-1.538-.135-3.022-.389-4.417z" />
      <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12.5 24 12.5c3.059 0 5.842 1.154 7.961 3.039l5.839-5.841C34.553 4.806 29.613 2.5 24 2.5C16.318 2.5 9.642 6.723 6.306 14.691z" />
      <path fill="#4CAF50" d="M24 45.5c5.613 0 10.553-2.306 14.802-6.341l-5.839-5.841C30.842 35.846 27.059 38 24 38c-5.039 0-9.345-2.608-11.124-6.481l-6.571 4.819C9.642 41.277 16.318 45.5 24 45.5z" />
      <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571l5.839 5.841C44.196 35.123 45.5 29.837 45.5 24c0-1.538-.135-3.022-.389-4.417z" />
    </svg>
  );
}

/**
 * Только Google.
 *
 * Apple был на этих кнопках с самого начала оболочки, но Sign in with
 * Apple требует платного аккаунта разработчика и отдельной настройки в
 * консоли Apple — в проекте она не сделана. Кнопка была декорацией:
 * ни один пользователь не вошёл через неё ни разу (проверено по базе:
 * ноль записей auth.identities с provider = apple против пяти через
 * Google), и после нажатия человек утыкался в ошибку. Рабочая кнопка
 * лучше нерабочей, даже если их было две.
 */
export function ProviderButtons({
  onGoogle,
  dividerLabel,
}: {
  onGoogle: () => void;
  dividerLabel: string;
}) {
  return (
    <div>
      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-ink-200" />
        <span className="mx-4 flex-shrink text-xs font-semibold uppercase tracking-widest text-ink-400">
          {dividerLabel}
        </span>
        <div className="flex-grow border-t border-ink-200" />
      </div>

      <PressButton
        type="button"
        onClick={onGoogle}
        className="mt-3 flex h-11 w-full items-center justify-center gap-2.5 rounded-[var(--radius-control)] border border-ink-200 bg-surface text-sm font-semibold text-ink-700 transition-all hover:bg-ink-50"
      >
        <GoogleMark />
        Google
      </PressButton>
    </div>
  );
}

export function AuthLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    // Отрицательные поля по вертикали: зона нажатия ~32px, а строка текста не раздвигается.
    <Link href={href} className="-my-2 inline-block py-2 font-semibold text-brand-600 transition-colors hover:text-brand-700">
      {children}
    </Link>
  );
}

/** Информационный баннер (для учителя) */
export function InfoBanner({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-control)] border border-accent-200 bg-accent-50 px-4 py-3 text-sm text-accent-700">
      {children}
    </div>
  );
}

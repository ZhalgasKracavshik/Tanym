'use client';

/**
 * Кирпичики экранов входа, регистрации и сброса пароля.
 *
 * Слева форма на спокойном фоне, справа живой 3D-город из public/city и
 * LiveCity: новичок сразу видит, что он будет строить. На телефоне город
 * стоит узкой полосой над формой и не отодвигает поля за экран.
 */

import { useEffect, useId, useRef, useState } from 'react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import Link from '@/lib/navigation';
import { AnimatePresence } from 'framer-motion';
import { Icon, type IconName } from './Icon';
import { Logo } from './Logo';
import { EASE_OUT, PressButton, Reveal, SuccessCheck, Spinner, motion } from './motion';
import { LanguageSwitch } from './Switches';
import { CityArt } from './city/CityArt';
import { LiveCity } from './city/LiveCity';
import { NavPill } from './NavPill';

/* ------------------------------------------------------------------ */
/*  Оболочка: форма слева, живой город справа                          */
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

/** Город растёт на глазах: один и тот же ракурс, что и на картинке под ним. */
const CITY_VIEW = { angle: 0.62, incline: 0.5, zoom: 1.7, aim: [0, 3.6, 0] as [number, number, number] };
const FULL_CITY = [3, 3, 3, 3, 3, 3, 3, 3];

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
        <div className="px-5 pt-4 sm:px-8 lg:hidden">
          <CityArt shot="wide" className="h-28 w-full rounded-[24px] sm:h-40" />
        </div>
        {/* items-center-safe: длинная форма регистрации доскролливается до заголовка. */}
        <div className="flex flex-1 items-center-safe justify-center px-5 py-8 sm:px-8 lg:py-10">
          <Reveal immediate className="w-full max-w-[420px]">
            <h1 className="text-[36px] leading-[1.05] text-ink sm:text-[44px]">{title}</h1>
            <p className="mt-2.5 text-[16px] leading-relaxed text-ink-2">{subtitle}</p>
            <div className="mt-7">{children}</div>
            {footer && <p className="mt-6 text-center text-sm text-ink-3">{footer}</p>}
          </Reveal>
        </div>
      </div>

      {/* --- Живая панель (ПК) --- */}
      <div className="hidden w-[46%] max-w-[680px] shrink-0 p-3 lg:block">
        <div className="relative isolate flex h-full flex-col justify-start overflow-hidden rounded-[32px] bg-sea p-10 text-ink xl:p-14">
          <div aria-hidden className="absolute inset-0 -z-10">
            <CityArt shot="side" className="absolute inset-0" />
            <LiveCity tiers={FULL_CITY} view={CITY_VIEW} />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,var(--haze),transparent_46%)]" />
          </div>
          <motion.div variants={heroParent} initial="hidden" animate="show" className="max-w-md">
            <motion.h2
              variants={heroChild}
              className="font-display text-[clamp(34px,3.1vw,48px)] font-extrabold leading-[1.02] tracking-[-0.035em] text-balance"
            >
              {heroTitle}
            </motion.h2>
            {heroText && (
              <motion.p variants={heroChild} className="mt-4 max-w-[38ch] text-[17px] font-medium leading-relaxed text-ink">
                {heroText}
              </motion.p>
            )}
            {heroFeatures && (
              <ul className="mt-8 flex flex-wrap gap-2">
                {heroFeatures.map((feature) => (
                  <motion.li
                    key={feature.text}
                    variants={heroChild}
                    className="inline-flex items-center gap-2 rounded-full bg-glass px-4 py-2.5 text-[14px] font-semibold text-ink backdrop-blur-md"
                  >
                    <Icon name={feature.icon} size={15} className="shrink-0 text-brand-ink" />
                    {feature.text}
                  </motion.li>
                ))}
              </ul>
            )}
          </motion.div>
        </div>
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
      <span id={groupId} className="text-sm font-semibold text-ink-2">
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={groupId} className="mt-2 grid grid-cols-2 rounded-[18px] bg-surface-2 p-1">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option.value)}
              className={`relative isolate flex h-12 items-center justify-center gap-2 rounded-[14px] text-[15px] font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand ${
                active ? 'text-on-marker' : 'text-ink-2 hover:text-ink'
              }`}
            >
              {active && <NavPill id={`toggle-${groupId}`} className="rounded-[14px]" />}
              <Icon name={option.icon} size={17} />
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
        className={`t-input peer block h-[60px] w-full appearance-none rounded-[16px] border-2 bg-surface px-4 pt-6 pb-2 text-[15px] text-ink-900 outline-none transition-colors focus:ring-0 ${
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
        className="pointer-events-none absolute left-4 top-5 origin-[0] transform text-[15px] text-ink-3 duration-200 peer-focus:-translate-y-3 peer-focus:scale-[.8] peer-focus:text-brand-ink peer-[:not(:placeholder-shown)]:-translate-y-3 peer-[:not(:placeholder-shown)]:scale-[.8] peer-autofill:-translate-y-3 peer-autofill:scale-[.8]"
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
        className={`t-input peer block h-[60px] w-full appearance-none rounded-[16px] border-2 bg-surface px-4 pt-6 pb-2 pr-8 text-[15px] text-ink-900 outline-none transition-colors focus:ring-0 ${
          error ? 'is-error' : ''
        } ${className ?? ''}`}
      />
      <label
        htmlFor={fieldId}
        className="pointer-events-none absolute left-4 top-5 origin-[0] transform text-[15px] text-ink-3 duration-200 peer-focus:-translate-y-3 peer-focus:scale-[.8] peer-focus:text-brand-ink peer-[:not(:placeholder-shown)]:-translate-y-3 peer-[:not(:placeholder-shown)]:scale-[.8] peer-autofill:-translate-y-3 peer-autofill:scale-[.8]"
      >
        {label}
      </label>
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
        className="absolute right-2.5 top-2.5 flex h-10 w-10 items-center justify-center text-ink-400 transition-colors hover:text-ink-700"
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
        className={`t-input peer block h-[60px] w-full appearance-none rounded-[16px] border-2 bg-surface px-4 pt-6 pb-2 text-center font-mono text-lg font-medium tracking-[0.3em] text-ink-900 outline-none transition-colors focus:ring-0 ${
          error ? 'is-error' : ''
        }`}
      />
      <label
        htmlFor={autoId}
        className="pointer-events-none absolute left-4 top-5 origin-[0] transform text-[15px] text-ink-3 duration-200 peer-focus:-translate-y-3 peer-focus:scale-[.8] peer-focus:text-brand-ink peer-[:not(:placeholder-shown)]:-translate-y-3 peer-[:not(:placeholder-shown)]:scale-[.8]"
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
      className="group flex h-14 w-full items-center justify-center gap-2 t-lift rounded-[18px] text-[16px] font-bold bg-marker text-on-marker focus:outline-none focus:ring-2 focus:ring-brand-400 focus:ring-offset-2 focus:ring-offset-bg disabled:opacity-60"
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
        <span className="mx-4 flex-shrink text-sm font-medium text-ink-3">
          {dividerLabel}
        </span>
        <div className="flex-grow border-t border-ink-200" />
      </div>

      <PressButton
        type="button"
        onClick={onGoogle}
        className="t-lift mt-3 flex h-14 w-full items-center justify-center gap-2.5 rounded-[18px] bg-surface text-[15px] font-semibold text-ink-900"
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
    <div className="rounded-[var(--radius-control)] bg-accent-50 px-4 py-3 text-sm text-accent-700">
      {children}
    </div>
  );
}

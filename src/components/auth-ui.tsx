'use client';

/**
 * Экраны входа, регистрации и сброса пароля.
 *
 * Слева форма на спокойном фоне, справа живой 3D-город: новичок сразу
 * видит, что он будет строить. На телефоне город стоит узкой полосой над
 * формой и не отодвигает поля за экран.
 */

import { useEffect, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import Link from '@/lib/navigation';
import { useLang, type Dict } from '@/lib/i18n';
import { PASSWORD_TEXT, passwordRules, type PasswordRule } from '@/lib/security/password';
import { Icon, type IconName } from './Icon';
import { Logo } from './Logo';
import { LanguageMenu, LanguageSwitch } from './Switches';
import { ThemeToggle } from './ThemeToggle';
import { CityArt } from './city/CityArt';
import { LiveCity } from './city/LiveCity';
import { Alert, Button, IconButton } from './ui';
import { FieldShell } from './ui/fields';
import { toast } from './ui/Toast';

const TEXT: Dict<{ showPassword: string; hidePassword: string; google: string; googleFailed: string }> = {
  ru: {
    showPassword: 'Показать пароль',
    hidePassword: 'Скрыть пароль',
    google: 'Продолжить с Google',
    googleFailed: 'Страница Google не открылась. Попробуйте ещё раз или войдите по почте.',
  },
  kk: {
    showPassword: 'Құпия сөзді көрсету',
    hidePassword: 'Құпия сөзді жасыру',
    google: 'Google арқылы жалғастыру',
    googleFailed: 'Google беті ашылмады. Қайталап көріңіз немесе пошта арқылы кіріңіз.',
  },
  en: {
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    google: 'Continue with Google',
    googleFailed: 'The Google page did not open. Try again or use your email.',
  },
};

/* ------------------------------------------------------------------ */
/*  Оболочка                                                           */
/* ------------------------------------------------------------------ */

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
  heroText?: string;
  heroFeatures?: { icon: IconName; text: string }[];
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    // div, а не main: AppShell уже оборачивает бесшовные маршруты в свой <main>.
    <div className="flex min-h-dvh w-full bg-bg lg:h-dvh">
      <div className="flex min-w-0 flex-1 flex-col lg:overflow-y-auto">
        <div className="flex items-center gap-2 px-4 pt-3 sm:px-8 sm:pt-5">
          <Link
            href="/"
            data-press
            className="mr-auto flex h-11 items-center rounded-xl px-1 outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Logo size={27} className="text-ink" />
          </Link>
          <LanguageSwitch className="max-[359px]:hidden" />
          <LanguageMenu className="min-[360px]:hidden" />
          <ThemeToggle className="!bg-transparent hover:!bg-surface-2" />
        </div>
        <div className="px-4 pt-3 sm:px-8 lg:hidden">
          <CityArt shot="wide" className="h-28 w-full rounded-[24px] sm:h-40" priority />
        </div>
        {/* items-center-safe: длинная форма регистрации доскролливается до заголовка. */}
        <div className="flex flex-1 items-center-safe justify-center px-4 py-7 sm:px-8 lg:py-10">
          <div className="aj-rise w-full max-w-[420px]">
            <h1 className="text-[36px] leading-[1.05] text-ink sm:text-[44px]">{title}</h1>
            <p className="mt-2.5 text-pretty text-[16px] leading-relaxed text-ink-2">{subtitle}</p>
            <div className="mt-6">{children}</div>
            {footer && <div className="mt-5 text-center text-[15px] text-ink-2">{footer}</div>}
          </div>
        </div>
      </div>

      {/* --- Живая панель (широкий экран) --- */}
      <div className="hidden w-[46%] max-w-[680px] shrink-0 p-3 lg:block">
        <div className="relative isolate flex h-full flex-col justify-start overflow-hidden rounded-[32px] bg-sea p-10 text-ink xl:p-14">
          <div aria-hidden className="absolute inset-0 -z-10">
            <CityArt shot="side" className="absolute inset-0" />
            <LiveCity tiers={FULL_CITY} view={CITY_VIEW} />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,var(--haze),transparent_46%)]" />
          </div>
          <div className="max-w-md">
            <p className="aj-rise font-display text-[clamp(34px,3.1vw,48px)] font-extrabold leading-[1.02] tracking-[-0.035em] text-balance">{heroTitle}</p>
            {heroText && (
              <p className="aj-rise mt-4 max-w-[38ch] text-[17px] font-medium leading-relaxed text-ink" style={{ '--i': 1 } as React.CSSProperties}>
                {heroText}
              </p>
            )}
            {heroFeatures && (
              <ul className="mt-8 flex flex-wrap gap-2">
                {heroFeatures.map((feature, index) => (
                  <li
                    key={feature.text}
                    style={{ '--i': index + 1 } as React.CSSProperties}
                    className="aj-rise inline-flex items-center gap-2 rounded-full bg-glass px-4 py-2.5 text-[14px] font-semibold text-ink backdrop-blur-md"
                  >
                    <Icon name={feature.icon} size={16} className="text-brand-ink" />
                    {feature.text}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Поля                                                               */
/* ------------------------------------------------------------------ */

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> & {
  label: string;
  hint?: ReactNode;
  error?: string;
  inputClassName?: string;
  /** Справа от подписи: «Забыли пароль?». */
  aside?: ReactNode;
  /** Поле на фоне страницы (белое), а не на карточке. */
  plain?: boolean;
};

export function Field({ label, hint, error, id, inputClassName = '', aside, plain = true, ...props }: FieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} aside={aside}>
      <input
        {...props}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        className={`aj-field ${plain ? 'aj-field-plain' : ''} ${inputClassName}`}
      />
    </FieldShell>
  );
}

/** Пароль с переключателем видимости. `rules` показывает требования списком. */
export function PasswordField({
  label,
  hint,
  error,
  id,
  inputClassName = '',
  aside,
  plain = true,
  rules = false,
  value,
  ...props
}: FieldProps & { value: string; rules?: boolean }) {
  const t = TEXT[useLang()];
  const [visible, setVisible] = useState(false);
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} hint={rules ? undefined : hint} error={error} aside={aside}>
      <div className="relative">
        <input
          {...props}
          id={fieldId}
          type={visible ? 'text' : 'password'}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : rules ? `${fieldId}-rules` : hint ? `${fieldId}-hint` : undefined}
          className={`aj-field ${plain ? 'aj-field-plain' : ''} pr-14 ${inputClassName}`}
        />
        <IconButton
          icon={visible ? 'eyeOff' : 'eye'}
          label={visible ? t.hidePassword : t.showPassword}
          tip={false}
          className="!absolute right-[3px] top-[3px]"
          onClick={() => setVisible((v) => !v)}
        />
      </div>
      {rules && <PasswordRules id={`${fieldId}-rules`} password={value} />}
    </FieldShell>
  );
}

const RULES: PasswordRule[] = ['length', 'letters', 'digit', 'symbol'];

/** Требования к паролю отмечаются по мере ввода: не нужно гадать, чего не хватает. */
function PasswordRules({ id, password }: { id: string; password: string }) {
  const text = PASSWORD_TEXT[useLang()].rules;
  const done = passwordRules(password);
  return (
    <ul id={id} className="grid grid-cols-2 gap-x-3 gap-y-1 pt-2.5">
      {RULES.map((rule) => (
        <li key={rule} className={`flex items-center gap-2 text-sm font-medium transition-colors duration-200 ${done[rule] ? 'text-ok' : 'text-ink-3'}`}>
          <span className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full transition-colors duration-200 ${done[rule] ? 'bg-ok text-bg' : 'bg-surface-2'}`}>
            {done[rule] && <Icon name="check" size={12} strokeWidth={3} className="aj-draw" />}
          </span>
          {text[rule]}
        </li>
      ))}
    </ul>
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
    <Button type={type} size="lg" onClick={onClick} disabled={disabled} loading={loading} done={success} className="w-full">
      {children}
    </Button>
  );
}

/** Сообщение о ходе дела, ошибке или успехе, не привязанное к полю. */
export function FormMessage({ tone, children }: { tone: 'error' | 'success' | 'info'; children: ReactNode }) {
  return <Alert tone={tone === 'error' ? 'danger' : tone}>{children}</Alert>;
}

/* ------------------------------------------------------------------ */
/*  Вход через Google                                                  */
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
 * Только Google. Sign in with Apple требует платного аккаунта разработчика,
 * в проекте он не настроен, и кнопка вела бы в ошибку.
 */
export function ProviderButtons({
  onGoogle,
  dividerLabel,
}: {
  /** undefined — вход не начинали (не хватает кода), ok: false — Google не открылся. */
  onGoogle: () => Promise<{ ok: boolean }> | undefined;
  dividerLabel: string;
}) {
  const t = TEXT[useLang()];
  const [busy, setBusy] = useState(false);

  // Вернулись кнопкой «назад» со страницы Google: кольцо не должно крутиться вечно.
  useEffect(() => {
    const reset = () => setBusy(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  return (
    <div className="mt-5">
      <div className="flex items-center gap-4 text-[15px] text-ink-3">
        <span className="h-px flex-1 bg-line" />
        {dividerLabel}
        <span className="h-px flex-1 bg-line" />
      </div>
      <Button
        variant="secondary"
        size="lg"
        loading={busy}
        className="mt-4 w-full !bg-surface"
        onClick={async () => {
          const started = onGoogle();
          if (!started) return;
          setBusy(true);
          // Удалось — страница уже уходит на Google, кольцо остаётся до конца.
          if ((await started).ok) return;
          setBusy(false);
          toast.error(t.googleFailed);
        }}
      >
        <GoogleMark />
        {t.google}
      </Button>
    </div>
  );
}

export function AuthLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    // Отрицательные поля: зона нажатия 44 px, а строка текста не раздвигается.
    <Link
      href={href}
      className="-mx-1.5 -my-3 inline-block rounded-xl px-1.5 py-3 font-bold text-brand-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand"
    >
      {children}
    </Link>
  );
}

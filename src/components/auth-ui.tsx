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
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { Avatar } from './Avatar';
import { Icon, type IconName } from './Icon';
import { homeHref } from './nav';
import { Logo } from './Logo';
import { LanguageMenu, LanguageSwitch } from './Switches';
import { ThemeToggle } from './ThemeToggle';
import { CityArt } from './city/CityArt';
import { LiveCity } from './city/LiveCity';
import { Alert, Button, ButtonLink, IconButton } from './ui';
import { FieldShell } from './ui/fields';
import { toast } from './ui/Toast';

const TEXT: Dict<{
  showPassword: string;
  hidePassword: string;
  google: string;
  googleFailed: string;
  spam: string;
  resend: string;
  resendIn: (seconds: number) => string;
  resent: string;
  tooOften: string;
  sendFailed: string;
  otherEmail: string;
  signedIn: string;
  signedInText: string;
  proceed: string;
}> = {
  ru: {
    showPassword: 'Показать пароль',
    hidePassword: 'Скрыть пароль',
    google: 'Продолжить с Google',
    googleFailed: 'Страница Google не открылась. Попробуйте ещё раз или войдите по почте.',
    spam: 'Письма нет пару минут? Проверьте «Спам» и «Промоакции».',
    resend: 'Отправить письмо ещё раз',
    resendIn: (n) => `Повторно можно через ${n} с`,
    resent: 'Письмо отправлено ещё раз',
    tooOften: 'Письма можно отправлять раз в минуту. Подождите немного.',
    sendFailed: 'Письмо не отправилось. Попробуйте через несколько минут.',
    otherEmail: 'Указать другую почту',
    signedIn: 'Вы уже вошли',
    signedInText: 'На этом устройстве открыт аккаунт:',
    proceed: 'Продолжить',
  },
  kk: {
    showPassword: 'Құпия сөзді көрсету',
    hidePassword: 'Құпия сөзді жасыру',
    google: 'Google арқылы жалғастыру',
    googleFailed: 'Google беті ашылмады. Қайталап көріңіз немесе пошта арқылы кіріңіз.',
    spam: 'Бірнеше минуттан кейін де хат жоқ па? «Спам» мен «Промоакциялар» қалтасын қараңыз.',
    resend: 'Хатты қайта жіберу',
    resendIn: (n) => `${n} с кейін қайта жіберуге болады`,
    resent: 'Хат қайта жіберілді',
    tooOften: 'Хатты минутына бір рет жіберуге болады. Сәл күтіңіз.',
    sendFailed: 'Хат жіберілмеді. Бірнеше минуттан кейін қайталап көріңіз.',
    otherEmail: 'Басқа пошта көрсету',
    signedIn: 'Сіз кіріп қойғансыз',
    signedInText: 'Бұл құрылғыда мына аккаунт ашық:',
    proceed: 'Жалғастыру',
  },
  en: {
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    google: 'Continue with Google',
    googleFailed: 'The Google page did not open. Try again or use your email.',
    spam: 'No email after a couple of minutes? Check Spam and Promotions.',
    resend: 'Send the email again',
    resendIn: (n) => `You can resend in ${n}s`,
    resent: 'Email sent again',
    tooOften: 'Emails can be sent once a minute. Wait a little.',
    sendFailed: 'The email was not sent. Try again in a few minutes.',
    otherEmail: 'Use another email',
    signedIn: 'You are already logged in',
    signedInText: 'This account is open on this device:',
    proceed: 'Continue',
  },
};

/* ------------------------------------------------------------------ */
/*  Оболочка                                                           */
/* ------------------------------------------------------------------ */

/** Город растёт на глазах: один и тот же ракурс, что и на картинке под ним. */
const CITY_VIEW = { angle: 0.62, incline: 0.5, zoom: 1.7, aim: [0, 3.6, 0] as [number, number, number] };
const FULL_CITY = [3, 3, 3, 3, 3, 3, 3, 3];

/** Шапка экранов без меню: логотип, язык и тема. Сюда же своё действие (выход). */
export function AuthBar({ children }: { children?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-4 pt-3 sm:px-8 sm:pt-5">
      <Link
        href="/"
        data-press
        className="mr-auto flex h-11 items-center rounded-xl px-1 outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Logo size={27} className="text-ink" />
      </Link>
      <LanguageSwitch className={children ? 'max-[419px]:hidden' : 'max-[359px]:hidden'} />
      <LanguageMenu className={children ? 'min-[420px]:hidden' : 'min-[360px]:hidden'} />
      <ThemeToggle className="!bg-transparent hover:!bg-surface-2" />
      {children}
    </div>
  );
}

/** Живой город во всю высоту справа от формы. Только широкий экран. */
export function CityPanel({ children }: { children: ReactNode }) {
  return (
    <div className="hidden w-[46%] max-w-[680px] shrink-0 p-3 lg:block">
      <div className="relative isolate flex h-full flex-col justify-start overflow-hidden rounded-[32px] bg-sea p-10 text-ink xl:p-14">
        <div aria-hidden className="absolute inset-0 -z-10">
          <CityArt shot="side" className="absolute inset-0" />
          <LiveCity tiers={FULL_CITY} view={CITY_VIEW} />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,var(--haze),transparent_46%)]" />
        </div>
        <div className="max-w-md">{children}</div>
      </div>
    </div>
  );
}

export function PanelTitle({ children }: { children: ReactNode }) {
  return <p className="aj-rise font-display text-[clamp(34px,3.1vw,48px)] font-extrabold leading-[1.02] tracking-[-0.035em] text-balance">{children}</p>;
}

export function PanelText({ children }: { children: ReactNode }) {
  return (
    <p className="aj-rise mt-4 max-w-[38ch] text-[17px] font-medium leading-relaxed text-ink" style={{ '--i': 1 } as React.CSSProperties}>
      {children}
    </p>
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
        <AuthBar />
        <div className="px-4 pt-3 sm:px-8 lg:hidden">
          <CityArt shot="wide" className="h-28 w-full rounded-[24px] sm:h-40" priority />
        </div>
        {/* На телефоне сразу под картинкой, иначе короткая форма висит посреди пустоты.
            items-center-safe: длинная форма доскролливается до заголовка. */}
        <div className="flex flex-1 items-start justify-center px-4 py-7 sm:px-8 lg:items-center-safe lg:py-10">
          <div className="aj-rise w-full max-w-[420px]">
            <h1 className="text-[36px] leading-[1.05] text-ink sm:text-[44px]">{title}</h1>
            <p className="mt-2.5 text-pretty text-[16px] leading-relaxed text-ink-2">{subtitle}</p>
            <div className="mt-6">{children}</div>
            {footer && <div className="mt-5 text-center text-[15px] text-ink-2">{footer}</div>}
          </div>
        </div>
      </div>

      <CityPanel>
        <PanelTitle>{heroTitle}</PanelTitle>
        {heroText && <PanelText>{heroText}</PanelText>}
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
      </CityPanel>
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

/** «Слишком часто»: Supabase говорит это двумя разными фразами. */
export const isRateLimit = (message?: string) => /rate limit|too many|only request this after/i.test(message ?? '');

/** Пауза между письмами: столько же ждёт сам Supabase. */
const RESEND_WAIT = 60;

/**
 * Письмо ушло: что делать, если его нет, повтор с обратным отсчётом и другая
 * почта. Адрес показывает подзаголовок экрана.
 */
export function MailSent({
  onResend,
  onOther,
  otherLabel,
  wait = RESEND_WAIT,
}: {
  onResend: () => Promise<{ ok: boolean; error?: string }>;
  onOther: () => void;
  otherLabel?: string;
  /** Письмо отправлено давно (раньше этого экрана): ждать не нужно. */
  wait?: number;
}) {
  const t = TEXT[useLang()];
  const [left, setLeft] = useState(wait);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (left <= 0) return;
    const id = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(id);
  }, [left]);

  async function resend() {
    setBusy(true);
    const result = await onResend();
    setBusy(false);
    if (!result.ok) {
      console.error('resend failed:', result.error);
      toast.error(isRateLimit(result.error) ? t.tooOften : t.sendFailed);
      return;
    }
    setLeft(RESEND_WAIT);
    toast(t.resent, { icon: 'mail' });
  }

  return (
    <>
      <p className="flex items-start gap-3 rounded-[18px] bg-surface p-4 text-pretty text-[15px] leading-snug text-ink-2">
        <Icon name="mail" size={20} className="mt-px shrink-0 text-brand-ink" />
        {t.spam}
      </p>
      <Button variant="secondary" size="lg" className="mt-4 w-full tabular-nums" loading={busy} disabled={left > 0} onClick={() => void resend()}>
        {left > 0 ? t.resendIn(left) : t.resend}
      </Button>
      <Button variant="ghost" size="lg" className="mt-1 w-full" onClick={onOther}>
        {otherLabel ?? t.otherEmail}
      </Button>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Вход уже есть                                                      */
/* ------------------------------------------------------------------ */

/**
 * Был ли вход, когда открыли страницу. Важен именно этот момент: после
 * удачного входа с этой же формы сессия появляется раньше, чем страница
 * успевает смениться, и экран «Вы уже вошли» мигал бы.
 */
export function useSignedInAtStart() {
  const { isSignedIn } = useSchoolAuth();
  const [atStart, setAtStart] = useState(isSignedIn);
  return { signedIn: atStart && isSignedIn, leave: () => setAtStart(false) };
}

/**
 * Вместо формы входа и регистрации, когда аккаунт уже открыт. Сами никуда не
 * уводим: если сервер сессию не признаёт, два редиректа гонялись бы по кругу.
 */
export function SignedInScreen({
  heroTitle,
  heroText,
  next,
  other,
  note,
  onLeave,
}: {
  heroTitle: string;
  heroText?: string;
  /** Куда шёл человек. Не шёл никуда — главная его роли. */
  next?: string;
  /** «Войти в другой аккаунт» или «Создать другой аккаунт». */
  other: string;
  note?: string;
  onLeave: () => void;
}) {
  const t = TEXT[useLang()];
  const { profile, email, signOut } = useSchoolAuth();
  const [busy, setBusy] = useState(false);
  const name = profile?.name || email || '';
  return (
    <AuthShell heroTitle={heroTitle} heroText={heroText} title={t.signedIn} subtitle={note ?? t.signedInText}>
      <div className="flex items-center gap-3.5 rounded-[var(--radius-card)] bg-surface p-4">
        <Avatar name={name} colorId={profile?.avatar_color} photoUrl={avatarPhotoUrl(profile?.avatar_photo_path)} size={52} />
        <span className="min-w-0">
          <span className="block truncate text-lg font-extrabold leading-tight tracking-[-0.01em] text-ink">{name}</span>
          {profile?.name && email && <span className="mt-0.5 block truncate text-sm text-ink-3">{email}</span>}
        </span>
      </div>
      <ButtonLink href={next || homeHref(profile?.role)} size="lg" className="mt-5 w-full">
        {t.proceed}
      </ButtonLink>
      <Button
        variant="ghost"
        size="lg"
        className="mt-1 w-full"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          await signOut({ stay: true });
          onLeave();
        }}
      >
        {other}
      </Button>
    </AuthShell>
  );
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

export function AuthLink({ href, onClick, children }: { href: string; onClick?: () => void; children: ReactNode }) {
  return (
    // Отрицательные поля: зона нажатия 44 px, а строка текста не раздвигается.
    <Link
      href={href}
      onClick={onClick}
      className="-mx-1.5 -my-3 inline-block rounded-xl px-1.5 py-3 font-bold text-brand-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand"
    >
      {children}
    </Link>
  );
}

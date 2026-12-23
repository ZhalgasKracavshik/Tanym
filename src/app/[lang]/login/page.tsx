'use client';

/**
 * Вход в аккаунт: почта с паролем или Google.
 *
 * Apple убран: Sign in with Apple требует платного аккаунта разработчика,
 * в проекте он не настроен, и кнопка была декорацией без единого
 * успешного входа (проверено по базе — 0 записей против 5 через Google).
 */

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AuthLink,
  AuthShell,
  Field,
  FormMessage,
  PasswordField,
  ProviderButtons,
  SubmitButton,
} from '@/components/auth-ui';
import { revealFirstError } from '@/components/ui/fields';
import { safeNextPath } from '@/lib/security/redirect';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useLang, type Dict } from '@/lib/i18n';

const TEXT: Dict<{
  heroTitle: string;
  heroText: string;
  title: string;
  subtitle: string;
  email: string;
  emailRequired: string;
  password: string;
  passwordRequired: string;
  invalidCredentials: string;
  linkFailed: string;
  emailNotConfirmed: string;
  rateLimit: string;
  genericError: string;
  forgotPassword: string;
  submit: string;
  or: string;
  noAccount: string;
  register: string;
}> = {
  ru: {
    heroTitle: 'С возвращением',
    heroText: 'Каждая олимпиада и каждый проект строят ваш город дальше.',
    title: 'Вход',
    subtitle: 'Ваши события, сроки и город на месте.',
    email: 'Почта',
    emailRequired: 'Введите почту.',
    password: 'Пароль',
    passwordRequired: 'Введите пароль.',
    invalidCredentials: 'Неверная почта или пароль.',
    linkFailed: 'Ссылка из письма устарела или уже открыта. Войдите паролем.',
    emailNotConfirmed: 'Почта не подтверждена. Откройте ссылку из письма.',
    rateLimit: 'Слишком много попыток. Подождите минуту.',
    genericError: 'Не удалось войти. Проверьте интернет и попробуйте ещё раз.',
    forgotPassword: 'Забыли пароль?',
    submit: 'Войти',
    or: 'или',
    noAccount: 'Ещё нет аккаунта?',
    register: 'Зарегистрироваться',
  },
  kk: {
    heroTitle: 'Қайта қош келдіңіз',
    heroText: 'Әр олимпиада мен әр жоба қалаңызды әрі қарай салады.',
    title: 'Кіру',
    subtitle: 'Іс-шараларыңыз, мерзімдер мен қалаңыз орнында.',
    email: 'Электрондық пошта',
    emailRequired: 'Поштаңызды енгізіңіз.',
    password: 'Құпия сөз',
    passwordRequired: 'Құпия сөзді енгізіңіз.',
    invalidCredentials: 'Пошта немесе құпия сөз қате.',
    linkFailed: 'Хаттағы сілтеме ескірген немесе ашылып қойған. Құпия сөзбен кіріңіз.',
    emailNotConfirmed: 'Пошта расталмаған. Хаттағы сілтемені ашыңыз.',
    rateLimit: 'Тым көп әрекет. Бір минуттан кейін қайталаңыз.',
    genericError: 'Кіру мүмкін болмады. Интернетті тексеріп, қайталап көріңіз.',
    forgotPassword: 'Құпия сөзді ұмыттыңыз ба?',
    submit: 'Кіру',
    or: 'немесе',
    noAccount: 'Аккаунтыңыз жоқ па?',
    register: 'Тіркелу',
  },
  en: {
    heroTitle: 'Welcome back',
    heroText: 'Every olympiad and every project builds your city further.',
    title: 'Log in',
    subtitle: 'Your events, deadlines and city are waiting.',
    email: 'Email',
    emailRequired: 'Enter your email.',
    password: 'Password',
    passwordRequired: 'Enter your password.',
    invalidCredentials: 'Incorrect email or password.',
    linkFailed: 'The email link has expired or was already used. Log in with your password.',
    emailNotConfirmed: 'Email not confirmed. Open the link in the message we sent.',
    rateLimit: 'Too many attempts. Wait a minute.',
    genericError: 'Could not log in. Check your internet and try again.',
    forgotPassword: 'Forgot password?',
    submit: 'Log in',
    or: 'or',
    noAccount: "Don't have an account?",
    register: 'Sign up',
  },
};

/**
 * Обёртка ради useSearchParams: без Suspense Next.js отказывается
 * статически рендерить страницу, потому что параметры адреса известны
 * только на клиенте.
 */
export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const searchParams = useSearchParams();
  const { signInWithPassword, signInWithProvider } = useSchoolAuth();
  const lang = useLang();
  const t = TEXT[lang];

  const nextParam = searchParams.get('next');
  const nextPath = safeNextPath(nextParam, '/dashboard');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [formError, setFormError] = useState<string | null>(null);
  // Пришли из /auth/callback с ошибкой — говорим об этом, а не показываем пустую форму.
  // Прокси переносит исходный адрес в next — ошибка может прийти и внутри него.
  const linkFailed = Boolean(searchParams.get('authError') || nextParam?.includes('authError='));

  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();

  function translateError(message: string): string {
    if (/invalid login credentials/i.test(message)) return t.invalidCredentials;
    if (/email not confirmed/i.test(message)) return t.emailNotConfirmed;
    if (/rate limit|too many/i.test(message)) return t.rateLimit;
    // Незнакомый текст сервера человеку не показываем: он на английском и ничего не объясняет.
    console.error('sign in failed:', message);
    return t.genericError;
  }

  async function submit() {
    setFormError(null);
    setEmailError(email.trim() ? undefined : t.emailRequired);
    setPasswordError(password ? undefined : t.passwordRequired);
    if (!email.trim() || !password) {
      revealFirstError();
      return;
    }

    setStatus('loading');
    const result = await signInWithPassword(email.trim(), password);
    if (!result.ok) {
      setStatus('idle');
      /*
        «Неверная почта или пароль» не говорит, какое поле виновато: Supabase
        намеренно не уточняет это, иначе форма проверяла бы, зарегистрирована
        ли почта. Подсвечиваем пароль, туда смотрят первым. Остальное (нет
        связи, слишком много попыток) к полю не относится.
      */
      const message = translateError(result.error ?? '');
      if (message === t.invalidCredentials) {
        setPasswordError(message);
        revealFirstError();
      } else {
        setFormError(message);
      }
      return;
    }

    setStatus('success');
    /*
      Полная навигация: связка router.replace + router.refresh гонялась
      (refresh перерисовывал /login и отменял переход), а клиентский кэш
      мог держать гостевое дерево или редирект на /mfa. Новый запрос уходит
      со свежими куками, и прокси с серверными гейтами видят сессию сразу.
    */
    window.location.replace(nextPath);
  }

  return (
    <AuthShell
      heroTitle={t.heroTitle}
      heroText={t.heroText}
      title={t.title}
      subtitle={t.subtitle}
      footer={
        <>
          {t.noAccount} <AuthLink href={nextParam ? `/register?next=${encodeURIComponent(nextPath)}` : '/register'}>{t.register}</AuthLink>
        </>
      }
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field
          label={t.email}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="name@mail.kz"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setEmailError(undefined);
          }}
          error={emailError}
        />
        <PasswordField
          label={t.password}
          aside={<AuthLink href="/forgot-password">{t.forgotPassword}</AuthLink>}
          autoComplete="current-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setPasswordError(undefined);
          }}
          error={passwordError}
        />

        {formError && <FormMessage tone="error">{formError}</FormMessage>}
        {!formError && linkFailed && <FormMessage tone="info">{t.linkFailed}</FormMessage>}

        <SubmitButton loading={status === 'loading'} success={status === 'success'}>
          {t.submit}
        </SubmitButton>
      </form>

      <ProviderButtons dividerLabel={t.or} onGoogle={() => signInWithProvider('google', nextPath)} />
    </AuthShell>
  );
}

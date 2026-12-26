'use client';

/**
 * Запрос письма для сброса пароля.
 *
 * После отправки экран не сообщает, существует ли такая почта: иначе форму
 * можно использовать как проверялку «зарегистрирован ли этот человек».
 * Текст одинаковый в обоих случаях.
 */

import { useState } from 'react';
import { AuthLink, AuthShell, Field, FormMessage, MailSent, SubmitButton, isRateLimit } from '@/components/auth-ui';
import { revealFirstError } from '@/components/ui/fields';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useLang, type Dict } from '@/lib/i18n';

const TEXT: Dict<{
  heroTitle: string;
  heroText: string;
  title: string;
  subtitle: string;
  email: string;
  emailRequired: string;
  rateLimit: string;
  genericError: string;
  sentTitle: string;
  /** До и после адреса: сам адрес выделен. */
  sentText: [string, string];
  rememberedPassword: string;
  login: string;
  submit: string;
}> = {
  ru: {
    heroTitle: 'Бывает',
    heroText: 'Укажите почту, и через минуту придёт ссылка для нового пароля.',
    title: 'Забыли пароль?',
    subtitle: 'Пришлём ссылку для смены пароля на вашу почту.',
    email: 'Почта',
    emailRequired: 'Введите адрес почты.',
    rateLimit: 'Слишком много запросов. Подождите минуту.',
    genericError: 'Не удалось отправить письмо. Попробуйте через несколько минут или войдите через Google.',
    sentTitle: 'Проверьте почту',
    sentText: ['Если адрес ', ' зарегистрирован, письмо со ссылкой уже в пути.'],
    rememberedPassword: 'Вспомнили пароль?',
    login: 'Войти',
    submit: 'Отправить ссылку',
  },
  kk: {
    heroTitle: 'Бола береді',
    heroText: 'Поштаңызды көрсетіңіз, жаңа құпия сөзге арналған сілтеме бір минутта келеді.',
    title: 'Құпия сөзді ұмыттыңыз ба?',
    subtitle: 'Құпия сөзді ауыстыруға сілтемені поштаңызға жібереміз.',
    email: 'Электрондық пошта',
    emailRequired: 'Пошта мекенжайын енгізіңіз.',
    rateLimit: 'Тым көп сұрау. Бір минуттан кейін қайталаңыз.',
    genericError: 'Хатты жіберу мүмкін болмады. Бірнеше минуттан кейін қайталаңыз немесе Google арқылы кіріңіз.',
    sentTitle: 'Поштаңызды тексеріңіз',
    sentText: ['Егер ', ' мекенжайы тіркелген болса, сілтемесі бар хат жолда.'],
    rememberedPassword: 'Құпия сөзді есіңізге түсірдіңіз бе?',
    login: 'Кіру',
    submit: 'Сілтемені жіберу',
  },
  en: {
    heroTitle: 'It happens',
    heroText: 'Enter your email and a link for a new password arrives within a minute.',
    title: 'Forgot your password?',
    subtitle: "We'll send a password reset link to your email.",
    email: 'Email',
    emailRequired: 'Enter your email address.',
    rateLimit: 'Too many requests. Wait a minute.',
    genericError: 'Could not send the email. Try again in a few minutes or sign in with Google.',
    sentTitle: 'Check your email',
    sentText: ['If ', ' is registered, a message with the link is on its way.'],
    rememberedPassword: 'Remembered your password?',
    login: 'Log in',
    submit: 'Send link',
  },
};

export default function ForgotPasswordPage() {
  const { sendPasswordReset } = useSchoolAuth();
  const lang = useLang();
  const t = TEXT[lang];

  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'sent'>('idle');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  async function submit() {
    setEmailError(undefined);
    setFormError(null);

    if (!email.trim()) {
      setEmailError(t.emailRequired);
      revealFirstError();
      return;
    }
    setStatus('loading');

    const result = await sendPasswordReset(email.trim());
    if (!result.ok) {
      setStatus('idle');
      // Текст ошибки Supabase (например «Error sending recovery email» при сбое SMTP) наружу не отдаём.
      console.error('password reset failed:', result.error);
      setFormError(isRateLimit(result.error) ? t.rateLimit : t.genericError);
      return;
    }

    setStatus('sent');
  }

  const sent = status === 'sent';
  return (
    <AuthShell
      key={sent ? 'sent' : 'form'}
      heroTitle={t.heroTitle}
      heroText={t.heroText}
      title={sent ? t.sentTitle : t.title}
      subtitle={
        sent ? (
          <>
            {t.sentText[0]}
            <b className="break-words font-bold text-ink">{email.trim()}</b>
            {t.sentText[1]}
          </>
        ) : (
          t.subtitle
        )
      }
      footer={
        <>
          {t.rememberedPassword} <AuthLink href="/login">{t.login}</AuthLink>
        </>
      }
    >
      {sent ? (
        <MailSent onResend={() => sendPasswordReset(email.trim())} onOther={() => setStatus('idle')} />
      ) : (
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
            autoComplete="email"
            inputMode="email"
            placeholder="name@mail.kz"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (emailError) setEmailError(undefined);
            }}
            error={emailError}
          />

          {formError && <FormMessage tone="error">{formError}</FormMessage>}

          <SubmitButton loading={status === 'loading'}>{t.submit}</SubmitButton>
        </form>
      )}
    </AuthShell>
  );
}

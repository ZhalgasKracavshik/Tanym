'use client';

/**
 * Регистрация: одна форма, а не мастер из шагов.
 *
 * Роль выбирается здесь же: ученик или родитель (родителю нужен код от
 * ребёнка). Профиль создаётся отдельным запросом, когда появилась сессия;
 * если почту нужно подтвердить, выбор и код ждут в метаданных пользователя.
 */

import { startTransition, Suspense, useEffect, useId, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AuthLink,
  AuthShell,
  Field,
  FormMessage,
  MailSent,
  PasswordField,
  ProviderButtons,
  SignedInScreen,
  SubmitButton,
  isRateLimit,
  useSignedInAtStart,
} from '@/components/auth-ui';
import type { IconName } from '@/components/Icon';
import { CodeField } from '@/components/ui/CodeField';
import { CheckRow, FieldShell, revealFirstError } from '@/components/ui/fields';
import { Segmented } from '@/components/ui/Segmented';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { checkPersonName } from '@/lib/personName';
import { checkNewPassword, PASSWORD_TEXT } from '@/lib/security/password';
import { safeNextPath } from '@/lib/security/redirect';
import { useLang, type Dict } from '@/lib/i18n';
import { describeRoleError, normalizeParentCode, writePendingParentCode } from '@/lib/supabase/roleErrors';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import Link, { useLocale, useRouter } from '@/lib/navigation';

const TEXT: Dict<{
  heroTitle: string;
  /** Срок, напоминание и третий факт: свой для ученика и для родителя. */
  features: { deadlines: string; reminder: string; student: string; parent: string };
  title: string;
  subtitle: string;
  subtitleParent: string;
  name: string;
  namePlaceholder: string;
  nameHint: string;
  roleLabel: string;
  student: string;
  parent: string;
  parentCode: string;
  parentCodeHint: string;
  askCode: string;
  askMessage: (url: string) => string;
  parentNameHint: string;
  parentAgree: string;
  email: string;
  password: string;
  emailRequired: string;
  passwordRequired: string;
  alreadyRegistered: string;
  alreadyRegisteredParent: string;
  emailSendFailed: string;
  weakPassword: string;
  invalidEmail: string;
  rateLimit: string;
  domainBlocked: string;
  genericSignUpError: string;
  sentTitle: string;
  /** Текст до и после адреса: сам адрес выделен. */
  sentText: [string, string];
  parentCodeRequired: string;
  submit: string;
  or: string;
  haveAccount: string;
  agree: string;
  agreeLink: string;
  agreeRequired: string;
  login: string;
  other: string;
  /** Код родителя открыл ученик или учитель под своим аккаунтом. */
  codeNote: string;
}> = {
  ru: {
    heroTitle: 'Готовы начать?',
    features: {
      deadlines: 'Олимпиады и конкурсы с датой окончания регистрации',
      reminder: 'Напоминание за несколько дней до срока',
      student: 'Город растёт с каждым достижением',
      parent: 'Видно, куда собирается ребёнок',
    },
    title: 'Создать аккаунт',
    subtitle: 'Это займёт минуту. Дальше останется выбрать класс и интересы.',
    subtitleParent: 'Это займёт минуту. Сразу после входа вы увидите события и сроки ребёнка.',
    name: 'Имя и фамилия',
    namePlaceholder: 'Айсултан Жакыпов',
    nameHint: 'Настоящие имя и фамилия: по ним вас узнают друзья и учителя.',
    roleLabel: 'Кто вы',
    student: 'Ученик',
    parent: 'Родитель',
    parentCode: 'Код от ребёнка',
    parentCodeHint: 'Ребёнок создаёт код в настройках, в разделе «Семья». Код действует сутки.',
    askCode: 'Попросить в WhatsApp',
    askMessage: (url) => `Создай, пожалуйста, код для родителя в AltynJol и пришли мне: ${url}`,
    parentNameHint: 'Так вас увидит ребёнок в списке связанных аккаунтов.',
    parentAgree: 'Даю согласие на обработку моих данных.',
    email: 'Почта',
    password: 'Пароль',
    emailRequired: 'Введите почту.',
    passwordRequired: 'Введите пароль.',
    alreadyRegistered: 'Такая почта уже зарегистрирована. Попробуйте войти.',
    emailSendFailed: 'Не получилось отправить письмо подтверждения. Попробуйте через несколько минут или войдите через Google.',
    alreadyRegisteredParent: 'На эту почту уже есть аккаунт, например ученика или через Google, поэтому письмо не придёт. Для родителя укажите другую почту или войдите в существующий аккаунт.',
    weakPassword: PASSWORD_TEXT.ru.short,
    invalidEmail: 'Проверьте адрес почты.',
    rateLimit: 'Слишком много попыток. Подождите минуту.',
    domainBlocked: 'С этой почтой зарегистрироваться нельзя: домен не разрешён администратором.',
    genericSignUpError: 'Не удалось создать аккаунт. Проверьте интернет и попробуйте ещё раз.',
    sentTitle: 'Проверьте почту',
    sentText: ['Письмо ушло на ', '. Откройте ссылку из него, и аккаунт будет готов.'],
    parentCodeRequired: 'Введите код от ребёнка, в нём 8 символов.',
    submit: 'Создать аккаунт',
    or: 'или',
    haveAccount: 'Уже есть аккаунт?',
    agree: `Даю согласие на обработку моих данных. Родители знают, что у меня будет аккаунт в ${SITE_NAME}.`,
    agreeLink: 'Что именно хранится',
    agreeRequired: 'Без согласия зарегистрироваться нельзя.',
    login: 'Войти',
    other: 'Создать другой аккаунт',
    codeNote: 'Код из ссылки нужен родителю, а на этом устройстве открыт другой аккаунт. Выйдите, чтобы создать аккаунт родителя: код сохранится.',
  },
  kk: {
    heroTitle: 'Бастауға дайынсыз ба?',
    features: {
      deadlines: 'Тіркелу мерзімі көрсетілген олимпиадалар мен байқаулар',
      reminder: 'Мерзімге бірнеше күн қалғанда еске салу',
      student: 'Қала әр жетістікпен бірге өседі',
      parent: 'Балаңыздың қайда баратыны көрінеді',
    },
    title: 'Аккаунт құру',
    subtitle: 'Бір минут кетеді. Содан кейін сыныбыңыз бен қызығушылықтарыңызды таңдайсыз.',
    subtitleParent: 'Бір минут кетеді. Кірген соң балаңыздың іс-шаралары мен мерзімдерін бірден көресіз.',
    name: 'Аты-жөні',
    namePlaceholder: 'Айсұлтан Жақыпов',
    nameHint: 'Нақты аты-жөні: достарыңыз бен мұғалімдер сізді осылай таниды.',
    roleLabel: 'Сіз кімсіз',
    student: 'Оқушы',
    parent: 'Ата-ана',
    parentCode: 'Баладан алған код',
    parentCodeHint: 'Бала кодты «Баптаулар» ішіндегі «Отбасы» бөлімінде жасайды. Код бір тәулік жарамды.',
    askCode: 'WhatsApp-та сұрау',
    askMessage: (url) => `AltynJol-да ата-анаға арналған код жасап, маған жіберші: ${url}`,
    parentNameHint: 'Бала сізді байланысқан аккаунттар тізімінде осылай көреді.',
    parentAgree: 'Деректерімді өңдеуге келісемін.',
    email: 'Электрондық пошта',
    password: 'Құпия сөз',
    emailRequired: 'Поштаңызды енгізіңіз.',
    passwordRequired: 'Құпия сөзді енгізіңіз.',
    alreadyRegistered: 'Бұл пошта тіркелген. Кіріп көріңіз.',
    emailSendFailed: 'Растау хатын жіберу мүмкін болмады. Бірнеше минуттан кейін қайталаңыз немесе Google арқылы кіріңіз.',
    alreadyRegisteredParent: 'Бұл поштада аккаунт бар, мысалы оқушының аккаунты немесе Google арқылы ашылған, сондықтан хат келмейді. Ата-ана үшін басқа пошта көрсетіңіз немесе бар аккаунтқа кіріңіз.',
    weakPassword: PASSWORD_TEXT.kk.short,
    invalidEmail: 'Пошта мекенжайын тексеріңіз.',
    rateLimit: 'Тым көп әрекет. Бір минуттан кейін қайталаңыз.',
    domainBlocked: 'Бұл поштамен тіркелу мүмкін емес: доменге әкімші рұқсат бермеген.',
    genericSignUpError: 'Аккаунт құрылмады. Интернетті тексеріп, қайталап көріңіз.',
    sentTitle: 'Поштаңызды тексеріңіз',
    sentText: ['Хат мына мекенжайға кетті: ', '. Хаттағы сілтемені ашыңыз, аккаунт дайын болады.'],
    parentCodeRequired: 'Баладан алған кодты енгізіңіз, онда 8 таңба.',
    submit: 'Аккаунт құру',
    or: 'немесе',
    haveAccount: 'Аккаунтыңыз бар ма?',
    agree: `Деректерімді өңдеуге келісемін. Ата-анам ${SITE_NAME}-да аккаунтым болатынын біледі.`,
    agreeLink: 'Нақты не сақталады',
    agreeRequired: 'Келісімсіз тіркелу мүмкін емес.',
    login: 'Кіру',
    other: 'Басқа аккаунт құру',
    codeNote: 'Сілтемедегі код ата-анаға керек, ал бұл құрылғыда басқа аккаунт ашық. Ата-ана аккаунтын құру үшін шығыңыз: код сақталады.',
  },
  en: {
    heroTitle: 'Ready to start?',
    features: {
      deadlines: 'Olympiads and contests with registration deadlines',
      reminder: 'A reminder a few days before the deadline',
      student: 'Your city grows with every achievement',
      parent: 'You see what your child plans to enter',
    },
    title: 'Create an account',
    subtitle: 'It takes a minute. After that you choose your grade and interests.',
    subtitleParent: 'It takes a minute. Once you sign in, you see the events and deadlines of your child.',
    name: 'Full name',
    namePlaceholder: 'Aisultan Zhakypov',
    nameHint: 'Your real name: friends and teachers will know you by it.',
    roleLabel: 'Who you are',
    student: 'Student',
    parent: 'Parent',
    parentCode: 'Code from your child',
    parentCodeHint: 'Your child creates it in Settings, section Family. It is valid for 24 hours.',
    askCode: 'Ask on WhatsApp',
    askMessage: (url) => `Please create a parent code on AltynJol and send it to me: ${url}`,
    parentNameHint: 'This is how your child will see you in linked accounts.',
    parentAgree: 'I agree to the processing of my data.',
    email: 'Email',
    password: 'Password',
    emailRequired: 'Enter your email.',
    passwordRequired: 'Enter your password.',
    alreadyRegistered: 'This email is already registered. Try logging in.',
    emailSendFailed: 'We could not send the confirmation email. Try again in a few minutes or sign in with Google.',
    alreadyRegisteredParent: 'This email already has an account (for example a student or Google one), so no email will be sent. Use another email for the parent account or log in to the existing one.',
    weakPassword: PASSWORD_TEXT.en.short,
    invalidEmail: 'Check your email address.',
    rateLimit: 'Too many attempts. Wait a minute.',
    domainBlocked: "You can't sign up with this email: the domain isn't allowed.",
    genericSignUpError: 'Could not create the account. Check your internet and try again.',
    sentTitle: 'Check your email',
    sentText: ['We sent a message to ', '. Open the link in it and your account will be ready.'],
    parentCodeRequired: 'Enter the 8-character code from your child.',
    submit: 'Create account',
    or: 'or',
    haveAccount: 'Already have an account?',
    agree: `I agree to the processing of my data. My parents know I will have an account on ${SITE_NAME}.`,
    agreeLink: 'What exactly is stored',
    agreeRequired: 'You cannot sign up without agreeing.',
    login: 'Log in',
    other: 'Create another account',
    codeNote: 'The code in this link is for a parent, but another account is open on this device. Log out to create a parent account: the code will be kept.',
  },
};

function RegisterForm() {
  const { signUpWithPassword, chooseRole, signInWithProvider, resendConfirmation, profile: account } = useSchoolAuth();
  const { signedIn, leave } = useSignedInAtStart();
  const router = useRouter();
  const locale = useLocale();
  const lang = useLang();
  const t = TEXT[lang];

  const [name, setName] = useState('');
  /*
    Две роли на выбор, как в Ulagat: ученик или родитель. Родителю нужен
    код от ребёнка — без него аккаунт родителя ни к кому не привязан и
    смотреть ему нечего. Учителя и модератора назначает админ.
  */
  // Ссылка «Аккаунт родителя» с лендинга открывает форму сразу на родителе.
  const searchParams = useSearchParams();
  // Переход «Уже есть аккаунт» не должен терять страницу, куда человек шёл.
  const carriedNext = safeNextPath(searchParams.get('next'), '');
  const loginHref = carriedNext ? `/login?next=${encodeURIComponent(carriedNext)}` : '/login';
  const [role, setRole] = useState<'student' | 'parent'>(searchParams.get('role') === 'parent' ? 'parent' : 'student');
  const [parentCode, setParentCode] = useState('');
  const [parentCodeError, setParentCodeError] = useState<string | undefined>();
  // Ссылка от ребёнка приносит код после «#»: он не уходит ни на сервер, ни в журналы.
  useEffect(() => {
    const code = normalizeParentCode(new URLSearchParams(window.location.hash.slice(1)).get('code') ?? '');
    if (!/^[A-Z0-9]{8}$/.test(code)) return;
    startTransition(() => {
      setRole('parent');
      setParentCode(code);
    });
  }, []);
  // У вошедшего родителя аккаунт уже есть: ссылка ребёнка ведёт сразу к вводу кода.
  const linkChild = signedIn && account?.role === 'parent' && parentCode.length === 8;
  useEffect(() => {
    if (linkChild) router.replace(`/family#code=${parentCode}`);
  }, [linkChild, parentCode, router]);
  const isParent = role === 'parent';
  const heroFeatures: { icon: IconName; text: string }[] = [
    { icon: 'calendar', text: t.features.deadlines },
    { icon: 'bell', text: t.features.reminder },
    isParent ? { icon: 'users', text: t.features.parent } : { icon: 'building', text: t.features.student },
  ];
  const roleId = useId();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | undefined>();
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  /*
    Согласие — отдельное действие, а не строка мелким шрифтом.

    Продуктом пользуются несовершеннолетние, и «регистрируясь, вы
    соглашаетесь» внизу формы человек не читает и, строго говоря, ни на
    что не соглашается. Галочка требует движения, а ссылка рядом ведёт на
    страницу, где написано конкретно, что хранится и кто это видит.
  */
  const [agreed, setAgreed] = useState(false);
  const [agreeError, setAgreeError] = useState<string | null>(null);

  function translateSignUpError(message: string): string {
    if (/already registered|already exists/i.test(message)) return isParent ? t.alreadyRegisteredParent : t.alreadyRegistered;
    if (/should contain at least one character/i.test(message)) return PASSWORD_TEXT[lang].classes;
    if (/password.*at least|weak password/i.test(message)) return t.weakPassword;
    if (/invalid email/i.test(message)) return t.invalidEmail;
    if (isRateLimit(message)) return t.rateLimit;
    // Почтовый сервер Supabase отказал (адрес не разрешён встроенным SMTP или сбой отправки).
    if (/not authorized|sending .*email|confirmation email|smtp/i.test(message)) return t.emailSendFailed;
    /*
      Текст RLS наружу не пускаем ни при каких обстоятельствах: он всё равно
      ничего не объясняет человеку, а выглядит как поломка сайта.
    */
    if (/row-level security|violates/i.test(message)) return t.domainBlocked;
    console.error('sign up failed:', message);
    return t.genericSignUpError;
  }

  function resetFieldErrors() {
    setFormError(null);
    setNameError(undefined);
    setEmailError(undefined);
    setPasswordError(undefined);
    setParentCodeError(undefined);
  }

  async function submit() {
    resetFieldErrors();
    setAgreeError(null);

    /*
      Имя видят друзья и школа, поэтому проверка строже, чем «поле не
      пустое»: раньше проходила одна буква или набор цифр.
    */
    const checkedName = checkPersonName(name, lang);
    let hasError = false;
    if (!checkedName.ok) {
      setNameError(checkedName.reason);
      hasError = true;
    }
    if (!email.trim()) {
      setEmailError(t.emailRequired);
      hasError = true;
    }
    if (!password) {
      setPasswordError(t.passwordRequired);
      hasError = true;
    }
    if (isParent && parentCode.length !== 8) {
      setParentCodeError(t.parentCodeRequired);
      hasError = true;
    }
    if (!agreed) {
      setAgreeError(t.agreeRequired);
      hasError = true;
    }
    if (hasError || !checkedName.ok) {
      revealFirstError();
      return;
    }

    // Слабый или утёкший пароль отбиваем до создания учётной записи.
    setStatus('loading');
    const passwordIssue = await checkNewPassword(password, lang, email.trim());
    if (passwordIssue) {
      setStatus('idle');
      setPasswordError(passwordIssue);
      revealFirstError();
      return;
    }

    // Гость пришёл сохранить событие — после онбординга вернём его туда же.
    const returnTo = safeNextPath(new URLSearchParams(window.location.search).get('next'), '');
    const signUp = await signUpWithPassword(
      email.trim(),
      password,
      checkedName.value,
      returnTo || undefined,
      isParent ? parentCode : undefined,
    );

    if (!signUp.ok) {
      setStatus('idle');
      const message = translateSignUpError(signUp.error ?? '');
      /*
        Слабый пароль и занятая почта относятся к конкретным полям — но
        распознать это можно только по тексту ошибки, а не по коду:
        Supabase не различает их структурно в этом ответе.
      */
      if (message === t.weakPassword) setPasswordError(message);
      else if (message === t.alreadyRegistered || message === t.alreadyRegisteredParent || message === t.invalidEmail || message === t.domainBlocked) {
        setEmailError(message);
      } else {
        setFormError(message);
      }
      revealFirstError();
      return;
    }

    /*
      Подтверждение почты в этом проекте Supabase включено на уровне
      настроек Auth (Dashboard → Authentication → Providers → Email →
      Confirm email) — так и оставалось всё это время, что бы ни говорил
      комментарий в другом коммите. Проверено напрямую в базе: свежие
      email/password-регистрации остаются в auth.users с email_confirmed_at
      = null и session = null, пока человек не перейдёт по ссылке из письма.

      Без этой проверки chooseRole вызывался сразу после signUp() и падал
      с сырым not_authenticated — POST /api/profile корректно требует
      сессию, а её ещё не было. Если конфирм действительно не нужен на
      MVP — это отключается в дашборде Supabase (описанным выше тумблером),
      а не в этом коде: код должен одинаково верно работать в обоих случаях.
    */
    if (signUp.needsConfirmation) {
      setStatus('idle');
      setSentTo(email.trim());
      window.scrollTo({ top: 0 });
      return;
    }

    const profile = await chooseRole(role, isParent ? parentCode : undefined);
    if (!profile.ok) {
      setStatus('idle');
      if (isParent && profile.error?.startsWith('invite')) setParentCodeError(describeRoleError(profile.error, lang));
      else setFormError(describeRoleError(profile.error, lang));
      revealFirstError();
      return;
    }

    setStatus('success');
    // Ученику — короткий мастер (класс и интересы), родителю — сразу его страница.
    const nextPage = isParent ? '/family' : returnTo ? `/onboarding?next=${encodeURIComponent(returnTo)}` : '/onboarding';
    // Полная навигация — см. login/page.tsx: replace + refresh гонялись.
    window.location.replace(nextPage);
  }

  if (linkChild) return null;
  if (signedIn) {
    return (
      <SignedInScreen
        heroTitle={t.heroTitle}
        next={carriedNext}
        other={t.other}
        note={isParent && parentCode ? t.codeNote : undefined}
        onLeave={leave}
      />
    );
  }

  if (sentTo) {
    return (
      <AuthShell
        heroTitle={t.heroTitle}
        heroFeatures={heroFeatures}
        title={t.sentTitle}
        subtitle={
          <>
            {t.sentText[0]}
            <b className="break-words font-bold text-ink">{sentTo}</b>
            {t.sentText[1]}
          </>
        }
      >
        <MailSent onResend={() => resendConfirmation(sentTo, carriedNext || undefined)} onOther={() => setSentTo(null)} />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      heroTitle={t.heroTitle}
      heroFeatures={heroFeatures}
      title={t.title}
      subtitle={role === 'parent' ? t.subtitleParent : t.subtitle}
      footer={
        <>
          {t.haveAccount}{' '}
          {/* Код ребёнка не должен пропасть по дороге ко входу: его подхватит «Дети». */}
          <AuthLink href={loginHref} onClick={() => writePendingParentCode(isParent && parentCode.length === 8 ? parentCode : null)}>
            {t.login}
          </AuthLink>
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
        <FieldShell id={roleId} group label={t.roleLabel}>
          <Segmented
            value={role}
            onChange={(next) => {
              setRole(next);
              setParentCodeError(undefined);
            }}
            label={t.roleLabel}
            options={[
              { value: 'student', label: t.student, icon: 'backpack' },
              { value: 'parent', label: t.parent, icon: 'users' },
            ]}
            size="lg"
            fill
          />
        </FieldShell>

        {isParent && (
          <div className="aj-rise">
            <CodeField
              plain
              label={t.parentCode}
              value={parentCode}
              clean={normalizeParentCode}
              onChange={(next) => {
                setParentCode(next);
                setParentCodeError(undefined);
              }}
              hint={
                <>
                  {t.parentCodeHint}{' '}
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(t.askMessage(`${SITE_URL}/${locale}/settings/family`))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tap inline-block font-bold text-brand-ink underline-offset-4 hover:underline"
                  >
                    {t.askCode}
                  </a>
                </>
              }
              error={parentCodeError}
            />
          </div>
        )}

        <Field
          label={t.name}
          autoComplete="name"
          placeholder={t.namePlaceholder}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setNameError(undefined);
          }}
          hint={isParent ? t.parentNameHint : t.nameHint}
          error={nameError}
        />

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
          autoComplete="new-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setPasswordError(undefined);
          }}
          rules
          error={passwordError}
        />

        <CheckRow
          checked={agreed}
          onChange={(next) => {
            setAgreed(next);
            if (next) setAgreeError(null);
          }}
          error={agreeError}
        >
          {isParent ? t.parentAgree : t.agree}{' '}
          <Link href="/privacy" className="font-bold text-brand-ink underline-offset-4 hover:underline">
            {t.agreeLink}
          </Link>
        </CheckRow>
        {formError && <FormMessage tone="error">{formError}</FormMessage>}

        <SubmitButton loading={status === 'loading'} success={status === 'success'}>
          {t.submit}
        </SubmitButton>
      </form>

      <ProviderButtons
        dividerLabel={t.or}
        onGoogle={() => {
          // Согласие нужно при любом способе входа, а родителю ещё и код.
          if (isParent && parentCode.length !== 8) setParentCodeError(t.parentCodeRequired);
          if (!agreed) setAgreeError(t.agreeRequired);
          if (!agreed || (isParent && parentCode.length !== 8)) {
            revealFirstError();
            return undefined;
          }
          // Код ждёт в браузере до первого входа (см. AppShell).
          writePendingParentCode(isParent ? parentCode : null);
          // Пришёл по ссылке школы или к событию — вернём туда же.
          const returnTo = safeNextPath(new URLSearchParams(window.location.search).get('next'), '');
          return signInWithProvider('google', isParent ? '/family' : returnTo || '/dashboard');
        }}
      />
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}

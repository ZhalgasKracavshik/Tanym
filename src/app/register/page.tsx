'use client';

/**
 * Регистрация: одна форма, а не мастер из шагов.
 *
 * Роль выбирается здесь же: ученик или родитель (родителю нужен код от
 * ребёнка). Профиль создаётся отдельным запросом, когда появилась сессия;
 * если почту нужно подтвердить, выбор и код ждут в метаданных пользователя.
 */

import { Suspense, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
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
import type { IconName } from '@/components/Icon';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { checkPersonName } from '@/lib/personName';
import { checkNewPassword, PASSWORD_TEXT } from '@/lib/security/password';
import { safeNextPath } from '@/lib/security/redirect';
import { useLang, type Dict } from '@/lib/i18n';
import { describeRoleError, normalizeParentCode, writePendingParentCode } from '@/lib/supabase/roleErrors';
import { SITE_NAME } from '@/lib/site';

/*
  Значки фактов о продукте не зависят от языка — меняется только текст,
  который лежит в TEXT ниже. Порядок здесь и в heroFeatures в TEXT должен
  совпадать: массивы соединяются по индексу при отрисовке.
*/
const HERO_ICONS: IconName[] = ['calendar', 'bell', 'users'];

const TEXT: Dict<{
  heroTitle: string;
  heroFeatures: string[];
  title: string;
  subtitle: string;
  name: string;
  namePlaceholder: string;
  nameHint: string;
  roleLabel: string;
  student: string;
  parent: string;
  parentCode: string;
  parentCodeHint: string;
  parentNameHint: string;
  parentAgree: string;
  email: string;
  password: string;
  passwordHint: string;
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
  confirmEmailNotice: string;
  resend: string;
  resent: string;
  resendWait: (n: number) => string;
  spamHint: string;
  parentCodeRequired: string;
  genericProfileError: string;
  submit: string;
  or: string;
  haveAccount: string;
  dataNote: string;
  dataLink: string;
  agree: string;
  agreeLink: string;
  agreeRequired: string;
  login: string;
}> = {
  ru: {
    heroTitle: 'Готовы начать?',
    heroFeatures: [
      'Олимпиады и конкурсы с датой окончания регистрации',
      'Напоминание за несколько дней до дедлайна',
      'Родители видят, куда вы собираетесь',
    ],
    title: 'Создать аккаунт',
    subtitle: 'Заполните несколько полей — дальше система сделает остальное.',
    name: 'Имя и фамилия',
    namePlaceholder: 'Айсултан Жакыпов',
    nameHint: 'Настоящие имя и фамилия: так вас увидят одноклассники в рейтинге.',
    roleLabel: 'Я',
    student: 'Ученик',
    parent: 'Родитель',
    parentCode: 'Код от ребёнка',
    parentCodeHint: 'Ребёнок создаёт код в своём профиле: «Профиль → Родителям». Код действует сутки.',
    parentNameHint: 'Так вас увидит ребёнок в списке связанных аккаунтов.',
    parentAgree: 'Я согласен с обработкой моих данных.',
    email: 'Почта',
    password: 'Пароль',
    passwordHint: PASSWORD_TEXT.ru.hint,
    emailRequired: 'Введите почту.',
    passwordRequired: 'Введите пароль.',
    alreadyRegistered: 'Такая почта уже зарегистрирована — попробуйте войти.',
    emailSendFailed: 'Не получилось отправить письмо подтверждения. Попробуйте через несколько минут или войдите через Google.',
    alreadyRegisteredParent: 'На эту почту уже есть аккаунт (например, ученика или через Google) — письмо не придёт. Для родителя укажите другую почту или войдите в существующий аккаунт.',
    weakPassword: PASSWORD_TEXT.ru.short,
    invalidEmail: 'Проверьте адрес почты.',
    rateLimit: 'Слишком много попыток. Подождите минуту.',
    domainBlocked: 'С этой почтой зарегистрироваться нельзя — домен не разрешён администратором.',
    genericSignUpError: 'Не удалось зарегистрироваться.',
    confirmEmailNotice: 'Мы отправили письмо для подтверждения. Откройте ссылку из него, и аккаунт будет готов.',
    resend: 'Отправить письмо ещё раз',
    resent: 'Письмо отправлено повторно.',
    resendWait: (n) => `Повторно можно через ${n} с`,
    spamHint: 'Письма нет пару минут? Проверьте «Спам» и «Промоакции».',
    parentCodeRequired: 'Введите код от ребёнка — 8 символов.',
    genericProfileError: 'Не удалось создать профиль.',
    submit: 'Зарегистрироваться',
    or: 'или',
    haveAccount: 'Уже есть аккаунт?',
    dataNote: `Регистрируясь, вы подтверждаете, что родители знают о ваших занятиях в ${SITE_NAME}.`,
    dataLink: 'Что мы храним',
    agree: `Я согласен с обработкой данных и подтверждаю, что родители знают о моих занятиях в ${SITE_NAME}.`,
    agreeLink: 'Что именно хранится',
    agreeRequired: 'Без согласия зарегистрироваться нельзя.',
    login: 'Войти',
  },
  kk: {
    heroTitle: 'Бастауға дайынсыз ба?',
    heroFeatures: [
      'Тіркелу мерзімі көрсетілген олимпиадалар мен байқаулар',
      'Дедлайнға бірнеше күн қалғанда еске салу',
      'Ата-ана қайда баратыныңызды көреді',
    ],
    title: 'Аккаунт құру',
    subtitle: 'Бірнеше өрісті толтырыңыз — қалғанын жүйе өзі жасайды.',
    name: 'Аты-жөні',
    namePlaceholder: 'Айсұлтан Жақыпов',
    nameHint: 'Нақты аты-жөні: сыныптастарыңыз сізді рейтингте осылай көреді.',
    roleLabel: 'Мен',
    student: 'Оқушы',
    parent: 'Ата-ана',
    parentCode: 'Баладан алған код',
    parentCodeHint: 'Бала кодты өз профилінде жасайды: «Профиль → Ата-аналарға». Код бір тәулік жарамды.',
    parentNameHint: 'Бала сізді байланысқан аккаунттар тізімінде осылай көреді.',
    parentAgree: 'Деректерімді өңдеуге келісемін.',
    email: 'Электрондық пошта',
    password: 'Құпия сөз',
    passwordHint: PASSWORD_TEXT.kk.hint,
    emailRequired: 'Поштаңызды енгізіңіз.',
    passwordRequired: 'Құпия сөзді енгізіңіз.',
    alreadyRegistered: 'Бұл пошта тіркелген — кіріп көріңіз.',
    emailSendFailed: 'Растау хатын жіберу мүмкін болмады. Бірнеше минуттан кейін қайталаңыз немесе Google арқылы кіріңіз.',
    alreadyRegisteredParent: 'Бұл поштада аккаунт бар (мысалы, оқушы немесе Google арқылы) — хат келмейді. Ата-ана үшін басқа пошта көрсетіңіз немесе бар аккаунтқа кіріңіз.',
    weakPassword: PASSWORD_TEXT.kk.short,
    invalidEmail: 'Пошта мекенжайын тексеріңіз.',
    rateLimit: 'Тым көп әрекет. Бір минуттан кейін қайталаңыз.',
    domainBlocked: 'Бұл поштамен тіркелу мүмкін емес — доменге әкімші рұқсат бермеген.',
    genericSignUpError: 'Тіркелу мүмкін болмады.',
    confirmEmailNotice: 'Растау хатын жібердік. Хаттағы сілтемені ашыңыз, аккаунт дайын болады.',
    resend: 'Хатты қайта жіберу',
    resent: 'Хат қайта жіберілді.',
    resendWait: (n) => `${n} с кейін қайта жіберуге болады`,
    spamHint: 'Бірнеше минуттан кейін де хат жоқ па? «Спам» мен «Промоакциялар» қалтасын қараңыз.',
    parentCodeRequired: 'Баладан алған кодты енгізіңіз — 8 таңба.',
    genericProfileError: 'Профиль құру мүмкін болмады.',
    submit: 'Тіркелу',
    or: 'немесе',
    haveAccount: 'Аккаунтыңыз бар ма?',
    dataNote: `Тіркелу арқылы ата-анаңыз ${SITE_NAME}-дегі сабақтарыңыз туралы білетінін растайсыз.`,
    dataLink: 'Не сақтаймыз',
    agree: `Деректерді өңдеуге келісемін және ата-анам ${SITE_NAME}-дегі сабақтарым туралы білетінін растаймын.`,
    agreeLink: 'Нақты не сақталады',
    agreeRequired: 'Келісімсіз тіркелу мүмкін емес.',
    login: 'Кіру',
  },
  en: {
    heroTitle: 'Ready to start?',
    heroFeatures: [
      'Olympiads and contests with registration deadlines',
      'A reminder a few days before the deadline',
      'Parents see what you plan to enter',
    ],
    title: 'Create an account',
    subtitle: 'Fill in a few fields — the system handles the rest.',
    name: 'Full name',
    namePlaceholder: 'Aisultan Zhakypov',
    nameHint: 'Your real name: classmates will see it on the leaderboard.',
    roleLabel: 'I am a',
    student: 'Student',
    parent: 'Parent',
    parentCode: 'Code from your child',
    parentCodeHint: 'Your child creates it in their profile: “Profile → For parents”. It is valid for 24 hours.',
    parentNameHint: 'This is how your child will see you in linked accounts.',
    parentAgree: 'I agree to the processing of my data.',
    email: 'Email',
    password: 'Password',
    passwordHint: PASSWORD_TEXT.en.hint,
    emailRequired: 'Enter your email.',
    passwordRequired: 'Enter your password.',
    alreadyRegistered: 'This email is already registered — try logging in.',
    emailSendFailed: 'We could not send the confirmation email. Try again in a few minutes or sign in with Google.',
    alreadyRegisteredParent: 'This email already has an account (for example a student or Google one), so no email will be sent. Use another email for the parent account or log in to the existing one.',
    weakPassword: PASSWORD_TEXT.en.short,
    invalidEmail: 'Check your email address.',
    rateLimit: 'Too many attempts. Wait a minute.',
    domainBlocked: "You can't sign up with this email — the domain isn't allowed.",
    genericSignUpError: 'Could not sign up.',
    confirmEmailNotice: 'We\'ve sent a confirmation email. Open the link in it and your account will be ready.',
    resend: 'Send the email again',
    resent: 'Email sent again.',
    resendWait: (n) => `You can resend in ${n}s`,
    spamHint: 'No email after a couple of minutes? Check Spam and Promotions.',
    parentCodeRequired: 'Enter the 8-character code from your child.',
    genericProfileError: 'Could not create the profile.',
    submit: 'Sign up',
    or: 'or',
    haveAccount: 'Already have an account?',
    dataNote: `By signing up you confirm your parents know you study on ${SITE_NAME}.`,
    dataLink: 'What we store',
    agree: `I agree to the processing of my data and confirm my parents know I study on ${SITE_NAME}.`,
    agreeLink: 'What exactly is stored',
    agreeRequired: 'You cannot sign up without agreeing.',
    login: 'Log in',
  },
};

function RegisterForm() {
  const { signUpWithPassword, chooseRole, signInWithProvider } = useSchoolAuth();
  const lang = useLang();
  const t = TEXT[lang];
  const heroFeatures = HERO_ICONS.map((icon, i) => ({ icon, text: t.heroFeatures[i] }));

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
  const isParent = role === 'parent';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  async function resendConfirmation() {
    if (!sentTo || cooldown > 0) return;
    setCooldown(60);
    setResent(false);
    const { error } = await createClient().auth.resend({
      type: 'signup',
      email: sentTo,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent('/onboarding')}` },
    });
    if (error) setFormError(translateSignUpError(error.message));
    else setResent(true);
  }

  /* Ошибки конкретных полей — см. пояснение в login/page.tsx. */
  const [nameError, setNameError] = useState<string | undefined>();
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [shakeKey, setShakeKey] = useState(0);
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
    if (/rate limit|too many/i.test(message)) return t.rateLimit;
    // Почтовый сервер Supabase отказал (адрес не разрешён встроенным SMTP или сбой отправки).
    if (/not authorized|sending .*email|confirmation email|smtp/i.test(message)) return t.emailSendFailed;
    /*
      Текст RLS наружу не пускаем ни при каких обстоятельствах: он всё равно
      ничего не объясняет человеку, а выглядит как поломка сайта.
    */
    if (/row-level security|violates/i.test(message)) return t.domainBlocked;
    return message;
  }

  function resetFieldErrors() {
    setFormError(null);
    setNotice(null);
    setNameError(undefined);
    setEmailError(undefined);
    setPasswordError(undefined);
    setParentCodeError(undefined);
  }

  async function submit() {
    resetFieldErrors();
    setAgreeError(null);
    setShakeKey((k) => k + 1);

    /*
      Имя видно одноклассникам в рейтинге, поэтому проверка строже, чем
      «поле не пустое»: раньше проходила одна буква или набор цифр.
    */
    const checkedName = checkPersonName(name);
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
    const code = normalizeParentCode(parentCode);
    if (isParent && code.length !== 8) {
      setParentCodeError(t.parentCodeRequired);
      hasError = true;
    }
    if (!agreed) {
      setAgreeError(t.agreeRequired);
      hasError = true;
    }
    if (hasError || !checkedName.ok) return;

    // Слабый или утёкший пароль отбиваем до создания учётной записи.
    setStatus('loading');
    const passwordIssue = await checkNewPassword(password, lang, email.trim());
    if (passwordIssue) {
      setStatus('idle');
      setPasswordError(passwordIssue);
      return;
    }
    setStatus('loading');

    // Гость пришёл сохранить событие — после онбординга вернём его туда же.
    const returnTo = safeNextPath(new URLSearchParams(window.location.search).get('next'), '');
    const signUp = await signUpWithPassword(
      email.trim(),
      password,
      checkedName.value,
      returnTo || undefined,
      isParent ? code : undefined,
    );

    if (!signUp.ok) {
      setStatus('idle');
      const message = translateSignUpError(signUp.error ?? t.genericSignUpError);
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
      setShakeKey((k) => k + 1);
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
      setNotice(t.confirmEmailNotice);
      setSentTo(email.trim());
      setCooldown(60);
      return;
    }

    const profile = await chooseRole(role, isParent ? code : undefined);
    if (!profile.ok) {
      setStatus('idle');
      if (isParent && profile.error?.startsWith('invite')) setParentCodeError(describeRoleError(profile.error));
      else setFormError(describeRoleError(profile.error ?? t.genericProfileError));
      setShakeKey((k) => k + 1);
      return;
    }

    setStatus('success');
    // Ученику — короткий мастер (класс и интересы), родителю — сразу его страница.
    const nextPage = isParent ? '/family' : returnTo ? `/onboarding?next=${encodeURIComponent(returnTo)}` : '/onboarding';
    // Полная навигация — см. login/page.tsx: replace + refresh гонялись.
    window.location.replace(nextPage);
  }

  return (
    <AuthShell
      heroTitle={t.heroTitle}
      heroFeatures={heroFeatures}
      title={t.title}
      subtitle={t.subtitle}
      footer={
        <>
          {t.haveAccount}{' '}
          <AuthLink href={loginHref}>{t.login}</AuthLink>
          {/*
            Строка про данные стоит в подвале формы, а не отдельной
            галочкой «согласен». Галочка, которую жмут не читая, ничего не
            значит; ссылка на страницу, где написано конкретно, что
            хранится и кто это видит, — значит.
          */}
          {/* Про «родители знают» — только ученику: родителю это не к чему. */}
          {!isParent && (
            <span className="mt-2 block text-xs leading-relaxed text-ink-400">
              {t.dataNote} <AuthLink href="/privacy">{t.dataLink}</AuthLink>
            </span>
          )}
        </>
      }
    >
      <form
        className="space-y-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field
          label={t.name}
          autoComplete="name"
          placeholder={t.namePlaceholder}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (nameError) setNameError(undefined);
          }}
          hint={isParent ? t.parentNameHint : t.nameHint}
          error={nameError}
          shakeKey={shakeKey}
        />

        <div>
          <p className="mb-2 text-sm font-semibold text-ink-700">{t.roleLabel}</p>
          <div role="radiogroup" aria-label={t.roleLabel} className="grid grid-cols-2 gap-1 rounded-xl bg-ink-100 p-1">
            {(['student', 'parent'] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={role === option}
                onClick={() => {
                  setRole(option);
                  setParentCodeError(undefined);
                }}
                className={`tap rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                  role === option ? 'bg-surface text-ink-900 shadow-[var(--shadow-rest)]' : 'text-ink-500 hover:text-ink-800'
                }`}
              >
                {option === 'student' ? t.student : t.parent}
              </button>
            ))}
          </div>
        </div>

        {isParent && (
          <Field
            label={t.parentCode}
            autoComplete="off"
            placeholder="7FAF FC61"
            value={parentCode}
            onChange={(event) => {
              setParentCode(event.target.value);
              if (parentCodeError) setParentCodeError(undefined);
            }}
            hint={t.parentCodeHint}
            error={parentCodeError}
            shakeKey={shakeKey}
            className="font-mono uppercase tracking-widest"
          />
        )}


        <Field
          label={t.email}
          type="email"
          autoComplete="email"
          placeholder="name@mail.kz"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (emailError) setEmailError(undefined);
          }}
          error={emailError}
          shakeKey={shakeKey}
        />

        <PasswordField
          label={t.password}
          autoComplete="new-password"
          placeholder="••••••••"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            if (passwordError) setPasswordError(undefined);
          }}
          hint={t.passwordHint}
          error={passwordError}
          shakeKey={shakeKey}
        />

        {formError && <FormMessage tone="error">{formError}</FormMessage>}
        {notice && <FormMessage tone="success">{notice}</FormMessage>}
        {notice && sentTo && (
          <div className="-mt-1 space-y-1.5 text-[13px] text-ink-3">
            <p>{t.spamHint}</p>
            <button
              type="button"
              onClick={() => void resendConfirmation()}
              disabled={cooldown > 0}
              className="font-semibold text-ink-900 underline underline-offset-2 disabled:cursor-default disabled:no-underline disabled:text-ink-3"
            >
              {cooldown > 0 ? t.resendWait(cooldown) : t.resend}
            </button>
            {resent && <p className="text-ok">{t.resent}</p>}
          </div>
        )}

        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(event) => {
              setAgreed(event.target.checked);
              if (event.target.checked) setAgreeError(null);
            }}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-brand-600)]"
          />
          <span className="text-xs leading-relaxed text-ink-500">
            {isParent ? t.parentAgree : t.agree} <AuthLink href="/privacy">{t.agreeLink}</AuthLink>
          </span>
        </label>
        {agreeError && <FormMessage tone="error">{agreeError}</FormMessage>}

        <SubmitButton loading={status === 'loading'} success={status === 'success'}>
          {t.submit}
        </SubmitButton>
      </form>

      <div className="mt-7">
        <ProviderButtons
          dividerLabel={t.or}
          onGoogle={() => {
            // Родителю через Google: код ждёт в браузере до первого входа (см. AppShell).
            const code = normalizeParentCode(parentCode);
            if (isParent && code.length !== 8) {
              setParentCodeError(t.parentCodeRequired);
              setShakeKey((k) => k + 1);
              return;
            }
            writePendingParentCode(isParent ? code : null);
            // Пришёл по ссылке школы или к событию — вернём туда же.
            const returnTo = safeNextPath(new URLSearchParams(window.location.search).get('next'), '');
            void signInWithProvider('google', isParent ? '/family' : returnTo || '/dashboard');
          }}
        />
      </div>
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

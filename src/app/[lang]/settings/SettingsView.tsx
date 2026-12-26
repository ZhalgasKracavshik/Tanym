'use client';

/**
 * Содержимое разделов настроек. Меню и заголовок страницы в SettingsShell.
 *
 * Тумблеры сохраняются сразу и возвращаются, если сервер отказал; отдельной
 * кнопки «Сохранить» здесь нет нигде, кроме пароля.
 */

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { PasswordField } from '@/components/auth-ui';
import { Icon, type IconName } from '@/components/Icon';
import { ParentLinkCard } from '@/components/ParentLinkCard';
import { useProfileSwitch } from '@/components/profile/useProfileSave';
import { useStore } from '@/components/StoreProvider';
import { useThemeChoice } from '@/components/Switches';
import { Button } from '@/components/ui';
import { SwitchRow } from '@/components/ui/fields';
import { Choices } from '@/components/ui/Segmented';
import { PushRow } from '@/components/PushRow';
import { toast } from '@/components/ui/Toast';
import type { Dict, Language } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { isStaff, ROLE_LABELS } from '@/lib/roles';
import { checkNewPassword } from '@/lib/security/password';
import { useMySchool } from '@/lib/supabase/schools';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import type { ThemeChoice } from '@/lib/theme';
import { SECTION_TEXT, sectionAllowed, type SettingsSection } from './sections';

type Pair = { title: string; hint: string };

const TEXT: Dict<{
  email: string;
  noEmail: string;
  confirmed: string;
  unconfirmed: string;
  profile: Pair;
  role: string;
  staff: string;
  password: Pair;
  submit: string;
  changed: string;
  samePassword: string;
  session: string;
  failed: string;
  devices: Pair & { submit: string; done: string; failed: string };
  toEmail: (email: string) => string;
  deadlines: Pair;
  digest: Pair;
  school: Pair;
  instant: string;
  theme: string;
  themes: Record<ThemeChoice, string>;
  themeHint: string;
  language: string;
  children: Pair;
  friends: string;
  discoverable: Pair;
  myEvents: Pair;
  toParents: Pair;
  who: string;
  seesProfile: Pair;
  seesProfileAdult: Pair;
  seesProfileTeacher: Pair;
  seesParent: Pair;
  seesPhone: Pair;
  policy: Pair;
}> = {
  ru: {
    email: 'Почта',
    noEmail: 'Не указана',
    confirmed: 'подтверждена',
    unconfirmed: 'не подтверждена',
    profile: { title: 'Имя, фото и контакты', hint: 'Меняются в профиле' },
    role: 'Роль',
    staff: 'Панель модерации открывается с кодом из приложения (2FA)',
    password: { title: 'Новый пароль', hint: 'Старый перестанет работать сразу. Он нужен, только если входить по почте, а не через Google.' },
    submit: 'Сменить пароль',
    changed: 'Пароль изменён',
    samePassword: 'Это нынешний пароль, нужен другой.',
    session: 'Вход устарел. Войдите заново и повторите.',
    failed: 'Пароль не изменился. Проверьте связь и попробуйте ещё раз.',
    devices: {
      title: 'Другие устройства',
      hint: 'Остался открытым вход на школьном компьютере или чужом телефоне? Его можно завершить отсюда. На этом устройстве ничего не изменится.',
      submit: 'Выйти на других устройствах',
      done: 'На других устройствах вход завершён',
      failed: 'Не получилось завершить вход. Проверьте связь и попробуйте ещё раз.',
    },
    toEmail: (email) => `Письма приходят на ${email}`,
    deadlines: { title: 'Сроки сохранённых событий', hint: 'За неделю и за день до конца регистрации, пока заявка не отмечена поданной.' },
    digest: { title: 'Подборка по понедельникам', hint: 'В 09:00 по Астане: что скоро закроется и что нового для твоего класса.' },
    school: { title: 'Итоги школы по понедельникам', hint: 'В 09:00 по Астане: сколько учеников пришло, сохранило события и подало заявки.' },
    instant: 'Изменения сохраняются сразу',
    theme: 'Тема',
    themes: { light: 'Светлая', dark: 'Тёмная', system: 'Авто' },
    themeHint: '«Авто» повторяет тему телефона или компьютера.',
    language: 'Язык интерфейса',
    children: { title: 'Мои дети', hint: 'События и сроки детей, добавление по коду' },
    friends: 'Друзья',
    discoverable: { title: 'Находить меня в поиске', hint: 'Если выключить, добавить тебя можно будет только по твоей ссылке.' },
    myEvents: { title: 'Показывать друзьям мои события', hint: 'Друзья увидят, какие события у тебя сохранены и куда поданы заявки.' },
    toParents: { title: 'Показывать друзей родителям', hint: 'Привязанный родитель увидит имена и классы друзей, без их профилей и событий.' },
    who: 'Кто что видит',
    seesProfile: { title: 'Профиль', hint: 'Другие ученики видят имя, класс, фото и интересы. Друзья ещё видят «О себе», время на команду, соцсети и события.' },
    seesProfileAdult: { title: 'Профиль', hint: 'Имя и фото видны модераторам и рядом с вашими публикациями.' },
    seesProfileTeacher: { title: 'Профиль', hint: 'Имя видят ученики и коллеги вашей школы, имя и фото видны модераторам.' },
    seesParent: { title: 'Родители', hint: 'Привязанный родитель видит сохранённые события, статусы заявок и сроки. Ответы в архиве не видит.' },
    seesPhone: { title: 'Телефон', hint: 'Номер не показывается никому.' },
    policy: { title: 'Политика конфиденциальности', hint: 'Какие данные хранятся и зачем' },
  },
  kk: {
    email: 'Пошта',
    noEmail: 'Көрсетілмеген',
    confirmed: 'расталған',
    unconfirmed: 'расталмаған',
    profile: { title: 'Аты-жөні, фото және байланыс', hint: 'Профильде өзгертіледі' },
    role: 'Рөл',
    staff: 'Модерация панелі қолданбадағы кодпен (2FA) ашылады',
    password: { title: 'Жаңа құпия сөз', hint: 'Ескісі бірден жұмысын тоқтатады. Ол Google арқылы емес, пошта арқылы кіргенде ғана керек.' },
    submit: 'Құпия сөзді ауыстыру',
    changed: 'Құпия сөз ауысты',
    samePassword: 'Бұл қазіргі құпия сөз, басқасы керек.',
    session: 'Кіру мерзімі өтті. Қайта кіріп, қайталап көріңіз.',
    failed: 'Құпия сөз өзгермеді. Байланысты тексеріп, қайталап көріңіз.',
    devices: {
      title: 'Басқа құрылғылар',
      hint: 'Мектеп компьютерінде немесе бөтен телефонда аккаунт ашық қалды ма? Оны осы жерден жабуға болады. Бұл құрылғыда ештеңе өзгермейді.',
      submit: 'Басқа құрылғылардан шығу',
      done: 'Басқа құрылғылардан шықтыңыз',
      failed: 'Шығу мүмкін болмады. Байланысты тексеріп, қайталап көріңіз.',
    },
    toEmail: (email) => `Хаттар ${email} поштасына келеді`,
    deadlines: { title: 'Сақталған іс-шаралардың мерзімі', hint: 'Тіркелу аяқталуына 7 күн және 1 күн қалғанда, өтінім берілді деп белгіленгенше.' },
    digest: { title: 'Дүйсенбілік топтама', hint: 'Астана уақытымен 09:00-де: жақында не жабылады және сенің сыныбыңа не жаңалық бар.' },
    school: { title: 'Мектептің апталық қорытындысы', hint: 'Дүйсенбіде Астана уақытымен 09:00-де: қанша оқушы қосылды, іс-шара сақтады және өтінім берді.' },
    instant: 'Өзгерістер бірден сақталады',
    theme: 'Тақырып',
    themes: { light: 'Ашық', dark: 'Қараңғы', system: 'Авто' },
    themeHint: '«Авто» телефонның немесе компьютердің тақырыбын қайталайды.',
    language: 'Интерфейс тілі',
    children: { title: 'Балаларым', hint: 'Балалардың іс-шаралары мен мерзімдері, код арқылы қосу' },
    friends: 'Достар',
    discoverable: { title: 'Мені іздеуден табуға болады', hint: 'Өшірсең, сені тек өз сілтемең арқылы қоса алады.' },
    myEvents: { title: 'Іс-шараларымды достарға көрсету', hint: 'Достарың сен сақтаған іс-шаралар мен берген өтінімдерді көреді.' },
    toParents: { title: 'Достарымды ата-анама көрсету', hint: 'Байланған ата-ана достарыңның аты мен сыныбын көреді, профильдері мен іс-шараларын көрмейді.' },
    who: 'Кім нені көреді',
    seesProfile: { title: 'Профиль', hint: 'Басқа оқушылар атыңды, сыныбыңды, фотоңды және қызығушылықтарыңды көреді. Достарың «Өзім туралы», командаға уақытыңды, әлеуметтік желі мен іс-шараларды да көреді.' },
    seesProfileAdult: { title: 'Профиль', hint: 'Атыңыз бен фотоңызды модераторлар және жарияланымдарыңызды оқығандар көреді.' },
    seesProfileTeacher: { title: 'Профиль', hint: 'Атыңызды мектебіңіздің оқушылары мен әріптестеріңіз, атыңыз бен фотоңызды модераторлар көреді.' },
    seesParent: { title: 'Ата-ана', hint: 'Байланған ата-ана сақталған іс-шараларды, өтінім күйін және мерзімдерді көреді. Мұрағаттағы жауаптарды көрмейді.' },
    seesPhone: { title: 'Телефон', hint: 'Нөмір ешкімге көрсетілмейді.' },
    policy: { title: 'Құпиялылық саясаты', hint: 'Қандай деректер не үшін сақталады' },
  },
  en: {
    email: 'Email',
    noEmail: 'Not set',
    confirmed: 'confirmed',
    unconfirmed: 'not confirmed',
    profile: { title: 'Name, photo and contacts', hint: 'Edited in the profile' },
    role: 'Role',
    staff: 'The moderation panel opens with a code from your authenticator app (2FA)',
    password: { title: 'New password', hint: 'The old one stops working at once. You need it only when signing in by email, not with Google.' },
    submit: 'Change password',
    changed: 'Password changed',
    samePassword: 'This is the current password, choose another one.',
    session: 'Your session has expired. Sign in again and repeat.',
    failed: 'The password was not changed. Check your connection and try again.',
    devices: {
      title: 'Other devices',
      hint: 'Left your account open on a school computer or someone else’s phone? Sign out there from here. Nothing changes on this device.',
      submit: 'Sign out on other devices',
      done: 'Signed out on other devices',
      failed: 'Could not sign out. Check your connection and try again.',
    },
    toEmail: (email) => `Emails are sent to ${email}`,
    deadlines: { title: 'Deadlines of saved events', hint: 'A week and a day before registration closes, until you mark the application as sent.' },
    digest: { title: 'Monday digest', hint: 'At 09:00 Astana time: what closes soon and what is new for your grade.' },
    school: { title: 'Monday school summary', hint: 'At 09:00 Astana time: how many students joined, saved events and applied.' },
    instant: 'Changes are saved at once',
    theme: 'Theme',
    themes: { light: 'Light', dark: 'Dark', system: 'Auto' },
    themeHint: '“Auto” follows the theme of your phone or computer.',
    language: 'Interface language',
    children: { title: 'My children', hint: 'Their events and deadlines, adding a child by code' },
    friends: 'Friends',
    discoverable: { title: 'Let others find me in search', hint: 'If this is off, people can add you only with your own link.' },
    myEvents: { title: 'Show my events to friends', hint: 'Friends will see which events you saved and where you applied.' },
    toParents: { title: 'Show my friends to parents', hint: 'A linked parent sees names and grades of your friends, not their profiles or events.' },
    who: 'Who can see what',
    seesProfile: { title: 'Profile', hint: 'Other students see your name, grade, photo and interests. Friends also see your bio, time for a team, social links and events.' },
    seesProfileAdult: { title: 'Profile', hint: 'Your name and photo are visible to moderators and next to what you publish.' },
    seesProfileTeacher: { title: 'Profile', hint: 'Students and colleagues at your school see your name. Moderators see your name and photo.' },
    seesParent: { title: 'Parents', hint: 'A linked parent sees saved events, application statuses and deadlines. They do not see archive answers.' },
    seesPhone: { title: 'Phone', hint: 'The number is not shown to anyone.' },
    policy: { title: 'Privacy policy', hint: 'What data is stored and why' },
  },
};

export function SectionBody({ id }: { id: SettingsSection }) {
  const lang = useStore().state.language;
  const { profile, email } = useSchoolAuth();
  // Чужой раздел (учитель открыл «Семью» по старой ссылке) заменяем своим.
  const section = profile && !sectionAllowed(id, profile.role) ? 'account' : id;
  const meta = SECTION_TEXT[lang][section];
  const lead = section === 'notifications' && email ? TEXT[lang].toEmail(email) : meta.lead;
  return (
    <section key={section} className="aj-rise max-w-2xl">
      <h1 className="text-balance text-[32px] leading-tight text-ink lg:hidden">{meta.title}</h1>
      <h2 className="text-[26px] font-extrabold leading-tight text-ink max-lg:hidden">{meta.title}</h2>
      <p className="mt-1.5 break-words text-[15px] leading-snug text-ink-2">{lead}</p>
      <div className="mt-5 space-y-4">
        {section === 'account' && <AccountSection />}
        {section === 'security' && (
          <>
            <PasswordCard />
            <DevicesCard />
          </>
        )}
        {section === 'notifications' && <NotificationsSection />}
        {section === 'look' && <LookSection />}
        {section === 'family' && <FamilySection />}
        {section === 'privacy' && <PrivacySection />}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */

function Group({ title, children }: { title?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={title ? id : undefined} className="rounded-[var(--radius-card)] bg-surface px-4 py-2 sm:px-5">
      {title && (
        <h2 id={id} className="pb-1 pt-3 text-[19px] font-extrabold leading-tight text-ink">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

/** Строка «что и зачем»: просто сведения или, со ссылкой, переход целиком. */
function Row({ icon, title, tag, hint, aside, href }: { icon: IconName; title: string; tag?: ReactNode; hint?: string; aside?: ReactNode; href?: string }) {
  const inside = (
    <>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-surface-2 text-ink">
        <Icon name={icon} size={19} />
      </span>
      <span className="flex min-h-10 min-w-0 flex-1 flex-col justify-center">
        <span className="flex flex-wrap items-center gap-x-2.5 text-[15px] font-bold leading-snug text-ink">
          {title}
          {tag}
        </span>
        {hint && <span className="mt-0.5 block text-pretty break-words text-sm leading-snug text-ink-3">{hint}</span>}
      </span>
      {aside && <span className="flex h-10 shrink-0 items-center">{aside}</span>}
      {href && <Icon name="chevron-right" size={18} className="shrink-0 self-center text-ink-3" />}
    </>
  );
  const look = 'flex items-start gap-4 py-3';
  if (!href) return <div className={look}>{inside}</div>;
  return (
    <Link href={href} data-press className={`${look} -mx-2 rounded-[18px] px-2 outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand`}>
      {inside}
    </Link>
  );
}

function Instant() {
  const t = TEXT[useStore().state.language];
  return (
    <p className="flex items-center gap-2 px-1 text-sm text-ink-3">
      <Icon name="check" size={16} className="shrink-0 text-ok" />
      {t.instant}
    </p>
  );
}

/* ------------------------------------------------------------------ */

function AccountSection() {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const { profile, email, emailConfirmed } = useSchoolAuth();
  if (!profile) return null;
  return (
    <Group>
      <Row
        icon="mail"
        title={t.email}
        hint={email ?? t.noEmail}
        tag={
          email && (
            <span className={`flex items-center gap-1 text-[13px] font-semibold ${emailConfirmed ? 'text-ok' : 'text-gold-ink'}`}>
              <Icon name={emailConfirmed ? 'check' : 'clock'} size={14} strokeWidth={2.4} />
              {emailConfirmed ? t.confirmed : t.unconfirmed}
            </span>
          )
        }
      />
      <Row icon="edit" title={t.profile.title} hint={t.profile.hint} href="/profile/edit" />
      <Row
        icon="shieldCheck"
        title={t.role}
        hint={isStaff(profile.role) ? t.staff : undefined}
        aside={<span className="text-[15px] font-semibold text-ink-2">{ROLE_LABELS[profile.role]?.[lang]}</span>}
      />
    </Group>
  );
}

function PasswordCard() {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const { email, updatePassword } = useSchoolAuth();
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // Галочка на кнопке отработала, кнопка снова готова к нажатию.
  useEffect(() => {
    if (status !== 'done') return;
    const timer = setTimeout(() => setStatus('idle'), 2400);
    return () => clearTimeout(timer);
  }, [status]);

  function refuse(text: string) {
    setStatus('idle');
    setError(text);
    formRef.current?.querySelector<HTMLInputElement>('input[name="new-password"]')?.focus();
  }

  async function change() {
    setError(null);
    setStatus('loading');
    const issue = await checkNewPassword(password, lang, email ?? '');
    if (issue) return refuse(issue);
    const result = await updatePassword(password);
    if (!result.ok) {
      console.error('password update failed:', result.error);
      const reason = result.error ?? '';
      return refuse(/different from the old/i.test(reason) ? t.samePassword : /session|expired|reauth|jwt/i.test(reason) ? t.session : t.failed);
    }
    setStatus('done');
    setPassword('');
    toast(t.changed);
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void change();
      }}
      className="rounded-[var(--radius-card)] bg-surface p-4 sm:p-5"
    >
      {/* По этому полю менеджер паролей понимает, чей пароль обновить. */}
      <input type="email" name="username" autoComplete="username" value={email ?? ''} readOnly hidden />
      <PasswordField
        label={t.password.title}
        name="new-password"
        autoComplete="new-password"
        plain={false}
        rules
        value={password}
        error={error ?? undefined}
        onChange={(event) => {
          setPassword(event.target.value);
          setError(null);
        }}
      />
      <p className="mt-4 text-pretty text-sm leading-snug text-ink-3">{t.password.hint}</p>
      <Button type="submit" size="lg" loading={status === 'loading'} done={status === 'done'} className="mt-4 w-full sm:w-auto">
        {t.submit}
      </Button>
    </form>
  );
}

/** Выход на школьном компьютере или чужом телефоне, не вставая с места. */
function DevicesCard() {
  const t = TEXT[useStore().state.language].devices;
  const { signOutElsewhere } = useSchoolAuth();
  const [status, setStatus] = useState<'idle' | 'loading' | 'done'>('idle');

  useEffect(() => {
    if (status !== 'done') return;
    const timer = setTimeout(() => setStatus('idle'), 2400);
    return () => clearTimeout(timer);
  }, [status]);

  async function leave() {
    setStatus('loading');
    const { ok } = await signOutElsewhere();
    setStatus(ok ? 'done' : 'idle');
    if (ok) toast(t.done);
    else toast.error(t.failed);
  }

  return (
    <section className="rounded-[var(--radius-card)] bg-surface px-4 pb-4 pt-2 sm:px-5 sm:pb-5">
      <Row icon="monitor" title={t.title} hint={t.hint} />
      <Button variant="secondary" loading={status === 'loading'} done={status === 'done'} onClick={() => void leave()} className="mt-1 w-full sm:ml-14 sm:w-auto">
        {t.submit}
      </Button>
    </section>
  );
}

function NotificationsSection() {
  const t = TEXT[useStore().state.language];
  const { profile } = useSchoolAuth();
  const { school } = useMySchool();
  const [deadlines, setDeadlines] = useProfileSwitch('notifyLearning');
  const [digest, setDigest] = useProfileSwitch('notifyDigest');
  // Понедельничное письмо у ученика про афишу, у владельца школы про его школу.
  const weekly = profile?.role === 'student' ? t.digest : school?.role === 'owner' ? t.school : null;

  return (
    <>
      <Group>
        <SwitchRow icon="mail" label={t.deadlines.title} hint={t.deadlines.hint} checked={deadlines} onChange={setDeadlines} />
        {weekly && <SwitchRow icon="calendar" label={weekly.title} hint={weekly.hint} checked={digest} onChange={setDigest} />}
        {profile?.role === 'student' && <PushRow />}
      </Group>
      <Instant />
    </>
  );
}

function LookSection() {
  const { state, setLanguage } = useStore();
  const t = TEXT[state.language];
  const [theme, setTheme] = useThemeChoice();
  const themes: ThemeChoice[] = ['light', 'dark', 'system'];
  const languages: { value: Language; label: string; letters: string }[] = [
    { value: 'ru', label: 'Русский', letters: 'Яя' },
    { value: 'kk', label: 'Қазақша', letters: 'Әә' },
    { value: 'en', label: 'English', letters: 'Gg' },
  ];
  return (
    <>
      <div className="rounded-[var(--radius-card)] bg-surface p-4 sm:p-5">
        <Choices<ThemeChoice>
          label={t.theme}
          hint={t.themeHint}
          value={theme}
          onChange={setTheme}
          className="grid-cols-3"
          options={themes.map((value) => ({ value, label: t.themes[value], mark: <CityPreview theme={value} /> }))}
        />
      </div>
      <div className="rounded-[var(--radius-card)] bg-surface p-4 sm:p-5">
        <Choices<Language>
          label={t.language}
          value={state.language}
          onChange={setLanguage}
          className="grid-cols-3"
          options={languages.map(({ value, label, letters }) => ({
            value,
            label,
            mark: <span className="block text-[26px] font-extrabold leading-none tracking-tight">{letters}</span>,
          }))}
        />
      </div>
    </>
  );
}

/** Тема показана самим городом: днём, ночью или пополам. */
function CityPreview({ theme }: { theme: ThemeChoice }) {
  const img = 'absolute inset-0 h-full w-full object-cover';
  return (
    <span className="relative -mx-2 -mt-2 block aspect-[4/3] overflow-hidden rounded-[12px] bg-sea sm:aspect-[16/10]">
      {/* eslint-disable-next-line @next/next/no-img-element -- статичные webp, размер задаёт контейнер */}
      {theme !== 'dark' && <img src="/city/d22-day-s.webp" alt="" className={img} />}
      {theme !== 'light' && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/city/d22-night-s.webp" alt="" className={img} style={theme === 'system' ? { clipPath: 'polygon(58% 0, 100% 0, 100% 100%, 42% 100%)' } : undefined} />
      )}
    </span>
  );
}

function FamilySection() {
  const t = TEXT[useStore().state.language];
  const { profile } = useSchoolAuth();
  if (profile?.role !== 'parent') return <ParentLinkCard />;
  return (
    <Group>
      <Row icon="users" title={t.children.title} hint={t.children.hint} href="/family" />
    </Group>
  );
}

function PrivacySection() {
  const t = TEXT[useStore().state.language];
  const { profile } = useSchoolAuth();
  const [discoverable, setDiscoverable] = useProfileSwitch('discoverable');
  const [events, setEvents] = useProfileSwitch('friendsSeeEvents');
  const [friends, setFriends] = useProfileSwitch('friendsVisibleToParents');
  const student = profile?.role === 'student';
  const seen = student ? t.seesProfile : profile?.role === 'teacher' ? t.seesProfileTeacher : t.seesProfileAdult;

  return (
    <>
      {student && (
        <>
          <Group title={t.friends}>
            <SwitchRow icon="search" label={t.discoverable.title} hint={t.discoverable.hint} checked={discoverable} onChange={setDiscoverable} />
            <SwitchRow icon="calendar" label={t.myEvents.title} hint={t.myEvents.hint} checked={events} onChange={setEvents} />
            <SwitchRow icon="users" label={t.toParents.title} hint={t.toParents.hint} checked={friends} onChange={setFriends} />
          </Group>
          <Instant />
        </>
      )}
      <Group title={t.who}>
        <Row icon="eye" title={seen.title} hint={seen.hint} />
        {student && <Row icon="users" title={t.seesParent.title} hint={t.seesParent.hint} />}
        <Row icon="phone" title={t.seesPhone.title} hint={t.seesPhone.hint} />
        <Row icon="file" title={t.policy.title} hint={t.policy.hint} href="/privacy" />
      </Group>
    </>
  );
}

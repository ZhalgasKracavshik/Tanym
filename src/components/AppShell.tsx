'use client';

/**
 * Развилка между лендингом и внутренними разделами.
 *
 * У лендинга своя шапка поверх картинки города. Внутренние разделы (после
 * онбординга) живут под верхним меню SiteTopbar, на телефоне разделы внизу.
 */

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from '@/lib/navigation';
import { AuthBar } from './AuthBar';
import { SiteHeader } from './SiteHeader';
import { SkipLink } from './SkipLink';
import { SiteTopbar } from './SiteTopbar';
import { CommandPalette } from './CommandPalette';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useStore } from './StoreProvider';
import { describeRoleError, normalizeParentCode, readPendingParentCode, writePendingParentCode } from '@/lib/supabase/roleErrors';
import type { Dict } from '@/lib/i18n';
import { CityArt } from './city/CityArt';
import { Button } from './ui';
import { CodeField } from './ui/CodeField';
import { revealFirstError } from './ui/fields';
import { PageLoader } from './Loaders';
import { LEARNING_ENABLED } from '@/lib/pilot';

const TEXT: Dict<{
  title: string;
  text: string;
  label: string;
  short: string;
  submit: string;
  student: string;
  signOut: string;
  retry: string;
  /** Профиль есть, но база не ответила. */
  offTitle: string;
  offText: string;
  /** Профиль при первом входе не создался. */
  newTitle: string;
  newText: string;
}> = {
  ru: {
    title: 'Свяжите аккаунт с ребёнком',
    text: 'Ребёнок открывает «Настройки», раздел «Семья», создаёт код и отправляет его вам.',
    label: 'Код от ребёнка',
    short: 'В коде восемь знаков, например 7FAF FC61.',
    submit: 'Связать аккаунты',
    student: 'Я ученик',
    signOut: 'Выйти',
    retry: 'Попробовать снова',
    offTitle: 'Профиль не загрузился',
    offText: 'Похоже, пропала связь. Все данные на месте, проверьте интернет и попробуйте ещё раз.',
    newTitle: 'Профиль пока не создан',
    newText: 'Сервер не справился с запросом. Попробуйте ещё раз через минуту.',
  },
  kk: {
    title: 'Аккаунтты баламен байланыстырыңыз',
    text: 'Бала «Баптаулар» ішіндегі «Отбасы» бөлімін ашып, код жасайды да, сізге жібереді.',
    label: 'Баладан алған код',
    short: 'Кодта сегіз таңба болады, мысалы 7FAF FC61.',
    submit: 'Аккаунттарды байланыстыру',
    student: 'Мен оқушымын',
    signOut: 'Шығу',
    retry: 'Қайталап көру',
    offTitle: 'Профиль жүктелмеді',
    offText: 'Байланыс үзілген сияқты. Деректердің бәрі орнында, интернетті тексеріп, қайталап көріңіз.',
    newTitle: 'Профиль әлі жасалған жоқ',
    newText: 'Сервер сұрауды орындай алмады. Бір минуттан кейін қайталап көріңіз.',
  },
  en: {
    title: 'Link your account with your child',
    text: 'Your child opens Settings, section Family, creates a code and sends it to you.',
    label: 'Code from your child',
    short: 'The code has eight characters, for example 7FAF FC61.',
    submit: 'Link accounts',
    student: 'I am a student',
    signOut: 'Log out',
    retry: 'Try again',
    offTitle: 'Your profile did not load',
    offText: 'The connection seems to be lost. Your data is safe, check your internet and try again.',
    newTitle: 'Your profile is not ready yet',
    newText: 'The server could not finish the request. Try again in a minute.',
  },
};

/**
 * Экраны без навигации приложения вообще.
 *
 * Экраны входа: боковое меню предлагает уйти в разделы, которые всё равно
 * потребуют аккаунта, а шапка лендинга уводит обратно на продажу продукта —
 * и то и другое мешает единственному действию на экране.
 *
 * B2B-лендинг для центров (/for-centers, на пилоте выключен): та же
 * логика, и вдобавок у них уже есть собственная мини-шапка внутри
 * PartnerPage, так что шапка продукта здесь была бы третьей подряд.
 */
/*
  Страницы без оболочки приложения.

  Сравнение точным совпадением пути не годилось: /register/center —
  отдельный маршрут, и на нём разворачивалось всё меню приложения, включая
  «Кабинет» и «Админ». Организация, пришедшая зарегистрироваться, видела
  чужую навигацию вокруг формы. Поэтому проверка по префиксу: у /register
  есть вложенные страницы, и у любой из них оболочки быть не должно.
*/
const SHELLESS_ROUTES = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  // Второй фактор админа — экран входа, а не страница приложения.
  '/mfa',
  '/for-centers',
];

/** О данных читают до регистрации и посреди неё: ни мастер, ни создание профиля эту страницу не заслоняют. */
const PRIVACY = '/privacy';

/**
 * Регистрация считается незавершённой, пока у ученика нет класса обучения
 * и предметов.
 *
 * Это не произвольная планка: ровно на этих двух полях useEffectiveProfile
 * возвращает null, и кабинет, план и диагностика показывают «Профиль ещё
 * не создан». Код класса и цель в этот список не входят — их в мастере
 * разрешено отложить.
 *
 * Учителю и администратору эти поля не нужны вовсе: у них другие разделы.
 */
function needsOnboarding(profile: { role: string; grade: number | null; subject_ids: string[] | null } | null) {
  if (!profile) return false;

  /*
    Учителю нужен свой минимум — предметы, которые он ведёт. Без них панель
    класса открывается на первом предмете из общего списка, а не на его
    собственном. Класс обучения и цель у него не спрашиваются вовсе.
  */
  if (profile.role === 'teacher') return LEARNING_ENABLED && !profile.subject_ids?.length;

  if (profile.role !== 'student') return false;
  // Пилот: учебный модуль выключен, предметы не спрашиваются — хватит класса.
  if (!LEARNING_ENABLED) return profile.grade == null;
  return profile.grade == null || !profile.subject_ids?.length;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { loading, isSignedIn, profile, profileFailed } = useSchoolAuth();
  const { hydrated } = useStore();
  const isLanding = pathname === '/';

  /*
    Вошёл (например, через Google), но роль ещё не выбрана.
    Боковое меню в этот момент показывает десяток разделов, которые всё
    равно упрутся в ту же самую форму выбора роли — сбивает с единственного
    действия, которое нужно сделать прямо сейчас.
  */
  const pendingRoleChoice = !loading && isSignedIn && !profile && !profileFailed;
  const isShellless = SHELLESS_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
  const onboardingPending = needsOnboarding(profile);

  /*
    Незавершённую регистрацию доводим до конца, а не пускаем гулять по
    разделам: половина из них всё равно упрётся в «Профиль ещё не создан».
    Редирект в эффекте, а не в теле — во время рендера роутер трогать нельзя.
  */
  useEffect(() => {
    if (loading || !hydrated) return;
    // Экраны без оболочки (сброс пароля, второй фактор) и страницу о данных не
    // перехватываем: иначе ссылка из письма для сброса пароля сразу
    // уводила в онбординг, и пароль так и не менялся.
    if (isShellless || pathname === PRIVACY) return;
    if (onboardingPending && pathname !== '/onboarding') {
      // Приглашение друга или школы открывают и до мастера: после него
      // возвращаем туда же, а не на первую страницу.
      const from = pathname === '/' || pathname === '/dashboard' ? '' : pathname + window.location.search + window.location.hash;
      router.replace(from ? `/onboarding?next=${encodeURIComponent(from)}` : '/onboarding');
    }
  }, [loading, hydrated, isShellless, onboardingPending, pathname, router]);

  if (isShellless) return <main className="flex-1">{children}</main>;

  /*
    Гость видит шапку лендинга с кнопками «Войти» и «Создать аккаунт», на
    какой бы открытой странице он ни был: афиша, приглашение в школу,
    согласие родителя. Меню приложения ведёт в разделы, закрытые входом.
  */
  const guest = !loading && !isSignedIn;

  if (isLanding || guest) {
    return (
      <>
        <SkipLink />
        <SiteHeader />
        <CommandPalette />
        <main id="main" className="flex-1 outline-none">{children}</main>
      </>
    );
  }

  /*
    Экран загрузки на всю страницу вместо скелетонов по кускам.

    Данные приезжают из двух мест и не одновременно: профиль приходит с
    сервера вместе с разметкой, а прогресс лежит в localStorage и читается
    уже в браузере, после первого кадра. Из-за этого страница успевала
    показать цифры по умолчанию и через мгновение переписать их на
    настоящие — то самое мигание характеристик при жёсткой перезагрузке.
    Пока не готово и то и другое, показываем один спокойный индикатор.

    Лендинг и экраны входа сюда не попадают (обработаны выше): им ждать
    нечего, а маркетинговую страницу задерживать индикатором вредно.
  */
  if (!hydrated || loading) {
    return (
      <main className="flex flex-1 items-center justify-center px-6 py-24">
        <PageLoader />
      </main>
    );
  }

  /*
    Роль ещё не выбрана: без бокового меню, а вместо того, что просила
    показать конкретная страница, — форма выбора роли.

    Раньше здесь рендерились просто children — предполагалось, что нужную
    форму покажет сама страница через SchoolAuthGate. На деле так устроены
    только несколько разделов (учителю, админка, публикация объявления);
    остальные страницы понятия не имеют о выборе роли и рендерили что-то
    своё — человек утыкался в пустой экран без бокового меню и без единого
    действия, которое можно было бы сделать. LandingAuthBanner — тот же
    компонент, что решает эту задачу на лендинге, и он написан так, чтобы
    работать сам по себе, без обвязки конкретной страницы.
  */
  if (pathname === PRIVACY && (pendingRoleChoice || profileFailed || onboardingPending)) {
    return (
      <>
        <AuthBar />
        <main className="flex-1">{children}</main>
      </>
    );
  }

  if (profileFailed) {
    return (
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <ProfileUnavailable />
      </main>
    );
  }

  if (pendingRoleChoice) {
    return (
      <main className="flex flex-1 items-center justify-center px-6 py-24">
        <AutoStudentProfile />
      </main>
    );
  }

  /*
    Регистрация не доведена до конца — навигации нет вообще.

    Раньше меню в этот момент показывали, и человек уходил из мастера в
    разделы, которые без класса и предметов всё равно встречают его
    заглушкой «Профиль ещё не создан». Пока анкета не заполнена, на экране
    должен быть только мастер; редирект на него стоит выше.
  */
  // Мастер без меню и после сохранения: иначе с появлением меню страница
  // собиралась заново, и вместо «Готово» ученик снова видел первый вопрос.
  if (onboardingPending || pathname === '/onboarding') {
    return <main className="flex-1">{children}</main>;
  }

  return (
    <>
      <SkipLink />
      <SiteTopbar />
      <CommandPalette />
      {/*
        pb-28 на телефоне: нижняя панель плавает поверх страницы, и без запаса
        последняя строка уезжает под неё. От md панели нет.
      */}
      <div className="mx-auto flex w-full min-w-0 max-w-[1360px] flex-1 flex-col pb-28 md:pb-10">
        {/* t-page: новая страница проявляется, а не возникает рывком (globals.css). */}
        <main id="main" className="t-page flex-1 outline-none">{children}</main>
      </div>
    </>
  );
}

/** Вошли, а показать нечего: что случилось, «ещё раз» и выход. */
function ShellProblem({ title, text, busy, onRetry }: { title: string; text: string; busy?: boolean; onRetry: () => void }) {
  const { signOut } = useSchoolAuth();
  const { state } = useStore();
  const t = TEXT[state.language];
  return (
    <section role="alert" className="aj-rise w-full max-w-[440px] overflow-hidden rounded-[28px] bg-surface text-center">
      <CityArt shot="side" className="aspect-[2/1]" />
      <div className="px-5 pb-4 pt-6 sm:px-8 sm:pb-5">
        <h1 className="text-balance text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[26px]">{title}</h1>
        <p className="mx-auto mt-2 max-w-[40ch] text-pretty text-[15px] leading-snug text-ink-2">{text}</p>
        <Button size="lg" className="mt-6 w-full" loading={busy} onClick={onRetry}>
          {t.retry}
        </Button>
        <Button variant="ghost" className="mt-1.5 w-full" onClick={() => void signOut()}>
          {t.signOut}
        </Button>
      </div>
    </section>
  );
}

/** Профиль есть, но база не ответила. Связь вернётся, и страница откроется сама. */
function ProfileUnavailable() {
  const { refresh } = useSchoolAuth();
  const { state } = useStore();
  const t = TEXT[state.language];
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const again = () => void refresh(true);
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [refresh]);

  return (
    <ShellProblem
      title={t.offTitle}
      text={t.offText}
      busy={busy}
      onRetry={() => {
        setBusy(true);
        void refresh(true).finally(() => setBusy(false));
      }}
    />
  );
}

/**
 * Вошёл, а профиля ещё нет (первый вход через Google или по ссылке из письма).
 *
 * Профиль создаётся сам: ученик — сразу, родитель — по коду ребёнка,
 * который ждёт в метаданных (регистрация по почте) или в localStorage
 * (перед входом через Google). Если код уже не подходит, спрашиваем новый,
 * а не молча записываем родителя учеником.
 */
function AutoStudentProfile() {
  const { chooseRole, signOut } = useSchoolAuth();
  const { state } = useStore();
  const t = TEXT[state.language];
  const [error, setError] = useState<string | null>(null);
  const [parentRetry, setParentRetry] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  async function create(role: 'auto' | 'student' | 'parent', inviteCode?: string) {
    setError(null);
    setBusy(true);
    const result = await chooseRole(role, inviteCode || undefined);
    setBusy(false);
    if (result.ok) {
      writePendingParentCode(null);
      return;
    }
    if (result.error === 'invite_invalid' || result.error === 'invite_own') setParentRetry(true);
    // Заголовок уже говорит, что профиля нет: под ним нужна причина, а не повтор.
    setError(result.error === 'profile_create_failed' ? t.newText : describeRoleError(result.error, state.language));
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void create('auto', readPendingParentCode());
    // create стабилен по смыслу: вызывается ровно один раз при монтировании.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (parentRetry) {
    const link = (value: string) => {
      if (value.length === 8) void create('parent', value);
      else {
        setError(t.short);
        revealFirstError();
      }
    };
    return (
      <form
        noValidate
        className="aj-rise w-full max-w-[480px] rounded-[28px] bg-surface p-5 sm:p-8"
        onSubmit={(event) => {
          event.preventDefault();
          link(code);
        }}
      >
        <h1 className="text-balance text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]">{t.title}</h1>
        <p className="mb-6 mt-2 text-pretty text-[15px] leading-snug text-ink-2">{t.text}</p>
        <CodeField
          label={t.label}
          value={code}
          clean={normalizeParentCode}
          onChange={(next) => {
            setCode(next);
            setError(null);
          }}
          onComplete={link}
          readOnly={busy}
          error={error}
        />
        <Button type="submit" size="lg" className="mt-5 w-full" loading={busy}>
          {t.submit}
        </Button>
        <div className="mt-2 flex items-center justify-between">
          <Button variant="ghost" onClick={() => void create('student')}>
            {t.student}
          </Button>
          <Button variant="ghost" onClick={() => void signOut()}>
            {t.signOut}
          </Button>
        </div>
      </form>
    );
  }

  if (error) {
    return <ShellProblem title={t.newTitle} text={error} onRetry={() => void create('auto', readPendingParentCode())} />;
  }

  return <PageLoader />;
}

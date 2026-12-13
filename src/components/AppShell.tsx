'use client';

/**
 * Развилка между лендингом и внутренними разделами.
 *
 * Лендинг — маркетинговая страница, ей нужна горизонтальная шапка. Внутренние
 * разделы (после онбординга) используют боковую навигацию, потому что пунктов
 * десять и вертикальный список читается без прокрутки.
 */

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from '@/lib/navigation';
import { SiteHeader } from './SiteHeader';
import { SiteSidebar } from './SiteSidebar';
import { FloatingThemeToggle } from './ThemeToggle';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useStore } from './StoreProvider';
import { describeRoleError, normalizeParentCode, readPendingParentCode, writePendingParentCode } from '@/lib/supabase/roleErrors';
import { Button } from './ui';
import { PageLoader } from './Loaders';
import { LEARNING_ENABLED } from '@/lib/pilot';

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
  '/privacy',
];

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
  const { loading, isSignedIn, profile } = useSchoolAuth();
  const { hydrated } = useStore();
  const isLanding = pathname === '/';

  /*
    Вошёл (например, через Google), но роль ещё не выбрана.
    Боковое меню в этот момент показывает десяток разделов, которые всё
    равно упрутся в ту же самую форму выбора роли — сбивает с единственного
    действия, которое нужно сделать прямо сейчас.
  */
  const pendingRoleChoice = !loading && isSignedIn && !profile;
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
    // Экраны без оболочки (сброс пароля, второй фактор, политика) не
    // перехватываем: иначе ссылка из письма для сброса пароля сразу
    // уводила в онбординг, и пароль так и не менялся.
    if (isShellless) return;
    if (onboardingPending && pathname !== '/onboarding') {
      router.replace('/onboarding');
    }
  }, [loading, hydrated, isShellless, onboardingPending, pathname, router]);

  if (isShellless) {
    return (
      <>
        <FloatingThemeToggle />
        <main className="flex-1">{children}</main>
      </>
    );
  }

  /*
    Гость на открытой афише — без бокового меню приложения: в нём одни
    разделы, закрытые для него входом. Вместо меню — шапка лендинга с
    кнопками «Войти» и «Регистрация».
  */
  const guestOnPublicPage = !loading && !isSignedIn && pathname.startsWith('/events');

  if (isLanding || guestOnPublicPage) {
    return (
      <>
        <SiteHeader />
        <main className="flex-1">{children}</main>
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
  if (onboardingPending) {
    return (
      <>
        <FloatingThemeToggle />
        <main className="flex-1">{children}</main>
      </>
    );
  }

  return (
    /*
      На мобильном это вертикальный стек, и только с md — строка.

      Верхняя мобильная панель из SiteSidebar приходит соседом бокового меню
      и позиционирована sticky, то есть остаётся в потоке. В горизонтальной
      строке она забирала себе колонку: на экране 375px под контент
      оставалось 216px, из-за чего карточки сжимались, а сетки с фиксированной
      шириной ячеек наезжали друг на друга. Боковое меню на мобильном всё
      равно display:none, поэтому колонка ничего не ломает.
    */
    <div className="flex min-h-full flex-1 flex-col md:flex-row">
      <SiteSidebar />
      {/*
        pb-20 на мобильном: нижняя панель навигации зафиксирована поверх
        страницы, и без запаса последняя строка контента уезжает под неё.
        От md панели нет, поэтому и отступ снимается.
      */}
      <div className="flex min-w-0 flex-1 flex-col pb-24 md:pb-0">
        {/* t-page: новая страница проявляется, а не возникает рывком (globals.css). */}
        <main className="t-page flex-1">{children}</main>
      </div>
    </div>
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
    setError(describeRoleError(result.error));
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void create('auto', readPendingParentCode());
    // create стабилен по смыслу: вызывается ровно один раз при монтировании.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (parentRetry) {
    return (
      <form
        className="w-full max-w-sm space-y-4 rounded-[var(--radius-card)] bg-surface p-6 shadow-[var(--shadow-rest)]"
        onSubmit={(event) => {
          event.preventDefault();
          void create('parent', normalizeParentCode(code));
        }}
      >
        <div>
          <h1 className="text-lg font-bold text-ink-900">Код от ребёнка</h1>
          <p className="mt-1 text-sm text-ink-500">Ребёнок создаёт его в своём профиле: «Профиль → Родителям».</p>
        </div>
        <input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Например, 7FAF FC61"
          autoComplete="off"
          aria-label="Код от ребёнка"
          className="w-full rounded-xl border border-ink-200 px-3 py-3 font-mono text-base uppercase tracking-widest text-ink-900 outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        />
        {error && <p className="text-sm text-danger-600">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy || normalizeParentCode(code).length !== 8}>
          {busy ? 'Проверяем…' : 'Связать аккаунты'}
        </Button>
        <div className="flex items-center justify-between text-sm">
          <button type="button" onClick={() => void create('student')} className="font-semibold text-brand-600 hover:underline">
            Я ученик
          </button>
          <button type="button" onClick={() => void signOut()} className="text-ink-500 hover:text-ink-800">
            Выйти
          </button>
        </div>
      </form>
    );
  }

  if (error) {
    return (
      <div className="max-w-sm text-center">
        <p className="text-sm text-danger-600">{error}</p>
        <Button className="mt-4" onClick={() => void create('auto', readPendingParentCode())}>
          Попробовать ещё раз
        </Button>
      </div>
    );
  }

  return <PageLoader />;
}

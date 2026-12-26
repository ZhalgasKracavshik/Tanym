'use client';

/**
 * Состояние входа через школьный аккаунт.
 *
 * Три состояния, а не два: гость (можно всё смотреть), вошёл без профиля
 * (сессия есть, роль ещё не выбрана — окно между входом и ответом на
 * «ты ученик или учитель»), вошёл с профилем (можно публиковать).
 *
 * Почему провайдер, а не просто хук. Раньше каждый вызывающий компонент
 * (сайдбар, ворота публикации, синхронизация прогресса, рейтинг) делал
 * собственный запрос к /api/profile — на одной странице их набегало шесть
 * штук подряд, и панель администратора из-за этого заметно тормозила.
 * Теперь запрос ровно один на всё приложение, остальные читают контекст.
 *
 * Откуда берётся роль в первом кадре. Раньше здесь был кэш в localStorage,
 * и он не решал задачу: во время серверного рендера localStorage не
 * существует, поэтому сервер ВСЕГДА отдавал разметку с ролью null (то есть
 * с полным меню), браузер её рисовал, и через секунду гидратация подменяла
 * меню — то самое мигание. Теперь профиль приходит пропсами из layout,
 * который читает его на сервере из куки сессии: серверный и первый
 * клиентский рендер видят одно и то же значение, подменять нечего.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from '@/lib/navigation';
import { disablePush } from '@/lib/push';
import { createClient } from './client';
import type { SchoolRole } from '@/lib/roles';

export interface SchoolProfile {
  id: string;
  /**
   * 'admin' никогда не выбирается на форме входа — только вручную через SQL
   * (см. profiles в Supabase). chooseRole ниже принимает только student/teacher.
   *
   * 'center' — внешний учебный центр. Он не участник школы: прогресс
   * учеников, рейтинг и материалы учителей закрыты для него на уровне
   * базы (is_school_member). Роль назначается своей формой регистрации,
   * а не выбором на общем экране.
   */
  role: SchoolRole;
  name: string;
  grade: number | null;
  class_id: string | null;
  avatar_color: string | null;
  avatar_photo_path: string | null;
  phone: string | null;
  knowledge_level: string | null;
  interests: string[];
  bio: string | null;
  availability: string | null;
  leaderboard_anonymous: boolean;
  profile_visible: boolean;
  progress_visible: boolean;
  notify_learning: boolean;
  notify_org: boolean;
  notify_marketing: boolean;
  notify_digest?: boolean;
  cover_style?: string | null;
  discoverable?: boolean;
  friends_see_events?: boolean;
  friends_visible_to_parents?: boolean;
  friend_code?: string | null;
  study_days: number[];
  study_time: string | null;
  reminder_lead_minutes: number | null;
  /** Ученик попросил роль учителя; снимается, когда админ назначит роль. */
  teacher_requested_at?: string | null;

  social_links: unknown;
  subject_ids: string[] | null;
  goal: string | null;
  goal_custom: string | null;
  /** Данные организации. У ученика и учителя пустые. */
  org_name: string | null;
  org_site: string | null;
  org_contact: string | null;
  target_date: string | null;
  target_label: string | null;
}

export interface SchoolClass {
  name: string;
  code: string;
}

export type OAuthProvider = 'google' | 'apple';

interface SchoolAuthValue {
  loading: boolean;
  email: string | null;
  emailConfirmed: boolean;
  profile: SchoolProfile | null;
  /** Человек вошёл, но база не ответила: профиля нет на экране, а не вообще. */
  profileFailed: boolean;
  schoolClass: SchoolClass | null;
  isSignedIn: boolean;
  /**
   * silent=true — не трогать loading.
   *
   * Флаг был в реализации с самого начала, но отсутствовал в типе, поэтому
   * снаружи его никто передать не мог: любое сохранение профиля поднимало
   * loading, а страница профиля на нём показывает скелетоны — и каждое
   * нажатие кнопки выглядело как полная перезагрузка страницы.
   */
  refresh: (silent?: boolean) => Promise<void>;
  /**
   * Подставить поля в уже загруженный профиль без запроса к серверу.
   * Нужен после успешного сохранения: экран сразу показывает новые данные,
   * а тихий refresh(true) в фоне сверяет их с тем, что записала база.
   */
  patchProfile: (partial: Partial<SchoolProfile>) => void;
  /** ok: false — страница Google не открылась, человек остаётся на форме. */
  signInWithProvider: (provider: OAuthProvider, nextPath: string) => Promise<{ ok: boolean }>;
  /** Оставлено ради существующих вызовов; внутри — signInWithProvider('google'). */
  signInWithGoogle: (nextPath: string) => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUpWithPassword: (
    email: string,
    password: string,
    name: string,
    /** Куда вернуть после онбординга (например, к событию, которое хотели сохранить). */
    nextPath?: string,
    /** Родитель регистрируется с кодом ребёнка: код ждёт в метаданных до первого входа. */
    parentCode?: string,
  ) => Promise<{ ok: boolean; error?: string; needsConfirmation?: boolean }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  /** Письмо с подтверждением почты ещё раз. */
  resendConfirmation: (email: string, nextPath?: string) => Promise<{ ok: boolean; error?: string }>;
  updatePassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
  /** Выйти на этом устройстве. stay: остаться на странице, а не уходить на лендинг. */
  signOut: (options?: { stay?: boolean }) => Promise<void>;
  /** Завершить входы на всех остальных устройствах. */
  signOutElsewhere: () => Promise<{ ok: boolean }>;
  /**
   * Создать профиль после первого входа.
   * - 'student' — сразу;
   * - 'parent' — с одноразовым кодом от ребёнка;
   * - 'auto' — по тому, что человек выбрал при регистрации (метаданные
   *   пользователя или код, отложенный перед входом через Google).
   */
  chooseRole: (
    role: 'student' | 'parent' | 'auto',
    inviteCode?: string,
  ) => Promise<{ ok: boolean; error?: string; childName?: string | null }>;
}

/** Куда ведёт ссылка из письма: обмен кода, мастер, а после него страница, с которой человек пришёл. */
function confirmUrl(nextPath?: string) {
  const onboarding = nextPath ? `/onboarding?next=${encodeURIComponent(nextPath)}` : '/onboarding';
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(onboarding)}`;
}

const SchoolAuthContext = createContext<SchoolAuthValue | null>(null);

export function SchoolAuthProvider({
  children,
  initialUserId = null,
  initialProfile = null,
  initialEmail = null,
  initialEmailConfirmed = false,
  initialSchoolClass = null,
  initialFailed = false,
}: {
  children: ReactNode;
  initialUserId?: string | null;
  initialProfile?: SchoolProfile | null;
  initialEmail?: string | null;
  initialEmailConfirmed?: boolean;
  initialSchoolClass?: SchoolClass | null;
  initialFailed?: boolean;
}) {
  /*
    loading стартует с false: профиль уже пришёл с сервера, ждать нечего.
    Если оставить true, каждый SchoolAuthGate вернул бы null на первом кадре
    и вместо мигающего меню получилось бы мигающее пустое место.
  */
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState<string | null>(initialEmail);
  const [emailConfirmed, setEmailConfirmed] = useState(initialEmailConfirmed ?? false);
  const [profile, setProfile] = useState<SchoolProfile | null>(initialProfile);
  const [schoolClass, setSchoolClass] = useState<SchoolClass | null>(initialSchoolClass);
  const [failed, setFailed] = useState(initialFailed);
  const router = useRouter();

  /*
    id пользователя, под которым собран текущий профиль. Известен и тогда,
    когда профиля ещё нет: первый вход иначе принимался за смену человека,
    страница перечитывала профиль и просила создать его второй раз.

    Хранится в ref, а не в состоянии: он нужен только для сравнения внутри
    обработчика событий, и попадание его в зависимости эффекта заново
    подписывало бы обработчик при каждом входе.
  */
  const knownUserId = useRef<string | null>(initialUserId);
  /** Номер последнего запроса профиля и число громких, которые ещё в пути. */
  const lastRefresh = useRef(0);
  const loudRefreshes = useRef(0);
  /** Профиль создаётся один раз, даже если экран создания открылся дважды. */
  const creating = useRef<ReturnType<SchoolAuthValue['chooseRole']> | null>(null);

  const refresh = useCallback(async (silent = false) => {
    /*
      Тихое обновление не трогает loading.

      На loading завязаны ворота публикации и меню: подняв его, мы на время
      запроса гасим половину интерфейса. Для настоящего входа это уместно —
      там всё равно меняется всё, — а для фоновой перепроверки нет: человек
      видит, как страница на мгновение пустеет без всякой причины.
    */
    const run = (lastRefresh.current += 1);
    if (!silent) {
      loudRefreshes.current += 1;
      setLoading(true);
    }
    try {
      const res = await fetch('/api/profile');
      const data = await res.json();
      // Пока ответ ехал, профиль запросили ещё раз: верим только последнему.
      if (run !== lastRefresh.current) return;
      setEmail(data.email ?? null);
      setEmailConfirmed(Boolean(data.emailConfirmed));
      setFailed(Boolean(data.failed));
      // База не ответила: свой уже показанный профиль оставляем, чужой не показываем.
      if (data.failed) {
        setProfile((current) => (current?.id === knownUserId.current ? current : null));
        return;
      }
      /*
        Та же защита, что и на сервере: профиль без идентификатора — это
        отсутствие профиля. Иначе объект из одних null проходит проверку
        «профиль есть», и дальше по коду роль оказывается пустой.
      */
      setProfile(data.profile?.id ? data.profile : null);
      setSchoolClass(data.class ?? null);
      knownUserId.current = data.userId ?? null;
    } catch {
      // Сеть отвалилась — оставляем то, что уже показано, и не мигаем.
    } finally {
      if (!silent) {
        loudRefreshes.current -= 1;
        if (loudRefreshes.current === 0) setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    /*
      refresh() при монтировании больше не вызывается: профиль уже пришёл
      с сервера тем же запросом, что и HTML. Лишний вызов не только тратил
      бы запрос, но и дёргал loading в true и обратно — а на это состояние
      завязаны ворота публикации, и они успевали моргнуть пустотой.

      Перезапрос остаётся на реальные события: вход, выход, смена
      пользователя. INITIAL_SESSION и TOKEN_REFRESHED к ним не относятся —
      первое дублирует то, что уже есть, второе меняет только срок токена.
    */
    const supabase = createClient();
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;

      /*
        Решение принимается по пользователю, а не по названию события.

        Supabase присылает SIGNED_IN не только при настоящем входе: он
        приходит и просто на возвращение к вкладке, когда клиент заново
        сверяет сессию. Реагировать на само событие означало перезапрашивать
        профиль каждый раз, когда человек свернул окно и вернулся, — ровно
        то, из-за чего страница «перезагружалась» сама по себе.

        Если пользователь тот же самый, менять нечего и трогать состояние
        не нужно вовсе.
      */
      const nextUserId = session?.user?.id ?? null;
      if (nextUserId === knownUserId.current) return;

      knownUserId.current = nextUserId;
      if (nextUserId === null) {
        // Выход: профиль убираем сразу, не дожидаясь ответа сервера.
        setProfile(null);
        setEmail(null);
        setSchoolClass(null);
        return;
      }
      refresh();
    });

    return () => sub.subscription.unsubscribe();
  }, [refresh]);

  const patchProfile = useCallback((partial: Partial<SchoolProfile>) => {
    setProfile((current) => (current ? { ...current, ...partial } : current));
  }, []);

  const value = useMemo<SchoolAuthValue>(() => {
    async function signInWithProvider(provider: OAuthProvider, nextPath: string) {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          /*
            Всегда показывать выбор аккаунта Google.

            Без этого Google молча входит под тем аккаунтом, который сейчас
            активен в браузере. Если в браузере открыт чужой или второй
            Google-аккаунт, человек нажимает «Войти через Google» и
            оказывается не в своём профиле, хотя сайт тут ни при чём.
          */
          queryParams: provider === 'google' ? { prompt: 'select_account' } : undefined,
        },
      });
      if (error) console.error('oauth start failed:', error.message);
      return { ok: !error };
    }

    async function signInWithGoogle(nextPath: string) {
      await signInWithProvider('google', nextPath);
    }

    async function signInWithPassword(emailValue: string, password: string) {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email: emailValue, password });
      if (error) return { ok: false, error: error.message };
      await refresh();
      return { ok: true };
    }

    async function signUpWithPassword(
      emailValue: string,
      password: string,
      name: string,
      nextPath?: string,
      parentCode?: string,
    ) {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email: emailValue,
        password,
        // Имя кладём в метаданные пользователя: /api/profile берёт его оттуда
        // при создании профиля, ровно как для входа через Google.
        // Ссылка из письма подтверждения ведёт через /auth/callback сразу в
        // онбординг. Адрес должен быть в Supabase → Auth → URL Configuration →
        // Redirect URLs, иначе Supabase подставит Site URL.
        options: {
          data: parentCode ? { full_name: name, signup_role: 'parent', parent_code: parentCode } : { full_name: name },
          emailRedirectTo: confirmUrl(nextPath),
        },
      });
      if (error) return { ok: false, error: error.message };
      /*
        Почта уже занята — Supabase в этом случае НЕ возвращает ошибку.
        Чтобы не раскрывать, какие адреса зарегистрированы, он отвечает 200
        с «пустым» пользователем без сессии и без identities и письмо не
        шлёт (в журнале Auth это user_repeated_signup). Раньше мы принимали
        это за «ждём подтверждения» и обещали письмо, которое никогда не
        придёт: так и случилось при попытке зарегистрировать родителя на
        почту, где уже был аккаунт ученика.
      */
      if (data.user && !data.session && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return { ok: false, error: 'User already registered' };
      }

      // Если подтверждение почты включено, сессии сразу не будет — и это
      // не ошибка, а другой сценарий: человеку нужно сходить в почту.
      const needsConfirmation = !data.session;
      if (!needsConfirmation) await refresh();
      return { ok: true, needsConfirmation };
    }

    async function sendPasswordReset(emailValue: string) {
      const supabase = createClient();
      /*
        Письмо ведёт на /auth/callback, а не сразу на /reset-password.

        Сессия живёт в куках, а ставит их сервер. Ссылка, ведущая прямо на
        страницу, приводила туда с кодом, который ещё никто не обменял: на
        сервере сессии нет, значит первый же кадр показывал «ссылка
        устарела», хотя ссылка была совершенно рабочей. Обмен на сервере
        убирает эту гонку целиком — на страницу человек попадает уже
        вошедшим.
      */
      const { error } = await supabase.auth.resetPasswordForEmail(emailValue, {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent('/reset-password')}`,
      });
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    }

    async function resendConfirmation(emailValue: string, nextPath?: string) {
      const { error } = await createClient().auth.resend({
        type: 'signup',
        email: emailValue,
        options: { emailRedirectTo: confirmUrl(nextPath) },
      });
      return error ? { ok: false, error: error.message } : { ok: true };
    }

    async function updatePassword(password: string) {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return { ok: false, error: error.message };
      // Тихо: пароль профиль не меняет, а громкий refresh() включал полноэкранный
      // загрузчик, размонтировал форму, и человек не видел «Готово».
      await refresh(true);
      return { ok: true };
    }

    async function signOut({ stay = false }: { stay?: boolean } = {}) {
      /*
        local: выходим только здесь. Без этого Supabase завершает входы на
        всех устройствах, а без связи не выходит вовсе и молчит об этом:
        на чужом телефоне аккаунт остался бы открытым.
      */
      // Уведомления этого человека не должны приходить тому, кто войдёт следующим.
      await disablePush();
      await createClient().auth.signOut({ scope: 'local' });
      setProfile(null);
      setEmail(null);
      setSchoolClass(null);
      if (stay) return;
      // Сразу на лендинг: иначе страница профиля остаётся открытой со всеми меню.
      router.replace('/');
      router.refresh();
    }

    async function signOutElsewhere() {
      const { error } = await createClient().auth.signOut({ scope: 'others' });
      if (error) console.error('sign out elsewhere failed:', error.message);
      return { ok: !error };
    }

    function chooseRole(role: 'student' | 'parent' | 'auto', inviteCode?: string) {
      if (role !== 'auto') return createProfile(role, inviteCode);
      creating.current ??= createProfile(role, inviteCode).finally(() => {
        creating.current = null;
      });
      return creating.current;
    }

    async function createProfile(role: 'student' | 'parent' | 'auto', inviteCode?: string) {
      // Обрыв сети — тоже ответ: без него экран создания профиля крутился бы бесконечно.
      let res: Response;
      try {
        res = await fetch('/api/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role, inviteCode }),
        });
      } catch {
        return { ok: false, error: 'network_error' };
      }
      const data = await res.json().catch(() => null);
      /*
        Профиль записан, но прочитать его не удалось. Без этой проверки
        экран создания получал бы «готово», не находил профиль и создавал
        его снова и снова, пока не упрётся в ограничитель запросов.
      */
      const ok = res.ok && Boolean(data?.profile?.id);
      if (ok) await refresh();
      return {
        ok,
        error: (data?.error as string | undefined) ?? (ok ? undefined : 'profile_create_failed'),
        childName: (data?.childName as string | null | undefined) ?? null,
      };
    }

    return {
      loading,
      email,
      emailConfirmed,
      profile,
      profileFailed: failed && !profile,
      schoolClass,
      isSignedIn: email !== null,
      refresh,
      patchProfile,
      signInWithProvider,
      signInWithGoogle,
      signInWithPassword,
      signUpWithPassword,
      sendPasswordReset,
      resendConfirmation,
      updatePassword,
      signOut,
      signOutElsewhere,
      chooseRole,
    };
  }, [loading, email, emailConfirmed, profile, failed, schoolClass, refresh, patchProfile, router]);

  return <SchoolAuthContext.Provider value={value}>{children}</SchoolAuthContext.Provider>;
}

export function useSchoolAuth(): SchoolAuthValue {
  const context = useContext(SchoolAuthContext);
  if (!context) {
    throw new Error('useSchoolAuth вызван вне SchoolAuthProvider — провайдер стоит в app/layout.tsx');
  }
  return context;
}

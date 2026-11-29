'use client';

/**
 * Профиль пользователя.
 *
 * Вкладки:
 * 1. Профиль — класс (по нему фильтруется афиша), «О себе», телефон, соцсети, интересы.
 * 2. Родителям (только ученик) — одноразовый код для родителя и связанные аккаунты.
 * 3. Настройки — пароль, язык, письма о дедлайнах, выход.
 */

import { ROLE_LABELS } from '@/lib/roles';
import { Suspense, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CenterProfile } from '@/components/CenterProfile';
import { useStore } from '@/components/StoreProvider';
import { checkNewPassword, MIN_PASSWORD_LENGTH } from '@/lib/security/password';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useOwnStreakPoints, useSchoolLeaderboard } from '@/lib/supabase/leaderboard';
import { rankEntries } from '@/lib/leaderboard';
import { summarize } from '@/lib/personalization';
import { portfolioPoints, usePortfolio } from '@/components/Portfolio';
import { Avatar } from '@/components/Avatar';
import { SocialLinks } from '@/components/SocialLinks';
import { parseSocialLinks } from '@/lib/social';
import { checkPersonName } from '@/lib/personName';
import type { SocialLink } from '@/lib/social';
import { Icon, type IconName } from '@/components/Icon';
import { Reveal } from '@/components/motion';
import { SuccessCheckMark } from '@/components/SuccessCheckMark';
import { TIER_LABEL, levelFromPoints, pointsWord } from '@/lib/level';
import { Button, Card, Skeleton } from '@/components/ui';
import { ParentLinkCard } from '@/components/ParentLinkCard';
import { PasswordField, SubmitButton } from '@/components/auth-ui';
import { COVER_TYPES, coverError } from '@/components/ImageField';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { createClient } from '@/lib/supabase/client';
import { GRADES } from '@/lib/types';
import type { Grade, LearningGoal } from '@/lib/types';
import { LEARNING_ENABLED } from '@/lib/pilot';
import {
  INTERESTS,
  KNOWLEDGE_LEVELS,
  STUDY_TIMES,
  WEEKDAYS,
  normalizePhone,
} from '@/lib/profileFields';

/** Языки интерфейса */
const LANGUAGE_OPTIONS: { id: 'ru' | 'kk' | 'en'; title: string }[] = [
  { id: 'ru', title: 'Русский' },
  { id: 'kk', title: 'Қазақша' },
  { id: 'en', title: 'English' },
];

type ProfileTab = 'personal' | 'family' | 'settings';
const PROFILE_TABS: ProfileTab[] = ['personal', 'family', 'settings'];

/**
 * Накопленные, но ещё не отправленные учебные настройки.
 *
 * Ключи совпадают с полями PATCH /api/profile, поэтому черновик уходит на
 * сервер как есть, без перекладывания из одной формы в другую. Наличие
 * ключа означает «поле трогали»: у уровня подготовки осмысленно и
 * значение null, то есть «уровень снят».
 */
interface StudyDraft {
  grade?: Grade;
  goal?: LearningGoal;
  goalCustom?: string;
  knowledgeLevel?: string | null;
  interests?: string[];
  subjectIds?: string[];
}

/**
 * Вкладки профиля собираются под роль, а не показываются всем подряд.
 *
 * Администратору здесь предлагали выбрать «класс обучения» и предметы, по
 * которым ему построят персональный план, а на вкладке активности
 * показывали три нуля: освоено тем — 0, решено заданий — 0, серия — 0.
 * Это не украшение и не мелочь: экран сообщал человеку неправду о том,
 * кто он в продукте, и предлагал настройки, которые ни на что не влияют.
 *
 * Учителю класс нужен, но не свой учебный, а тот, код которого он
 * раздаёт ученикам — поэтому вкладка у него остаётся, а содержимое
 * другое.
 */
function tabsForRole(role: string): { id: ProfileTab; label: string; icon: IconName }[] {
  // Короткие подписи: три вкладки должны помещаться на экране 360px целиком.
  const personal = { id: 'personal' as const, label: 'Профиль', icon: 'user' as IconName };
  const settings = { id: 'settings' as const, label: 'Настройки', icon: 'settings' as IconName };
  if (role === 'student') return [personal, { id: 'family', label: 'Родителям', icon: 'users' }, settings];
  return [personal, settings];
}

const ROLE_TITLE: Record<string, string> = Object.fromEntries(
  Object.entries(ROLE_LABELS).map(([id, label]) => [id, label.ru]),
);

function StatCard({ icon, value, label }: { icon: IconName; value: number | string; label: string }) {
  return (
    <div className="rounded-[var(--radius-control)] border border-white/15 bg-white/10 px-4 py-3.5 backdrop-blur transition-all hover:bg-white/15">
      <p className="flex items-center gap-2 text-xl font-medium tabular-nums text-white">
        <Icon name={icon} size={18} className="text-white/70" />
        {value}
      </p>
      <p className="mt-0.5 text-xs text-white/60">{label}</p>
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  title,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  title: string;
  hint: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink-100 p-3.5 transition-colors hover:bg-ink-50/50">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--color-brand-500)]"
      />
      <div>
        <span className="block text-sm font-semibold text-ink-800">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-ink-500">{hint}</span>
      </div>
    </label>
  );
}

function ProfileContent() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab') as ProfileTab | null;

  const { state, hydrated, updateProfile, setLanguage } = useStore();
  const {
    profile: schoolProfile,
    schoolClass,
    email,
    emailConfirmed,
    loading,
    signOut,
    updatePassword,
    refresh,
  } = useSchoolAuth();

  const [rawActiveTab, setActiveTab] = useState<ProfileTab>(
    tabParam && PROFILE_TABS.includes(tabParam)
      ? tabParam
      : 'personal',
  );

  /*
    Вкладка следует за адресом страницы: на «?tab=settings» ведёт
    шестерёнка в боковом меню, и переход по ней обязан открыть именно
    настройки.

    Правка во время рендера, а не в эффекте: эффект означал бы лишний
    кадр со старой вкладкой перед нужной. React такую правку
    поддерживает специально — увидев setState того же компонента во
    время рендера, он перезапускает рендер до попадания чего-либо в DOM.
  */
  const [syncedTab, setSyncedTab] = useState(tabParam);
  if (syncedTab !== tabParam) {
    setSyncedTab(tabParam);
    if (tabParam && PROFILE_TABS.includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }

  /*
    Ключ только читается: обновлять список из профиля больше нечем —
    добавление достижения переехало на свою страницу. Оставлен затем, что
    usePortfolio принимает его аргументом.
  */
  const [refreshKey] = useState(0);
  const [savedAlert, setSavedAlert] = useState(false);
  const [savedTick, setSavedTick] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);

  /*
    Отложенные правки учебных настроек.

    Раньше каждое нажатие на класс, предмет, интерес, уровень или цель
    отправляло отдельный запрос и показывало плашку «Сохранено». Выбирая
    четыре предмета, человек получал четыре запроса и четыре всплывающие
    плашки подряд — со стороны это выглядит как перезагрузка страницы на
    каждый клик, о чём и написал пользователь.

    Теперь выбор копится в одном черновике и уходит на сервер одним
    запросом по кнопке «Готово». Экран обновляется сразу: всё видимое
    берётся из черновика, а не из ответа сервера.

    Отдельные черновики со ссылками (useRef) больше не нужны: они
    существовали, чтобы два клика в одном такте не затирали друг друга, а
    обновление через функцию читает предыдущее состояние и делает это
    само по себе.
  */
  const [studyDraft, setStudyDraft] = useState<StudyDraft>({});
  const [daysDraft, setDaysDraft] = useState<number[] | null>(null);

  /*
    Тот же набор, но в ref — и это не дубль состояния, а необходимость.

    Состояние обновляется к следующему рендеру, а два клика подряд успевают
    произойти в одном такте: второй обработчик читает замыкание первого
    рендера и не видит только что сделанного выбора. Проверено вживую —
    два быстрых клика сохраняли один день вместо двух. Ref меняется
    синхронно, поэтому следующий клик в том же такте считает от него.

    Учебным настройкам такой ref больше не нужен: они копятся в
    studyDraft, а он обновляется через функцию от предыдущего значения.
  */
  const daysRef = useRef<number[] | null>(null);

  // Редактирование имени
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  // Загрузка фото
  const [photoStatus, setPhotoStatus] = useState<'idle' | 'uploading'>('idle');
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Личные данные
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [bioDraft, setBioDraft] = useState<string | null>(null);
  const [socialDraft, setSocialDraft] = useState<SocialLink[] | null>(null);

  // Смена пароля
  const [password, setPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [passwordError, setPasswordError] = useState<string | null>(null);

  /*
    Баллы, серия и рейтинг нужны только учебному модулю. На пилоте он
    выключен — и хуки получают null, чтобы не ходить в базу впустую.
  */
  const learningId = LEARNING_ENABLED ? (schoolProfile?.id ?? null) : null;
  const achievements = usePortfolio(learningId, refreshKey);
  const streakPoints = useOwnStreakPoints(learningId);
  const others = useSchoolLeaderboard(learningId);

  if (!hydrated || loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-10 sm:px-6">
        <Skeleton className="h-48 w-full rounded-[var(--radius-card)]" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-[var(--radius-card)]" />
      </div>
    );
  }

  const displayName = schoolProfile?.name ?? state.profile?.name ?? 'Ученик';
  const role = schoolProfile?.role ?? state.profile?.role ?? 'student';
  const isStudent = role === 'student';
  const tabs = tabsForRole(role);
  /*
    Активная вкладка может не существовать у этой роли: она хранится в
    состоянии и приходит из адреса (?tab=), а адрес переживает смену роли
    и просто пересылается ссылкой. Без этой подстраховки такой адрес
    показывал бы пустоту под шапкой профиля.
  */
  const activeTab = tabs.some((tab) => tab.id === rawActiveTab) ? rawActiveTab : 'personal';

  /*
    У внешнего центра свой экран, а не ветка внутри ученического.

    Прежде организации показывали «10 А», «О себе — расскажите о своих
    увлечениях» и вкладки «Учёба и класс» и «Активность и достижения».
    Половина полей была не про неё, вторая половина — про ученика,
    которым она не является.
  */
  if (role === 'center') return <CenterProfile />;

  const summary = summarize(state);
  const achievementPoints = portfolioPoints(achievements);
  const totalPoints = summary.points + achievementPoints + streakPoints;
  const level = levelFromPoints(totalPoints);

  const socialLinks = socialDraft ?? parseSocialLinks(schoolProfile?.social_links);
  /* Видимое значение — из черновика, если его трогали, иначе из профиля. */
  const currentGrade = (studyDraft.grade ?? schoolProfile?.grade ?? state.profile?.grade ?? 10) as Grade;
  const currentInterests = studyDraft.interests ?? schoolProfile?.interests ?? [];
  /*
    Уровень подготовки проверяется через «есть ли ключ», а не через ??:
    его можно снять совсем, и тогда в черновике лежит null — значение
    осмысленное, которое ?? молча заменил бы на прежнее.
  */
  const currentLevel =
    'knowledgeLevel' in studyDraft ? studyDraft.knowledgeLevel : (schoolProfile?.knowledge_level ?? null);

  const studyDirty = Object.keys(studyDraft).length > 0;

  // Текущая фотография (локальная Data URL или URL из Supabase)
  const currentPhotoUrl =
    state.profile?.avatarPhotoUrl ||
    avatarPhotoUrl(schoolProfile?.avatar_photo_path) ||
    null;

  const myRank =
    isStudent && others
      ? (rankEntries([
          ...others,
          {
            id: schoolProfile?.id ?? 'local',
            name: displayName,
            grade: currentGrade as never,
            points: totalPoints,
            topicsMastered: summary.topicsMastered,
            streak: state.streak.current,
            isCurrentUser: true,
          },
        ]).find((entry) => entry.isCurrentUser)?.rank ?? null)
      : null;

  function triggerSaveFeedback() {
    setSavedAlert(true);
    // Счётчик меняет key у галочки — иначе при втором сохранении подряд
    // она просто останется висеть, не проигравшись заново.
    setSavedTick((tick) => tick + 1);
    setTimeout(() => setSavedAlert(false), 3000);
  }

  /**
   * Сохранение поля профиля.
   *
   * Плашка «Изменения успешно сохранены» показывается ТОЛЬКО после
   * успешного ответа. Раньше она рисовалась до запроса и не зависела от
   * него вовсе: протухшая сессия давала 401, ошибка глоталась пустым
   * catch, а человек видел зелёное «сохранено» — и терял введённое,
   * ничего об этом не узнав.
   */
  async function save(
    patch: Parameters<typeof updateProfile>[0],
    remote: Record<string, unknown>,
  ): Promise<boolean> {
    // Локальную копию меняем сразу: экран не должен ждать сети.
    updateProfile(patch);
    setSaveError(null);

    // Без школьного профиля сохранять некуда — правка чисто локальная.
    if (!schoolProfile) {
      triggerSaveFeedback();
      return true;
    }

    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(remote),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setSaveError(
          data?.error === 'not_authenticated'
            ? 'Сессия истекла — войдите заново, изменения не сохранены.'
            : data?.error === 'invalid_phone'
              ? 'Проверьте номер телефона: изменения не сохранены.'
              : data?.error === 'invalid_name'
                ? (data?.message ?? 'Укажите настоящие имя и фамилию.')
                : 'Не удалось сохранить. Проверьте связь и попробуйте ещё раз.',
        );
        return false;
      }

      triggerSaveFeedback();
      /*
        Тихое обновление. refresh() без флага поднимает loading, а на нём
        завязан скелетон в начале этой же страницы: выбор класса или
        предмета гасил всю страницу и рисовал её заново — со стороны это
        выглядело как полная перезагрузка на каждое нажатие.
      */
      await refresh(true);
      return true;
    } catch {
      setSaveError('Не удалось сохранить. Проверьте связь и попробуйте ещё раз.');
      return false;
    }
  }

  /**
   * Загрузка фотографии:
   * 1. Считываем Data URL для мгновенного локального превью в любом режиме.
   * 2. Если пользователь авторизован, отправляем файл в бакет Supabase и сохраняем путь.
   */
  function handlePhotoSelect(file: File) {
    const problem = coverError(file);
    if (problem) {
      setPhotoError(problem);
      return;
    }
    setPhotoError(null);
    setPhotoStatus('uploading');

    // Локальное чтение (мгновенное отображение)
    const reader = new FileReader();
    reader.onload = async (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        updateProfile({ avatarPhotoUrl: dataUrl });
      }

      // Если есть профиль Supabase — загружаем в хранилище
      if (schoolProfile) {
        try {
          const supabase = createClient();
          const extension = file.name.split('.').pop()?.toLowerCase() ?? 'jpg';
          const path = `${schoolProfile.id}/${Date.now()}.${extension}`;

          const { error: uploadError } = await supabase.storage
            .from('avatars')
            .upload(path, file, { upsert: true });

          if (!uploadError) {
            const publicUrl = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
            save(
              { avatarPhotoPath: path, avatarPhotoUrl: publicUrl || dataUrl },
              { avatarPhotoPath: path },
            );
          } else {
            // Даже если облачное хранилище не ответило, локально фото уже сохранено
            save({ avatarPhotoUrl: dataUrl }, {});
          }
        } catch {
          save({ avatarPhotoUrl: dataUrl }, {});
        }
      } else {
        triggerSaveFeedback();
      }
      setPhotoStatus('idle');
    };

    reader.onerror = () => {
      setPhotoStatus('idle');
      setPhotoError('Не удалось прочитать файл изображения.');
    };

    reader.readAsDataURL(file);
  }

  function handleRemovePhoto() {
    updateProfile({ avatarPhotoUrl: null, avatarPhotoPath: null });
    save({ avatarPhotoUrl: null, avatarPhotoPath: null }, { avatarPhotoPath: null });
  }

  function saveName() {
    /*
      Проверка та же, что и на регистрации: имя видно одноклассникам в
      рейтинге. Сервер проверяет его повторно, здесь это нужно только
      ради быстрого ответа — и чтобы не закрывать поле с мусором внутри.
    */
    const checked = checkPersonName(nameDraft);
    if (!checked.ok) {
      setSaveError(checked.reason);
      return;
    }
    setSaveError(null);
    if (checked.value !== displayName) {
      save({ name: checked.value }, { name: checked.value });
    }
    setEditingName(false);
  }

  function saveBio() {
    const text = bioDraft ?? schoolProfile?.bio ?? '';
    save({}, { bio: text.trim() });
    setBioDraft(null);
  }

  function savePhone() {
    const raw = phoneDraft ?? '';
    if (raw.trim() !== '' && normalizePhone(raw) === null) {
      setPhoneError('Проверьте номер: нужно от 10 до 15 цифр.');
      return;
    }
    setPhoneError(null);
    save({}, { phone: raw.trim() === '' ? null : raw });
    setPhoneDraft(null);
  }

  function saveSocialLinks(next: SocialLink[]) {
    setSocialDraft(next);
    save({}, { socialLinks: next });
  }

  function toggleInterest(id: string) {
    setStudyDraft((prev) => {
      const base = prev.interests ?? schoolProfile?.interests ?? [];
      return {
        ...prev,
        interests: base.includes(id) ? base.filter((item) => item !== id) : [...base, id],
      };
    });
  }

  /**
   * Отправка накопленного одним запросом.
   *
   * Локальная копия профиля обновляется теми же полями, иначе страницы,
   * читающие её напрямую (план, кабинет), увидели бы прежние значения до
   * следующей загрузки.
   */
  async function commitStudyDraft() {
    if (!studyDirty) return;
    const local: Parameters<typeof updateProfile>[0] = {};
    if (studyDraft.grade !== undefined) local.grade = studyDraft.grade;
    if (studyDraft.goal !== undefined) local.goal = studyDraft.goal;
    if (studyDraft.goalCustom !== undefined) local.goalCustom = studyDraft.goalCustom;
    if (studyDraft.subjectIds !== undefined) local.subjectIds = studyDraft.subjectIds;

    const ok = await save(local, studyDraft as Record<string, unknown>);
    if (ok) setStudyDraft({});
  }

  async function changePassword() {
    setPasswordError(null);
    setPasswordStatus('loading');
    const passwordIssue = await checkNewPassword(password, state.language, email ?? '');
    if (passwordIssue) {
      setPasswordStatus('idle');
      setPasswordError(passwordIssue);
      return;
    }
    const result = await updatePassword(password);
    if (!result.ok) {
      setPasswordStatus('idle');
      setPasswordError(result.error ?? 'Не удалось сменить пароль.');
      return;
    }
    setPasswordStatus('success');
    setPassword('');
    triggerSaveFeedback();
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      {/* Шапка профиля */}
      <Reveal immediate>
        <div
          className="relative overflow-hidden rounded-[var(--radius-card)] bg-brand-50 p-6 text-ink-900 sm:p-8"
        >

          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
            {/* Аватар с возможностью мгновенной загрузки */}
            <div className="group relative flex shrink-0 items-center justify-center">
              <Avatar
                name={displayName}
                colorId={schoolProfile?.avatar_color}
                photoUrl={currentPhotoUrl}
                size={84}
                className="border-2 border-white shadow-md"
              />
              <label
                title="Загрузить фото"
                className="absolute inset-0 flex cursor-pointer items-center justify-center rounded-full bg-black/40 text-xs font-semibold text-white opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100"
              >
                <Icon name="image" size={20} />
                <input
                  type="file"
                  accept={COVER_TYPES.join(',')}
                  className="sr-only"
                  disabled={photoStatus === 'uploading'}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) handlePhotoSelect(file);
                  }}
                />
              </label>
            </div>

            {/* Имя, никнейм и статус */}
            <div className="min-w-0 flex-1">
              {editingName ? (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Ваше имя или никнейм"
                    maxLength={60}
                    autoFocus
                    className="rounded-lg border border-ink-200 bg-surface px-3 py-1.5 text-xl font-medium text-ink-900 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-400/40"
                  />
                  <Button size="sm" onClick={saveName}>
                    Сохранить
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingName(false)}>
                    Отмена
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-2xl font-medium text-ink-900 sm:text-3xl">{displayName}</h1>
                  <button
                    onClick={() => {
                      setNameDraft(displayName);
                      setEditingName(true);
                    }}
                    title="Изменить имя"
                    aria-label="Изменить имя"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-surface hover:text-ink-700"
                  >
                    <Icon name="edit" size={16} />
                  </button>
                </div>
              )}

              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-medium text-ink-500">
                <span className="rounded-full bg-surface px-2.5 py-0.5 font-semibold text-ink-700">
                  {ROLE_TITLE[role]}
                </span>
                {isStudent && (
                  <span className="rounded-full bg-surface px-2.5 py-0.5">
                    {currentGrade} класс
                  </span>
                )}
                {/*
                  Плашка появляется, только если класс есть. Раньше в
                  запасном варианте стояло «Мой класс» — подпись, которая
                  выглядела как настоящее название и держалась даже у
                  администратора, никогда ни в каком классе не состоявшего.
                */}
                {schoolClass && (
                  <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-brand-700">
                    «{schoolClass.name}»
                  </span>
                )}
                {email && <span className="truncate text-ink-400">{email}</span>}
              </div>

              {/* Кнопки управления фото */}
              <div className="mt-3 flex items-center gap-3 text-xs text-ink-500">
                <label className="cursor-pointer font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline">
                  {photoStatus === 'uploading' ? 'Загрузка…' : 'Загрузить фото'}
                  <input
                    type="file"
                    accept={COVER_TYPES.join(',')}
                    className="sr-only"
                    disabled={photoStatus === 'uploading'}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) handlePhotoSelect(file);
                    }}
                  />
                </label>
                {currentPhotoUrl && (
                  <>
                    <span>·</span>
                    <button
                      onClick={handleRemovePhoto}
                      className="text-ink-400 transition-colors hover:text-danger-600 hover:underline"
                    >
                      Удалить фото
                    </button>
                  </>
                )}
              </div>
              {photoError && <p className="mt-1 text-xs text-danger-600">{photoError}</p>}
            </div>
          </div>

          {/* Статистика — баллы, серия, место и уровень. На пилоте их нет:
              учебный модуль и рейтинг выключены, и ряд нулей у новичка
              читался бы как отчёт о несделанном (см. lib/pilot.ts). */}
          {isStudent && LEARNING_ENABLED && (
            <>
              <div className="relative mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <StatCard icon="trophy" value={totalPoints} label="всего баллов" />
                <StatCard icon="medal" value={achievementPoints} label="за достижения" />
                <StatCard icon="flame" value={state.streak.current} label="дней подряд" />
                <StatCard icon="chart" value={myRank ? `#${myRank}` : '—'} label="место в школе" />
              </div>

              {/* Уровень и прогресс */}
              <div className="relative mt-4 rounded-[var(--radius-control)] border border-white/15 bg-white/5 px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold text-white">
                    Уровень {level.level}
                    <span className="ml-2 font-medium text-white/60">{TIER_LABEL[level.tier]}</span>
                  </p>
                  {level.nextAt !== null && (
                    <p className="text-[11px] tabular-nums text-white/50">
                      до следующего уровня: {level.nextAt - totalPoints} {pointsWord(level.nextAt - totalPoints)}
                    </p>
                  )}
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${Math.max(4, Math.round(level.progress * 100))}%`,
                      background: 'var(--surface-brand)',
                    }}
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </Reveal>

      {/* Ошибка сохранения — важнее успеха, поэтому выше него */}
      {saveError && (
        <div className="mt-4 flex items-center gap-3 rounded-[var(--radius-control)] border border-danger-200 bg-danger-50 px-4 py-3">
          <span className="shrink-0 text-danger-600">
            <Icon name="alert" size={18} />
          </span>
          <span className="text-sm font-semibold text-danger-700">{saveError}</span>
        </div>
      )}

      {/* Уведомление об успешном сохранении */}
      {/*
        Панель появляется, только когда есть несохранённое.

        Она закреплена снизу, а не стоит внутри карточки: выбор класса,
        предметов, интересов и цели разнесён по разным карточкам вкладки,
        и кнопка у одной из них означала бы, что остальные сохраняются
        как-то иначе. Одна панель на всю вкладку отправляет всё разом.
      */}
      {studyDirty && (
        <div className="sticky bottom-4 z-20 mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-brand-200 bg-surface/95 px-4 py-3 shadow-[var(--shadow-lift)] backdrop-blur">
            <span className="text-sm font-semibold text-ink-700">
              Есть несохранённые изменения
            </span>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setStudyDraft({})}>
                Отменить
              </Button>
              <Button size="sm" onClick={commitStudyDraft}>
                Готово
              </Button>
            </div>
          </div>
        </div>
      )}

      {savedAlert && !saveError && (
        <div className="mt-4 flex items-center gap-3 rounded-[var(--radius-control)] border border-success-200 bg-success-50 px-4 py-3">
          {/*
            key по счётчику: без него React переиспользует тот же узел при
            повторном сохранении, состояние остаётся "in", и анимация
            проигрывается ровно один раз за всю жизнь страницы.
          */}
          <span className="shrink-0 text-success-600">
            <SuccessCheckMark key={savedTick} size={22} />
          </span>
          <span className="text-sm font-semibold text-success-700">
            Изменения успешно сохранены
          </span>
        </div>
      )}

      {/* Вкладки навигации по профилю */}
      <div className="mt-6 border-b border-ink-200">
        <div className="flex gap-1 overflow-x-auto pb-px">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex flex-1 items-center justify-center gap-2 border-b-2 px-2 py-3 text-sm font-semibold whitespace-nowrap transition-all outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:flex-none sm:px-4 ${
                  active
                    ? 'border-brand-500 text-brand-700 bg-brand-50/40 rounded-t-lg'
                    : 'border-transparent text-ink-500 hover:border-ink-300 hover:text-ink-800'
                }`}
              >
                {/* На телефоне без иконок: три вкладки целиком помещаются в 360px. */}
                <Icon name={tab.icon} size={17} className={`hidden sm:block ${active ? 'text-brand-600' : 'text-ink-400'}`} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Контент вкладок */}
      <div className="mt-6">
        {/* ВКЛАДКА 1: ЛИЧНЫЕ ДАННЫЕ */}
        {activeTab === 'personal' && (
          <div className="space-y-6">
            {isStudent && (
            <Card>
                <h2 className="text-base font-medium text-ink-900">Класс</h2>
                <p className="mt-1 text-xs text-ink-500">По классу афиша показывает подходящие олимпиады и конкурсы.</p>
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {GRADES.map((grade: Grade) => {
                    const active = currentGrade === grade;
                    return (
                      <button
                        key={grade}
                        onClick={() => setStudyDraft((prev) => ({ ...prev, grade }))}
                        className={`rounded-xl border-2 py-3 text-base font-medium tabular-nums transition-all ${
                          active
                            ? 'border-brand-500 bg-brand-500 text-white shadow-sm'
                            : 'border-ink-200 bg-surface text-ink-700 hover:border-brand-300'
                        }`}
                      >
                        {grade} класс
                      </button>
                    );
                  })}
                </div>
  
              </Card>
            )}

            {/* О себе — про учёбу и интересы: родителю и персоналу не нужно. */}
            {(isStudent || role === 'teacher') && (
            <Card>
              <h2 className="text-base font-medium text-ink-900">О себе</h2>
              <p className="mt-1 text-xs text-ink-500">
                Расскажите о своих целях, любимых предметах или увлечениях.
              </p>
              <div className="mt-3">
                <textarea
                  rows={3}
                  value={bioDraft ?? schoolProfile?.bio ?? ''}
                  placeholder="Например: Готовлюсь к ЕНТ по профильной физике, увлекаюсь программированием и олимпиадами…"
                  onChange={(e) => setBioDraft(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-ink-200 px-4 py-2.5 text-sm outline-none transition-colors focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                />
                {bioDraft !== null && bioDraft !== (schoolProfile?.bio ?? '') && (
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" onClick={saveBio}>
                      Сохранить описание
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setBioDraft(null)}>
                      Отмена
                    </Button>
                  </div>
                )}
              </div>
            </Card>
            )}

            {/* Контакты и связь */}
            <Card className="space-y-4">
              <h2 className="text-base font-medium text-ink-900">Контакты</h2>

              <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
                {/* Почта */}
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Почта</span>
                  <div className="mt-1.5 flex min-w-0 items-center justify-between gap-2 rounded-xl border border-ink-200 bg-ink-50/70 px-3.5 py-2.5 text-sm">
                    <span className="truncate text-ink-700 font-medium">{email ?? 'Без почты'}</span>
                    {emailConfirmed ? (
                      <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-success-600">
                        <Icon name="check" size={14} /> Подтверждена
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-accent-600">Не подтверждена</span>
                    )}
                  </div>
                </div>

                {/* Телефон */}
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Телефон</span>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="tel"
                      value={phoneDraft ?? schoolProfile?.phone ?? ''}
                      onChange={(e) => setPhoneDraft(e.target.value)}
                      placeholder="+7 700 000 00 00"
                      className="min-w-0 flex-1 rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={phoneDraft === null || phoneDraft === (schoolProfile?.phone ?? '')}
                      onClick={savePhone}
                    >
                      Сохранить
                    </Button>
                  </div>
                  {phoneError && <p className="mt-1 text-xs text-danger-600">{phoneError}</p>}
                </div>
              </div>

              {/* Социальные сети и мессенджеры */}
              <div className="pt-3 border-t border-ink-100">
                <span className="block text-xs font-semibold uppercase tracking-wider text-ink-400 mb-2">
                  Мессенджеры и социальные сети
                </span>
                <SocialLinks links={socialLinks} editable onChange={saveSocialLinks} />
              </div>
            </Card>

            {/* Уровень подготовки и интересы */}
            {isStudent && (
              <Card className="space-y-6">
                {/* Самооценка уровня нужна была плану обучения — на пилоте его нет. */}
                {LEARNING_ENABLED && (
                <div>
                  <h2 className="text-base font-medium text-ink-900">Уровень подготовки</h2>
                  <p className="mt-1 text-xs text-ink-500">Ваша текущая самооценка владения школьной программой.</p>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    {KNOWLEDGE_LEVELS.map((lvl) => {
                      const active = currentLevel === lvl.id;
                      return (
                        <button
                          key={lvl.id}
                          onClick={() =>
                            setStudyDraft((prev) => ({ ...prev, knowledgeLevel: active ? null : lvl.id }))
                          }
                          className={`rounded-xl border p-3 text-left transition-all ${
                            active
                              ? 'border-brand-500 bg-brand-50/70 text-brand-900 shadow-xs'
                              : 'border-ink-200 bg-surface hover:border-ink-300'
                          }`}
                        >
                          <span className="block text-sm font-medium">{lvl.title}</span>
                          <span className="mt-0.5 block text-xs text-ink-500">{lvl.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                )}

                <div className={LEARNING_ENABLED ? 'border-t border-ink-100 pt-5' : ''}>
                  <h2 className="text-base font-medium text-ink-900">Интересы</h2>
                  <p className="mt-1 text-xs text-ink-500">По ним подбираются конкурсы, кружки и дополнительные темы.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {INTERESTS.map((interest) => {
                      const active = currentInterests.includes(interest.id);
                      return (
                        <button
                          key={interest.id}
                          onClick={() => toggleInterest(interest.id)}
                          className={`min-h-9 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all ${
                            active
                              ? 'border-brand-400 bg-brand-50 text-brand-700 font-medium'
                              : 'border-ink-200 bg-surface text-ink-600 hover:border-brand-200'
                          }`}
                        >
                          {interest.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Card>
            )}
          </div>
        )}

        {/* ВКЛАДКА 2: РОДИТЕЛЯМ — код для родителя и связанные аккаунты */}
        {activeTab === 'family' && <ParentLinkCard />}

        {/* ВКЛАДКА 4: НАСТРОЙКИ И БЕЗОПАСНОСТЬ */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            {/* Смена пароля */}
            {email && (
              <Card className="space-y-4">
                <div>
                  <h2 className="text-base font-medium text-ink-900">Безопасность и пароль</h2>
                  <p className="mt-1 text-xs text-ink-500">Смените пароль для входа в аккаунт.</p>
                </div>
                <div className="max-w-md space-y-3">
                  <PasswordField
                    label="Новый пароль"
                    autoComplete="new-password"
                    placeholder={`Не менее ${MIN_PASSWORD_LENGTH} символов`}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  {passwordError && <p className="text-xs font-semibold text-danger-600">{passwordError}</p>}
                  <SubmitButton
                    type="button"
                    onClick={changePassword}
                    loading={passwordStatus === 'loading'}
                    success={passwordStatus === 'success'}
                  >
                    Обновить пароль
                  </SubmitButton>
                </div>
              </Card>
            )}

            {/* Язык интерфейса */}
            <Card>
              <h2 className="text-base font-medium text-ink-900">Язык интерфейса</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setLanguage(opt.id)}
                    className={`rounded-xl border px-4 py-2 text-sm font-semibold transition-all ${
                      state.language === opt.id
                        ? 'border-brand-500 bg-brand-50 text-brand-700 font-medium shadow-xs'
                        : 'border-ink-200 bg-surface text-ink-600 hover:border-ink-300'
                    }`}
                  >
                    {opt.title}
                  </button>
                ))}
              </div>
            </Card>

            {/* Параметры приватности: все про рейтинг и оценки, на пилоте их нет. */}
            {isStudent && LEARNING_ENABLED && (
              <Card className="space-y-3">
                <h2 className="text-base font-medium text-ink-900">Приватность</h2>
                {/* Рейтинг и оценки на пилоте выключены — переключатели к ним тоже. */}
                {LEARNING_ENABLED && (
                <Toggle
                  checked={schoolProfile?.leaderboard_anonymous ?? state.leaderboardAnonymous ?? false}
                  onChange={(val) => {
                    updateProfile({});
                    save({}, { leaderboardAnonymous: val });
                  }}
                  title="Скрыть моё имя в рейтинге (Анонимный режим)"
                  hint="Одноклассники увидят псевдоним. Ваши баллы и место сохраняются."
                />
                )}
                {LEARNING_ENABLED && (
                <Toggle
                  checked={schoolProfile?.progress_visible ?? false}
                  onChange={(val) => save({}, { progressVisible: val })}
                  title="Показывать оценки и решённые темы"
                  hint="Открыть доступ к вашей детальной успеваемости для одноклассников."
                />
                )}
              </Card>
            )}

            {/* Уведомления */}
            <Card className="space-y-3">
              <h2 className="text-base font-medium text-ink-900">Уведомления</h2>
              <Toggle
                checked={schoolProfile?.notify_learning ?? true}
                onChange={(val) => save({}, { notifyLearning: val })}
                title="Письма о дедлайнах"
                hint="За 7 дней и за день до конца регистрации сохранённых событий, плюс подборка новых раз в неделю."
              />
            </Card>

            {/* Расписание занятий — для учебного плана; на пилоте его нет. */}
            {isStudent && LEARNING_ENABLED && (
              <Card className="space-y-4">
                <div>
                  <h2 className="text-base font-medium text-ink-900">Расписание и напоминания</h2>
                  <p className="mt-1 text-xs text-ink-500">Выберите удобные дни и время для занятий.</p>
                </div>

                <div>
                  <span className="text-xs font-semibold text-ink-600 block mb-2">Дни недели:</span>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAYS.map((day) => {
                      const current = daysDraft ?? schoolProfile?.study_days ?? [];
                      const active = current.includes(day.id);
                      return (
                        <button
                          key={day.id}
                          onClick={async () => {
                            const base = daysRef.current ?? current;
                            const updated = base.includes(day.id)
                              ? base.filter((id) => id !== day.id)
                              : [...base, day.id];
                            daysRef.current = updated;
                            setDaysDraft(updated);
                            const ok = await save({}, { studyDays: updated });
                            if (!ok) {
                              daysRef.current = null;
                              setDaysDraft(null);
                            }
                          }}
                          className={`h-10 w-10 rounded-xl border text-sm font-medium transition-all ${
                            active
                              ? 'border-brand-500 bg-brand-50 text-brand-700'
                              : 'border-ink-200 bg-surface text-ink-500 hover:border-brand-200'
                          }`}
                        >
                          {day.short}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="text-xs font-semibold text-ink-600 block mb-2">Время занятий:</span>
                  <div className="flex flex-wrap gap-2">
                    {STUDY_TIMES.map((time) => {
                      const active = schoolProfile?.study_time === time.id;
                      return (
                        <button
                          key={time.id}
                          onClick={() => save({}, { studyTime: active ? null : time.id })}
                          className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                            active
                              ? 'border-brand-500 bg-brand-50 text-brand-700 font-medium'
                              : 'border-ink-200 bg-surface text-ink-600 hover:border-brand-200'
                          }`}
                        >
                          {time.title} ({time.hint})
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Card>
            )}

            {/* Выход из аккаунта */}
            <Card className="border-danger-100 bg-danger-50/20">
              <h2 className="text-base font-medium text-ink-900">Управление аккаунтом</h2>
              {/*
                Кнопка сброса локальных данных убрана. Прогресс, диагностика
                и попытки теперь хранятся на сервере и возвращаются при входе
                с любого устройства, поэтому «очистить локально» перестало
                что-либо значить: данные вернулись бы через секунду, и
                человек решил бы, что кнопка сломана.
              */}
              <p className="mt-1 text-xs text-ink-500">
                Завершить текущий сеанс на этом устройстве.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => signOut()}>
                  <Icon name="arrowRight" size={16} />
                  Выйти из аккаунта
                </Button>
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl space-y-4 px-4 py-10 sm:px-6">
          <Skeleton className="h-48 w-full rounded-[var(--radius-card)]" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-72 w-full rounded-[var(--radius-card)]" />
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}



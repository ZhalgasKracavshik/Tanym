'use client';

/**
 * Редактирование профиля — отдельный экран, одна кнопка «Сохранить».
 *
 * Раньше каждое поле сохранялось само (имя, телефон, «О себе», интересы —
 * у каждого своя кнопка), и было неясно, что уже ушло на сервер, а что нет.
 * Теперь правки копятся в черновике и уходят одним запросом. Исключение —
 * фото: файл загружается сразу, иначе превью пришлось бы держать в памяти
 * до нажатия «Сохранить».
 */

import Link, { useRouter } from '@/lib/navigation';
import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { createClient } from '@/lib/supabase/client';
import { AVATAR_COLORS } from '@/lib/avatar';
import { KNOWLEDGE_LEVELS, interestLabel, knowledgeLevelText, normalizePhone } from '@/lib/profileFields';
import { InterestPicker } from '@/components/InterestPicker';
import type { Dict } from '@/lib/i18n';
import { parseSocialLinks, type SocialLink } from '@/lib/social';
import { checkPersonName } from '@/lib/personName';
import { ROLE_LABELS } from '@/lib/roles';
import { GRADES, type Grade } from '@/lib/types';
import { Avatar } from '@/components/Avatar';
import { CityBackdrop } from '@/components/city/CityBackdrop';
import { Icon, type IconName } from '@/components/Icon';
import { SocialLinks } from '@/components/SocialLinks';
import { COVER_TYPES, coverError } from '@/components/ImageField';
import { useProfileSave } from '@/components/profile/useProfileSave';
import { Skeleton } from '@/components/ui';
import { RingSpinner } from '@/components/Loaders';
import { startNav } from '@/lib/navPending';

const BIO_MAX = 300;

interface Draft {
  name?: string;
  grade?: Grade;
  interests?: string[];
  bio?: string;
  phone?: string;
  socialLinks?: SocialLink[];
  avatarColor?: string;
  knowledgeLevel?: string | null;
  availability?: string;
  profileVisible?: boolean;
  discoverable?: boolean;
  friendsSeeEvents?: boolean;
  progressVisible?: boolean;
}

const T: Dict<Record<string, string>> = {
  ru: {
    crumbs: 'Профиль / Редактирование', title: 'Редактирование профиля', back: 'Назад в профиль', unsaved: 'Есть несохранённые изменения',
    cancel: 'Отмена', save: 'Сохранить', saving: 'Сохраняем…',
    photo: 'Фото профиля', photoHint: 'Нет фото? Выбери цвет, аватар с инициалами тоже выглядит живым.', upload: 'Загрузить фото', uploading: 'Загрузка…',
    removePhoto: 'Убрать фото', photoRules: 'JPG, PNG или WebP, до 4 МБ. Лицо крупно, так видно в списках.', initials: 'Инициалы на цвете',
    basics: 'Основное', name: 'Имя и фамилия', grade: 'Класс', level: 'Уровень подготовки', levelHint: 'Помогает подобрать задачи и олимпиады по силам.',
    interests: 'Интересы', interestsHint: 'по ним подбираем события, выбрано {n}', bio: 'О себе',
    bioPh: 'Например: готовлюсь к олимпиаде по математике и собираю робота. Ищу команду на хакатон.',
    availability: 'Когда свободен для команды', availabilityPh: 'Например: будни после 16:00, выходные днём',
    contacts: 'Контакты и соцсети', contactsHint: 'Где тебя найти команде и одноклассникам.', phone: 'Телефон',
    phoneBad: 'Проверь номер: нужно от 10 до 15 цифр.', phonePrivate: 'Видишь только ты и модераторы', socials: 'Соцсети',
    privacy: 'Приватность', privacyHint: 'Что видят другие ученики. Родители и учителя видят своё по отдельным правилам.',
    profileVisible: 'Открытый профиль', profileVisibleHint: 'Одноклассники могут открыть твою страницу',
    discoverable: 'Находить меня в поиске', discoverableHint: 'Тебя можно найти по имени и добавить в друзья',
    friendsSeeEvents: 'Друзья видят мои события', friendsSeeEventsHint: 'Сохранённые олимпиады и статусы',
    progressVisible: 'Показывать прогресс', progressVisibleHint: 'Баллы и уровень на странице профиля',
    preview: 'Так увидят другие', previewTag: 'предпросмотр', privateNote: 'Телефон и код для родителей другие не видят.',
    sections: 'Разделы', photoFail: 'Не удалось загрузить фото. Попробуй ещё раз.', readFail: 'Не удалось прочитать файл изображения.',
    gradeWord: 'класс', none: 'Не указан',
  },
  kk: {
    crumbs: 'Профиль / Өңдеу', title: 'Профильді өңдеу', back: 'Профильге оралу', unsaved: 'Сақталмаған өзгерістер бар',
    cancel: 'Болдырмау', save: 'Сақтау', saving: 'Сақтап жатырмыз…',
    photo: 'Профиль фотосы', photoHint: 'Фото жоқ па? Түс таңда, инициалды аватар да тірі көрінеді.', upload: 'Фото жүктеу', uploading: 'Жүктелуде…',
    removePhoto: 'Фотоны алып тастау', photoRules: 'JPG, PNG не WebP, 4 МБ-қа дейін. Бет ірі болсын, тізімде солай көрінеді.', initials: 'Түстегі инициалдар',
    basics: 'Негізгі', name: 'Аты-жөні', grade: 'Сынып', level: 'Дайындық деңгейі', levelHint: 'Шамаңа сай есептер мен олимпиадаларды табуға көмектеседі.',
    interests: 'Қызығушылықтар', interestsHint: 'осы бойынша іс-шара іріктейміз, таңдалды {n}', bio: 'Өзім туралы',
    bioPh: 'Мысалы: математикадан олимпиадаға дайындалып, робот жинап жүрмін. Хакатонға команда іздеймін.',
    availability: 'Командаға қашан бос боласың', availabilityPh: 'Мысалы: жұмыс күндері 16:00-ден кейін, демалыста күндіз',
    contacts: 'Байланыс және желілер', contactsHint: 'Команда мен сыныптастар сені қайдан табады.', phone: 'Телефон',
    phoneBad: 'Нөмірді тексер: 10-нан 15-ке дейін цифр керек.', phonePrivate: 'Тек сен және модераторлар көреді', socials: 'Әлеуметтік желілер',
    privacy: 'Құпиялық', privacyHint: 'Басқа оқушылар не көреді. Ата-аналар мен мұғалімдер өз ережесімен көреді.',
    profileVisible: 'Ашық профиль', profileVisibleHint: 'Сыныптастар бетіңді аша алады',
    discoverable: 'Іздеуде табылу', discoverableHint: 'Сені аты бойынша тауып, досқа қосуға болады',
    friendsSeeEvents: 'Достар іс-шараларымды көреді', friendsSeeEventsHint: 'Сақталған олимпиадалар мен мәртебелер',
    progressVisible: 'Прогресті көрсету', progressVisibleHint: 'Профиль бетіндегі ұпай мен деңгей',
    preview: 'Басқалар осылай көреді', previewTag: 'алдын ала көру', privateNote: 'Телефон мен ата-анаға арналған кодты басқалар көрмейді.',
    sections: 'Бөлімдер', photoFail: 'Фото жүктелмеді. Қайта көріп көр.', readFail: 'Сурет файлын оқу мүмкін болмады.',
    gradeWord: 'сынып', none: 'Көрсетілмеген',
  },
  en: {
    crumbs: 'Profile / Edit', title: 'Edit profile', back: 'Back to profile', unsaved: 'You have unsaved changes',
    cancel: 'Cancel', save: 'Save', saving: 'Saving…',
    photo: 'Profile photo', photoHint: 'No photo? Pick a colour, an initials avatar looks lively too.', upload: 'Upload photo', uploading: 'Uploading…',
    removePhoto: 'Remove photo', photoRules: 'JPG, PNG or WebP, up to 4 MB. A close-up face reads best in lists.', initials: 'Initials on colour',
    basics: 'Basics', name: 'Full name', grade: 'Grade', level: 'Skill level', levelHint: 'Helps us suggest problems and olympiads that fit.',
    interests: 'Interests', interestsHint: 'we pick events by these, {n} selected', bio: 'About me',
    bioPh: 'For example: preparing for the math olympiad and building a robot. Looking for a hackathon team.',
    availability: 'When you are free for a team', availabilityPh: 'For example: weekdays after 4 pm, weekend afternoons',
    contacts: 'Contacts and social links', contactsHint: 'Where your team and classmates can find you.', phone: 'Phone',
    phoneBad: 'Check the number: it needs 10 to 15 digits.', phonePrivate: 'Only you and moderators see it', socials: 'Social links',
    privacy: 'Privacy', privacyHint: 'What other students see. Parents and teachers follow their own rules.',
    profileVisible: 'Public profile', profileVisibleHint: 'Classmates can open your page',
    discoverable: 'Show me in search', discoverableHint: 'People can find you by name and add you as a friend',
    friendsSeeEvents: 'Friends see my events', friendsSeeEventsHint: 'Saved olympiads and statuses',
    progressVisible: 'Show progress', progressVisibleHint: 'Points and level on your profile page',
    preview: 'How others see you', previewTag: 'preview', privateNote: 'Others never see your phone or the parent code.',
    sections: 'Sections', photoFail: 'Could not upload the photo. Try again.', readFail: 'Could not read the image file.',
    gradeWord: 'grade', none: 'Not set',
  },
};

/*
  Строка настройки — как в списках настроек iOS и Linear: цветная иконка,
  подпись с пояснением, переключатель справа. Вся строка — кнопка, чтобы
  попадать пальцем не только в маленький переключатель.
*/
function Toggle({
  on,
  onChange,
  label,
  hint,
  icon,
  tint,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint: string;
  icon: IconName;
  tint: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-line/50"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[14px] text-white" style={{ backgroundColor: tint }}>
        <Icon name={icon} size={17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink-900">{label}</span>
        <span className="block text-xs text-ink-3">{hint}</span>
      </span>
      <span className={`relative h-[26px] w-11 shrink-0 rounded-full transition-colors duration-200 ${on ? 'bg-accent' : 'bg-line-2'}`}>
        <span
          className={`absolute top-[3px] h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.35)] transition-transform duration-200 ${on ? 'translate-x-[21px]' : 'translate-x-[3px]'}`}
        />
      </span>
    </button>
  );
}

const PRIVACY_ROWS = [
  { key: 'profileVisible', icon: 'eye', tint: '#3b82f6' },
  { key: 'discoverable', icon: 'search', tint: '#04707f' },
  { key: 'friendsSeeEvents', icon: 'users', tint: '#ec4899' },
  { key: 'progressVisible', icon: 'chart', tint: '#10b981' },
] as const satisfies readonly { key: string; icon: IconName; tint: string }[];

/* Карточка без рамки, поле — заливка на ступень светлее (docs/design.md). */
const card = 'scroll-mt-6 rounded-[var(--radius-card)] bg-surface p-5 sm:p-6';
const label = 'mb-1.5 block text-sm font-semibold text-ink-900';
const input =
  'h-11 w-full rounded-[var(--radius-control)] border border-transparent bg-surface-2 px-3.5 text-[15px] text-ink-900 outline-none placeholder:text-ink-3 focus:border-ink-3';

export default function EditProfilePage() {
  const router = useRouter();
  const { state, updateProfile } = useStore();
  const lang = state.language;
  const t = T[lang];
  const { profile, loading, refresh, patchProfile } = useSchoolAuth();
  const { save, error, setError, busy } = useProfileSave();
  const [draft, setDraft] = useState<Draft>({});
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  // Сохранено, идёт переход в профиль: кнопка остаётся «занятой», пока страница не сменится.
  const [leaving, setLeaving] = useState(false);

  // Профиль — единственный выход после «Сохранить»: грузим его заранее,
  // чтобы переход не ждал сети после ответа сервера.
  useEffect(() => {
    router.prefetch('/profile');
  }, [router]);

  if (loading || !profile) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const role = profile.role;
  const isStudent = role === 'student';
  const showAbout = isStudent || role === 'teacher';
  const isParentRole = role === 'parent';
  const name = draft.name ?? profile.name;
  const grade = (draft.grade ?? profile.grade ?? null) as Grade | null;
  const interests = draft.interests ?? profile.interests ?? [];
  const bio = draft.bio ?? profile.bio ?? '';
  const phone = draft.phone ?? profile.phone ?? '';
  const socials = draft.socialLinks ?? parseSocialLinks(profile.social_links);
  const color = draft.avatarColor ?? profile.avatar_color;
  const knowledge = draft.knowledgeLevel !== undefined ? draft.knowledgeLevel : profile.knowledge_level;
  const availability = draft.availability ?? profile.availability ?? '';
  const flags = {
    profileVisible: draft.profileVisible ?? profile.profile_visible,
    discoverable: draft.discoverable ?? profile.discoverable ?? true,
    friendsSeeEvents: draft.friendsSeeEvents ?? profile.friends_see_events ?? true,
    progressVisible: draft.progressVisible ?? profile.progress_visible,
  };
  const photo = state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile.avatar_photo_path);
  const dirty = Object.keys(draft).length > 0;
  const patch = (next: Draft) => setDraft((current) => ({ ...current, ...next }));

  async function submit() {
    const remote: Record<string, unknown> = {};
    if (draft.name !== undefined) {
      const checked = checkPersonName(draft.name);
      if (!checked.ok) {
        setError(checked.reason);
        return;
      }
      remote.name = checked.value;
    }
    if (draft.phone !== undefined) {
      if (draft.phone.trim() !== '' && normalizePhone(draft.phone) === null) {
        setPhoneError(t.phoneBad);
        return;
      }
      remote.phone = draft.phone.trim() === '' ? null : draft.phone;
    }
    setPhoneError(null);
    if (draft.grade !== undefined) remote.grade = draft.grade;
    if (draft.interests !== undefined) remote.interests = draft.interests;
    if (draft.bio !== undefined) remote.bio = draft.bio;
    if (draft.socialLinks !== undefined) remote.socialLinks = draft.socialLinks;
    if (draft.avatarColor !== undefined) remote.avatarColor = draft.avatarColor;
    if (draft.knowledgeLevel !== undefined) remote.knowledgeLevel = draft.knowledgeLevel;
    if (draft.availability !== undefined) remote.availability = draft.availability;
    for (const key of ['profileVisible', 'discoverable', 'friendsSeeEvents', 'progressVisible'] as const) {
      if (draft[key] !== undefined) remote[key] = draft[key];
    }

    const ok = await save(remote, { background: true });
    if (ok) {
      // Локальная копия: имя и класс читают страницы, которые не ждут сервера.
      updateProfile({
        ...(remote.name ? { name: remote.name as string } : {}),
        ...(draft.grade ? { grade: draft.grade } : {}),
      });
      /*
        Сервер ответил «записано» — кладём правки в профиль сразу и уходим,
        не дожидаясь повторного GET /api/profile: раньше именно он держал
        кнопку «Сохраняем…» вторую половину времени. Тихая сверка уже идёт
        в фоне и поправит то, что сервер нормализовал (телефон, ссылки).
      */
      patchProfile({
        ...(remote.name !== undefined ? { name: remote.name as string } : {}),
        ...(draft.grade !== undefined ? { grade: draft.grade } : {}),
        ...(draft.interests !== undefined ? { interests: draft.interests } : {}),
        ...(draft.bio !== undefined ? { bio: draft.bio } : {}),
        ...(draft.socialLinks !== undefined ? { social_links: draft.socialLinks } : {}),
        ...(draft.avatarColor !== undefined ? { avatar_color: draft.avatarColor } : {}),
        ...(draft.knowledgeLevel !== undefined ? { knowledge_level: draft.knowledgeLevel } : {}),
        ...(draft.availability !== undefined ? { availability: draft.availability || null } : {}),
        ...(draft.profileVisible !== undefined ? { profile_visible: draft.profileVisible } : {}),
        ...(draft.discoverable !== undefined ? { discoverable: draft.discoverable } : {}),
        ...(draft.friendsSeeEvents !== undefined ? { friends_see_events: draft.friendsSeeEvents } : {}),
        ...(draft.progressVisible !== undefined ? { progress_visible: draft.progressVisible } : {}),
      });
      setLeaving(true);
      startNav('/profile');
      router.push('/profile');
    }
  }

  function uploadPhoto(file: File) {
    const problem = coverError(file);
    if (problem) {
      setPhotoError(problem);
      return;
    }
    setPhotoError(null);
    setPhotoBusy(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) updateProfile({ avatarPhotoUrl: dataUrl });
      try {
        const supabase = createClient();
        const extension = file.name.split('.').pop()?.toLowerCase() ?? 'jpg';
        const path = `${profile!.id}/${Date.now()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
        if (uploadError) throw uploadError;
        const ok = await save({ avatarPhotoPath: path });
        if (ok) updateProfile({ avatarPhotoPath: path, avatarPhotoUrl: supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl });
      } catch {
        setPhotoError(t.photoFail);
        updateProfile({ avatarPhotoUrl: null });
      }
      setPhotoBusy(false);
    };
    reader.onerror = () => {
      setPhotoBusy(false);
      setPhotoError(t.readFail);
    };
    reader.readAsDataURL(file);
  }

  async function removePhoto() {
    updateProfile({ avatarPhotoUrl: null, avatarPhotoPath: null });
    await save({ avatarPhotoPath: null });
    await refresh(true);
  }

  const actions = (
    <>
      <Link
        href="/profile"
        className="t-lift inline-flex h-11 items-center justify-center rounded-[var(--radius-control)] px-5 text-sm font-semibold text-ink-900 bg-surface-2 hover:bg-surface-2"
      >
        {t.cancel}
      </Link>
      <button
        type="button"
        onClick={() => void submit()}
        disabled={!dirty || busy || leaving}
        aria-busy={busy || leaving}
        data-press
        className={`inline-flex h-11 flex-1 items-center justify-center gap-2 t-lift rounded-[var(--radius-control)] bg-marker px-6 text-sm font-semibold text-on-marker sm:flex-none ${busy || leaving ? '' : 'disabled:opacity-50'}`}
      >
        {busy || leaving ? <RingSpinner size={16} /> : <Icon name="check" size={16} />}
        {busy || leaving ? t.saving : t.save}
      </button>
    </>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 pb-28 pt-5 sm:px-6 lg:pb-10 lg:pt-8">
      <header className="flex items-center gap-3">
        <Link
          href="/profile"
          aria-label={t.back}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink-900"
        >
          <Icon name="arrow-left" size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-ink-3">{t.crumbs}</p>
          <h1 className="truncate text-[28px] leading-tight text-ink sm:text-[44px]">{t.title}</h1>
        </div>
        <div className="hidden items-center gap-3 lg:flex">
          {dirty && (
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-3">
              <Icon name="info" size={14} />
              {t.unsaved}
            </span>
          )}
          {actions}
        </div>
      </header>

      {error && (
        <p role="alert" className="mt-4 flex items-center gap-2 rounded-[var(--radius-control)] bg-hot-soft px-4 py-3 text-sm font-semibold text-hot">
          <Icon name="alert" size={17} />
          {error}
        </p>
      )}

      <div className="mt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-5">
        <div className="min-w-0 space-y-4">
          {/* --- Фото --- */}
          <section id="photo" className={card}>
            <h2 className="text-[17px] font-bold text-ink-900">{t.photo}</h2>
            <p className="mt-0.5 text-sm text-ink-3">{t.photoHint}</p>
            <div className="mt-4 flex items-center gap-4">
              <Avatar name={name} colorId={color} photoUrl={photo} size={80} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="t-lift inline-flex h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] bg-marker px-4 text-sm font-bold text-on-marker">
                    <Icon name="camera" size={16} />
                    {photoBusy ? t.uploading : t.upload}
                    <input
                      type="file"
                      accept={COVER_TYPES.join(',')}
                      className="sr-only"
                      disabled={photoBusy}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        if (file) uploadPhoto(file);
                      }}
                    />
                  </label>
                  {photo && (
                    <button type="button" onClick={() => void removePhoto()} className="h-10 px-2 text-sm font-semibold text-ink-2 hover:text-hot">
                      {t.removePhoto}
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-ink-3">{t.photoRules}</p>
                {photoError && <p className="mt-1 text-xs text-hot">{photoError}</p>}
              </div>
            </div>
            <p className="mt-5 text-xs font-semibold text-ink-3">{t.initials}</p>
            <div className="mt-2 flex flex-wrap gap-2.5">
              {AVATAR_COLORS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.title}
                  aria-label={item.title}
                  aria-pressed={color === item.id}
                  onClick={() => patch({ avatarColor: item.id })}
                  className={`h-8 w-8 rounded-full transition-transform hover:scale-110 ${
                    color === item.id ? 'ring-2 ring-ink ring-offset-2 ring-offset-[var(--surface)]' : ''
                  }`}
                  style={{ background: item.value }}
                />
              ))}
            </div>
          </section>

          {/* --- Основное --- */}
          <section id="basics" className={`${card} space-y-4`}>
            <h2 className="text-[17px] font-bold text-ink-900">{t.basics}</h2>
            <div>
              <label htmlFor="name" className={label}>
                {t.name}
              </label>
              <input id="name" value={name} maxLength={60} onChange={(event) => patch({ name: event.target.value })} className={input} />
            </div>

            {isStudent && (
              <div>
                <p className={label}>{t.grade}</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {GRADES.map((item) => (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={grade === item}
                      onClick={() => patch({ grade: item })}
                      className={`h-10 rounded-[14px] text-sm font-bold tabular-nums transition-colors ${
                        grade === item ? 'bg-marker text-on-marker' : 'bg-surface-2 text-ink-2 hover:bg-line-2 hover:text-ink-900'
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isStudent && (
              <div>
                <p className={label}>{t.level}</p>
                <p className="-mt-1 mb-2 text-xs text-ink-3">{t.levelHint}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {KNOWLEDGE_LEVELS.map((item) => {
                    const on = knowledge === item.id;
                    const text = knowledgeLevelText(item.id, lang)!;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => patch({ knowledgeLevel: on ? null : item.id })}
                        className={`rounded-[var(--radius-control)] p-3 text-left transition-colors ${
                          on ? 'bg-marker text-on-marker' : 'bg-surface-2 text-ink-900 hover:bg-line-2'
                        }`}
                      >
                        <span className="block text-sm font-bold">{text.title}</span>
                        <span className={`mt-0.5 block text-[11.5px] leading-snug ${on ? 'opacity-70' : 'text-ink-3'}`}>{text.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {showAbout && (
              <div>
                <label htmlFor="bio" className={`${label} flex justify-between`}>
                  {t.bio}
                  <span className="font-normal tabular-nums text-ink-3">
                    {bio.length} / {BIO_MAX}
                  </span>
                </label>
                <textarea
                  id="bio"
                  rows={4}
                  value={bio}
                  maxLength={BIO_MAX}
                  onChange={(event) => patch({ bio: event.target.value })}
                  placeholder={t.bioPh}
                  className={`${input} h-auto py-2.5 leading-relaxed`}
                />
              </div>
            )}
            {showAbout && (
              <div>
                <label htmlFor="availability" className={label}>
                  {t.availability}
                </label>
                <input
                  id="availability"
                  value={availability}
                  maxLength={200}
                  onChange={(event) => patch({ availability: event.target.value })}
                  placeholder={t.availabilityPh}
                  className={input}
                />
              </div>
            )}
          </section>

          {showAbout && (
            <section id="interests" className={card}>
              <h2 className="text-[17px] font-bold text-ink-900">{t.interests}</h2>
              <p className="mt-0.5 text-sm text-ink-3">{t.interestsHint.replace('{n}', String(interests.length))}</p>
              <div className="mt-4">
                <InterestPicker value={interests} onChange={(next) => patch({ interests: next })} lang={lang} />
              </div>
            </section>
          )}

          {/* --- Контакты --- */}
          <section id="contacts" className={`${card} space-y-4`}>
            <div>
              <h2 className="text-[17px] font-bold text-ink-900">{t.contacts}</h2>
              <p className="mt-0.5 text-sm text-ink-3">{t.contactsHint}</p>
            </div>
            {/*
              Телефон отдельной строкой со своим замком: это единственное
              поле в разделе, которое другие не видят, и это должно быть
              понятно до того, как человек его заполнит.
            */}
            <div className="rounded-[var(--radius-control)] bg-surface-2 p-2 sm:flex sm:items-center sm:gap-3">
              <div className="flex items-center gap-3 sm:min-w-0 sm:flex-1">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-line text-ink-2">
                  <Icon name="phone" size={18} />
                </span>
                <span className="min-w-0">
                  <label htmlFor="phone" className="block text-sm font-semibold text-ink-900">
                    {t.phone}
                  </label>
                  <span className="flex items-center gap-1 text-xs text-ink-3">
                    <Icon name="lock" size={11} />
                    {t.phonePrivate}
                  </span>
                </span>
              </div>
              <input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => patch({ phone: event.target.value })}
                placeholder="+7 700 000 00 00"
                className="mt-2 h-10 w-full rounded-[14px] bg-surface px-3 text-[15px] tabular-nums text-ink-900 outline-none ring-accent placeholder:text-ink-3 focus:ring-2 sm:mt-0 sm:w-56"
              />
            </div>
            {phoneError && <p className="-mt-2 text-xs font-semibold text-hot">{phoneError}</p>}
            <p className="pt-1 text-[13px] font-semibold text-ink-2">{t.socials}</p>
            <SocialLinks links={socials} editable onChange={(next) => patch({ socialLinks: next })} />
          </section>

          {!isParentRole && (
            <section id="privacy" className={card}>
              <h2 className="text-[17px] font-bold text-ink-900">{t.privacy}</h2>
              <p className="mt-0.5 text-sm text-ink-3">{t.privacyHint}</p>
              <ul className="mt-4 overflow-hidden rounded-[var(--radius-control)] bg-surface-2">
                {PRIVACY_ROWS.map((row, index) => (
                  <li key={row.key} className={index > 0 ? 'border-t border-surface' : ''}>
                    <Toggle
                      on={Boolean(flags[row.key])}
                      onChange={(value) => patch({ [row.key]: value })}
                      label={t[row.key]}
                      hint={t[`${row.key}Hint`]}
                      icon={row.icon}
                      tint={row.tint}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* --- Разделы и предпросмотр --- */}
        <aside className="sticky top-6 hidden space-y-3 lg:block">
          <nav aria-label={t.sections} className="rounded-[var(--radius-card)] bg-surface p-1.5">
            {[
              { id: 'photo', label: t.photo },
              { id: 'basics', label: t.basics },
              ...(showAbout ? [{ id: 'interests', label: t.interests }] : []),
              { id: 'contacts', label: t.contacts },
              ...(!isParentRole ? [{ id: 'privacy', label: t.privacy }] : []),
            ].map((item) => (
              <a key={item.id} href={`#${item.id}`} className="block rounded-[var(--radius-control)] px-3 py-2 text-sm font-semibold text-ink-2 hover:bg-surface-2 hover:text-ink-900">
                {item.label}
              </a>
            ))}
          </nav>
          {/* Живой предпросмотр: та же визитка, что на странице профиля. */}
          <section className="rounded-[var(--radius-card)] relative isolate overflow-hidden p-4 text-white">
            <CityBackdrop />
            <p className="flex items-center justify-between text-[12px] font-semibold text-white/80">
              {t.preview}
              <span className="inline-flex items-center gap-1">
                <Icon name="eye" size={12} />
                {t.previewTag}
              </span>
            </p>
            <div className="mt-3">
              <Avatar name={name} colorId={color} photoUrl={photo} size={56} />
              <p className="mt-3 break-words text-[20px] font-extrabold leading-tight tracking-[-0.02em]">{name}</p>
              <p className="mt-0.5 text-xs font-medium text-white/80">
                {[ROLE_LABELS[role]?.[lang], isStudent && grade ? `${grade} ${t.gradeWord}` : null].filter(Boolean).join(' · ')}
              </p>
            </div>
            {interests.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1">
                {interests.slice(0, 3).map((id) => (
                  <span key={id} className="rounded-full bg-white/15 px-2 py-0.5 text-[12px] font-semibold">
                    {interestLabel(id, lang)}
                  </span>
                ))}
                {interests.length > 3 && <span className="text-[12px] text-white/80">+{interests.length - 3}</span>}
              </div>
            )}
            {bio && <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-white/85">{bio}</p>}
          </section>
          <p className="flex gap-2 rounded-[var(--radius-card)] bg-surface p-3 text-xs text-ink-3">
            <Icon name="lock" size={14} className="mt-px shrink-0" />
            {t.privateNote}
          </p>
        </aside>
      </div>

      {/* Телефон: действия под пальцем. */}
      <div className="fixed inset-x-0 bottom-0 z-[65] flex gap-2 bg-bg/90 px-4 backdrop-blur-md pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden">
        {actions}
      </div>
    </div>
  );
}

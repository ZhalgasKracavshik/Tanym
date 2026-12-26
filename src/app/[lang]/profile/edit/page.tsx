'use client';

/**
 * Редактирование профиля: отдельный экран, одна кнопка «Сохранить».
 *
 * Правки копятся в черновике и уходят одним запросом. Ушёл со страницы и
 * вернулся, черновик на месте. Исключение — фото: файл загружается сразу и
 * виден сразу. Кто видит профиль, решается в одном месте, /settings/privacy.
 */

import { useRef, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { CityBackdrop } from '@/components/city/CityBackdrop';
import { DraftNote } from '@/components/DraftNote';
import { Icon } from '@/components/Icon';
import { InterestPicker } from '@/components/InterestPicker';
import { HeroTag } from '@/components/profile/ProfileParts';
import { useProfileSave } from '@/components/profile/useProfileSave';
import { SocialLinksEditor, type SocialEdit } from '@/components/SocialLinks';
import { useStore } from '@/components/StoreProvider';
import { BackLink, Button, IconButton, Skeleton } from '@/components/ui';
import { ActionBar } from '@/components/ui/ActionBar';
import { FieldShell, FormSection, TextArea, TextField, revealFirstError } from '@/components/ui/fields';
import { PageHeader } from '@/components/ui/PageHeader';
import { Choices } from '@/components/ui/Segmented';
import { toast } from '@/components/ui/Toast';
import { AVATAR_COLORS, avatarBackground, avatarInitials } from '@/lib/avatar';
import { haptic } from '@/lib/haptics';
import type { Dict } from '@/lib/i18n';
import Link, { useRouter } from '@/lib/navigation';
import { startNav } from '@/lib/navPending';
import { checkPersonName, normalizePersonName } from '@/lib/personName';
import { PHOTO_TYPES, preparePhoto, type PhotoProblem } from '@/lib/photos';
import { KNOWLEDGE_LEVELS, interestLabel, knowledgeLevelText, normalizePhone, type KnowledgeLevel } from '@/lib/profileFields';
import { ROLE_LABELS } from '@/lib/roles';
import { parseSocialLinks, withSocial, type SocialLink } from '@/lib/social';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { createClient } from '@/lib/supabase/client';
import { useSchoolAuth, type SchoolProfile } from '@/lib/supabase/useSchoolAuth';
import { GRADES, type Grade } from '@/lib/types';
import { useDraft } from '@/lib/useDraft';
import { useHashTarget } from '@/lib/useHashTarget';

const BIO_MAX = 300;
/** Лицо в кружке: крупнее нигде не показываем, а бакет принимает до 3 МБ. */
const AVATAR_SIDE = 800;

const TEXT: Dict<{
  title: string;
  back: string;
  photo: string;
  photoHint: string;
  upload: string;
  replace: string;
  removePhoto: string;
  photoDone: string;
  photoGone: string;
  photoFail: string;
  photoProblem: Record<PhotoProblem, string>;
  colors: string;
  basics: string;
  name: string;
  grade: string;
  gradeOf: (n: number) => string;
  level: string;
  bio: string;
  bioPlaceholder: string;
  availability: string;
  availabilityPlaceholder: string;
  availabilityHint: string;
  interests: string;
  interestsHint: string;
  contacts: string;
  phone: string;
  phoneHint: string;
  phoneBad: string;
  socials: string;
  privacy: string;
  privacyHint: string;
  /** Взрослому без друзей, интересов и «ищу команду». */
  adult: { subjects: string; subjectsHint: string; phoneHint: string; privacyHint: string };
  preview: string;
  hidden: string;
  save: string;
  saved: string;
  undo: string;
  restored: string;
  restoredUndo: string;
}> = {
  ru: {
    title: 'Редактирование профиля',
    back: 'Профиль',
    photo: 'Фото',
    photoHint: 'Лучше крупно лицо: так фото узнают и в списках.',
    upload: 'Загрузить фото',
    replace: 'Заменить',
    removePhoto: 'Убрать фото',
    photoDone: 'Фото обновлено',
    photoGone: 'Фото убрано',
    photoFail: 'Фото не загрузилось. Проверьте связь и попробуйте ещё раз.',
    photoProblem: {
      type: 'Подойдёт JPG, PNG или WebP.',
      size: 'Файл слишком большой, даже после сжатия.',
      broken: 'Этот файл не открывается как фото.',
    },
    colors: 'Цвет, пока нет фото',
    basics: 'Основное',
    name: 'Имя и фамилия',
    grade: 'Класс',
    gradeOf: (n) => `${n} класс`,
    level: 'Уровень подготовки',
    bio: 'О себе',
    bioPlaceholder: 'Например: готовлюсь к олимпиаде по математике и собираю робота. Ищу команду на хакатон.',
    availability: 'Когда есть время на команду',
    availabilityPlaceholder: 'Например: будни после 16:00',
    availabilityHint: 'Увидят только друзья.',
    interests: 'Интересы',
    interestsHint: 'По ним подбираются события на главной.',
    contacts: 'Контакты',
    phone: 'Телефон',
    phoneHint: 'Номер никому не показывается: ни друзьям, ни школе.',
    phoneBad: 'Проверьте номер: нужно от 10 до 15 цифр.',
    socials: 'Соцсети',
    privacy: 'Приватность',
    privacyHint: 'Кто видит профиль, события и друзей',
    adult: {
      subjects: 'Ваши предметы',
      subjectsHint: 'Олимпиады и конкурсы по ним стоят первыми на главной.',
      phoneHint: 'Номер никому не показывается.',
      privacyHint: 'Кто видит имя, фото и телефон',
    },
    preview: 'Так увидят другие',
    hidden: 'Телефон, уровень и код для родителей другие не видят.',
    save: 'Сохранить',
    saved: 'Профиль сохранён',
    undo: 'Отменить правки',
    restored: 'Правки не сохранены',
    restoredUndo: 'Отменить',
  },
  kk: {
    title: 'Профильді өңдеу',
    back: 'Профиль',
    photo: 'Фото',
    photoHint: 'Бет ірі көрінгені дұрыс: тізімде де танылады.',
    upload: 'Фото жүктеу',
    replace: 'Ауыстыру',
    removePhoto: 'Фотоны алып тастау',
    photoDone: 'Фото жаңарды',
    photoGone: 'Фото алынып тасталды',
    photoFail: 'Фото жүктелмеді. Байланысты тексеріп, қайталап көріңіз.',
    photoProblem: {
      type: 'JPG, PNG немесе WebP керек.',
      size: 'Файл тым үлкен, қысқаннан кейін де сыймайды.',
      broken: 'Бұл файл фото ретінде ашылмайды.',
    },
    colors: 'Фото болмаса, түсі',
    basics: 'Негізгі',
    name: 'Аты-жөні',
    grade: 'Сынып',
    gradeOf: (n) => `${n}-сынып`,
    level: 'Дайындық деңгейі',
    bio: 'Өзім туралы',
    bioPlaceholder: 'Мысалы: математика олимпиадасына дайындалып, робот жинап жүрмін. Хакатонға команда іздеймін.',
    availability: 'Командаға қашан уақыт бар',
    availabilityPlaceholder: 'Жұмыс күндері 16:00-ден кейін',
    availabilityHint: 'Тек достар көреді.',
    interests: 'Қызығушылықтар',
    interestsHint: 'Басты беттегі іс-шаралар осылар бойынша таңдалады.',
    contacts: 'Байланыс',
    phone: 'Телефон',
    phoneHint: 'Нөмір ешкімге көрсетілмейді: достарға да, мектепке де.',
    phoneBad: 'Нөмірді тексеріңіз: 10-нан 15-ке дейін цифр керек.',
    socials: 'Әлеуметтік желілер',
    privacy: 'Құпиялық',
    privacyHint: 'Профильді, іс-шаралар мен достарды кім көреді',
    adult: {
      subjects: 'Сіздің пәндеріңіз',
      subjectsHint: 'Солар бойынша олимпиадалар мен байқаулар басты бетте бірінші тұрады.',
      phoneHint: 'Нөмір ешкімге көрсетілмейді.',
      privacyHint: 'Атыңызды, фотоңызды және телефоныңызды кім көреді',
    },
    preview: 'Басқалар осылай көреді',
    hidden: 'Телефонды, деңгейді және ата-анаға арналған кодты басқалар көрмейді.',
    save: 'Сақтау',
    saved: 'Профиль сақталды',
    undo: 'Өзгерістерді қайтару',
    restored: 'Өзгерістер сақталмаған',
    restoredUndo: 'Қайтару',
  },
  en: {
    title: 'Edit profile',
    back: 'Profile',
    photo: 'Photo',
    photoHint: 'A close-up of the face works best: people recognise it in lists.',
    upload: 'Upload a photo',
    replace: 'Replace',
    removePhoto: 'Remove photo',
    photoDone: 'Photo updated',
    photoGone: 'Photo removed',
    photoFail: 'The photo did not upload. Check your connection and try again.',
    photoProblem: {
      type: 'JPG, PNG or WebP will do.',
      size: 'The file is too large even after compression.',
      broken: 'This file does not open as a photo.',
    },
    colors: 'Colour while there is no photo',
    basics: 'Basics',
    name: 'First and last name',
    grade: 'Grade',
    gradeOf: (n) => `Grade ${n}`,
    level: 'Skill level',
    bio: 'About me',
    bioPlaceholder: 'For example: preparing for the maths olympiad and building a robot. Looking for a hackathon team.',
    availability: 'When you have time for a team',
    availabilityPlaceholder: 'For example: weekdays after 4 pm',
    availabilityHint: 'Only friends will see this.',
    interests: 'Interests',
    interestsHint: 'Events on the home page are picked by these.',
    contacts: 'Contacts',
    phone: 'Phone',
    phoneHint: 'The number is not shown to anyone, neither friends nor school.',
    phoneBad: 'Check the number: it needs 10 to 15 digits.',
    socials: 'Social links',
    privacy: 'Privacy',
    privacyHint: 'Who sees your profile, events and friends',
    adult: {
      subjects: 'Your subjects',
      subjectsHint: 'Olympiads and contests in these come first on your home page.',
      phoneHint: 'The number is not shown to anyone.',
      privacyHint: 'Who sees your name, photo and phone',
    },
    preview: 'How others will see it',
    hidden: 'Others never see the phone, the level or the parent code.',
    save: 'Save',
    saved: 'Profile saved',
    undo: 'Undo changes',
    restored: 'Changes are not saved',
    restoredUndo: 'Undo',
  },
};

interface Draft {
  name: string;
  grade: number | null;
  level: string | null;
  bio: string;
  availability: string;
  interests: string[];
  phone: string;
  socials: SocialLink[];
  color: string | null;
}

const toDraft = (profile: SchoolProfile): Draft => ({
  name: profile.name,
  grade: profile.grade ?? null,
  level: profile.knowledge_level ?? null,
  bio: profile.bio ?? '',
  availability: profile.availability ?? '',
  interests: profile.interests ?? [],
  phone: profile.phone ?? '',
  socials: parseSocialLinks(profile.social_links),
  color: profile.avatar_color ?? null,
});

const PAGE = 'mx-auto max-w-[1120px] px-4 pb-32 pt-3 sm:px-6 lg:pb-14 lg:pt-6';

export default function EditProfilePage() {
  const { profile, loading } = useSchoolAuth();
  if (loading || !profile) {
    return (
      <div className={PAGE}>
        <Skeleton className="mt-3 h-11 w-64" />
        <Skeleton className="mt-7 h-52 rounded-[28px]" />
        <Skeleton className="mt-4 h-96 rounded-[28px]" />
      </div>
    );
  }
  return <Editor key={profile.id} profile={profile} />;
}

function Editor({ profile }: { profile: SchoolProfile }) {
  const { state, updateProfile } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const router = useRouter();
  const { patchProfile } = useSchoolAuth();
  const { save, busy } = useProfileSave();
  const { draft, patch, dirty, restored, reset, finish } = useDraft<Draft>(`profile:${profile.id}`, toDraft(profile));
  // Ошибки видны после первой попытки сохранить, а не пока человек печатает.
  const [checked, setChecked] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [social, setSocial] = useState<SocialEdit | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  useHashTarget();

  const isStudent = profile.role === 'student';
  const isTeacher = profile.role === 'teacher';
  const photo = state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile.avatar_photo_path);

  // Соцсеть, которую набрали, но не подтвердили «Готово», тоже часть формы. null: с ошибкой.
  const socials = social ? withSocial(draft.socials, social.platform, social.value) : draft.socials;
  const typing = JSON.stringify(socials) !== JSON.stringify(draft.socials);
  const before = toDraft(profile);
  const after = { ...draft, socials: socials ?? draft.socials };
  const changed = (key: keyof Draft) => JSON.stringify(before[key]) !== JSON.stringify(after[key]);
  const nameCheck = changed('name') ? checkPersonName(draft.name, lang) : null;
  const nameError = checked && nameCheck && !nameCheck.ok ? nameCheck.reason : null;
  const phoneWrong = changed('phone') && draft.phone.trim() !== '' && normalizePhone(draft.phone) === null;

  function cancel() {
    haptic();
    reset();
    setSocial(null);
    setChecked(false);
  }

  async function submit() {
    setChecked(true);
    if (social && !socials) setSocial({ ...social, bad: true });
    if ((nameCheck && !nameCheck.ok) || phoneWrong || !socials) {
      revealFirstError(formRef.current ?? document);
      return;
    }
    const name = normalizePersonName(draft.name);
    const problem = await save(
      {
        ...(changed('name') && { name }),
        ...(changed('phone') && { phone: draft.phone.trim() || null }),
        ...(changed('grade') && draft.grade && { grade: draft.grade }),
        ...(changed('level') && { knowledgeLevel: draft.level }),
        ...(changed('bio') && { bio: draft.bio }),
        ...(changed('availability') && { availability: draft.availability }),
        ...(changed('interests') && { interests: draft.interests }),
        ...(changed('socials') && { socialLinks: socials }),
        ...(changed('color') && draft.color && { avatarColor: draft.color }),
      },
      { background: true },
    );
    if (problem) {
      toast.error(problem);
      return;
    }
    /*
      Сервер ответил «записано»: кладём правки в профиль сразу и уходим, не
      дожидаясь повторного чтения. Тихая сверка идёт в фоне и поправит то,
      что сервер привёл к своему виду (телефон, ссылки).
    */
    updateProfile({ name, ...(draft.grade ? { grade: draft.grade as Grade } : {}) });
    patchProfile({
      name,
      grade: draft.grade,
      knowledge_level: draft.level,
      bio: draft.bio,
      availability: draft.availability || null,
      interests: draft.interests,
      social_links: socials,
      avatar_color: draft.color,
    });
    finish();
    setLeaving(true);
    toast(t.saved);
    startNav('/profile');
    router.push('/profile');
  }

  const saveButton = (className: string) => (
    <Button size="lg" className={className} disabled={(!dirty && !typing) || leaving} loading={busy || leaving} onClick={() => void submit()}>
      {t.save}
    </Button>
  );
  const grades: number[] = draft.grade && !GRADES.includes(draft.grade as Grade) ? [draft.grade, ...GRADES] : GRADES;

  return (
    <div className={PAGE}>
      <BackLink href="/profile">{t.back}</BackLink>
      <PageHeader title={t.title} className="mt-1" />
      {restored && dirty && (
        <div className="mt-5">
          <DraftNote text={t.restored} action={t.restoredUndo} onReset={cancel} />
        </div>
      )}

      <div ref={formRef} className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
        <div className="min-w-0 space-y-4">
          <PhotoSection profile={profile} photo={photo} name={draft.name || profile.name} color={draft.color} onColor={(color) => patch({ color })} />

          <Anchor id="basics">
            <FormSection title={t.basics}>
              <TextField label={t.name} value={draft.name} onChange={(name) => patch({ name })} error={nameError} maxLength={60} autoComplete="name" autoCapitalize="words" />
              {isStudent && (
                <FieldShell id="grade" group label={t.grade}>
                  <div className={`grid gap-1.5 ${grades.length > 6 ? 'grid-cols-7' : 'grid-cols-6'}`}>
                    {grades.map((grade) => {
                      const on = draft.grade === grade;
                      return (
                        <button
                          key={grade}
                          type="button"
                          aria-pressed={on}
                          aria-label={t.gradeOf(grade)}
                          onClick={() => {
                            haptic();
                            patch({ grade });
                          }}
                          className={`h-12 rounded-[14px] text-base font-bold outline-none [--press:.9] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                            on ? 'bg-marker text-on-marker' : 'bg-surface-2 text-ink-2 hover:bg-line hover:text-ink'
                          }`}
                        >
                          {grade}
                        </button>
                      );
                    })}
                  </div>
                </FieldShell>
              )}
              {isStudent && (
                <Choices<string>
                  label={t.level}
                  value={draft.level ?? ''}
                  // Нажали на выбранный ещё раз: уровень снова не указан.
                  onChange={(level) => patch({ level: level === draft.level ? null : (level as KnowledgeLevel) })}
                  options={KNOWLEDGE_LEVELS.map((item, index) => {
                    const text = knowledgeLevelText(item.id, lang)!;
                    return { value: item.id, label: text.title, text: text.hint, mark: <LevelBars level={index + 1} /> };
                  })}
                />
              )}
              {/* Взрослым рассказ и соцсети не нужны. Заполненные раньше остаются, чтобы их можно было убрать. */}
              {(isStudent || profile.bio) && (
                <TextArea label={t.bio} value={draft.bio} onChange={(bio) => patch({ bio })} maxLength={BIO_MAX} rows={4} placeholder={isStudent ? t.bioPlaceholder : undefined} />
              )}
              {isStudent && (
                <TextField label={t.availability} value={draft.availability} onChange={(availability) => patch({ availability })} maxLength={200} placeholder={t.availabilityPlaceholder} hint={t.availabilityHint} />
              )}
            </FormSection>
          </Anchor>

          {(isStudent || isTeacher) && (
            <Anchor id="interests">
              <FormSection title={isTeacher ? t.adult.subjects : t.interests} hint={isTeacher ? t.adult.subjectsHint : t.interestsHint}>
                <InterestPicker value={draft.interests} onChange={(interests) => patch({ interests })} lang={lang} own={isStudent} />
              </FormSection>
            </Anchor>
          )}

          <Anchor id="contacts">
            <FormSection title={t.contacts}>
              <TextField
                label={t.phone}
                hint={isStudent ? t.phoneHint : t.adult.phoneHint}
                error={checked && phoneWrong ? t.phoneBad : null}
                icon="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={draft.phone}
                onChange={(phone) => patch({ phone })}
                placeholder="+7 700 000 00 00"
              />
              {(isStudent || before.socials.length > 0) && (
                <FieldShell id="socials" group label={t.socials}>
                  <SocialLinksEditor links={draft.socials} onChange={(next) => patch({ socials: next })} edit={social} onEdit={setSocial} />
                </FieldShell>
              )}
            </FormSection>
          </Anchor>

          <Link
            href="/settings/privacy"
            data-press
            className="flex min-h-[76px] items-center gap-4 rounded-[28px] bg-surface p-4 outline-none [--press:.985] focus-visible:ring-2 focus-visible:ring-brand sm:px-7"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-surface-2 text-ink">
              <Icon name="shield" size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-extrabold leading-snug tracking-[-0.01em] text-ink">{t.privacy}</span>
              <span className="block text-[15px] leading-snug text-ink-3">{isStudent ? t.privacyHint : t.adult.privacyHint}</span>
            </span>
            <Icon name="chevron-right" size={19} className="shrink-0 text-ink-3" />
          </Link>
        </div>

        <aside className="sticky top-[92px] hidden lg:block">
          <section aria-label={t.preview} className="relative isolate overflow-hidden rounded-[28px] p-6 text-white">
            <CityBackdrop />
            <p className="text-sm font-semibold text-white/85">{t.preview}</p>
            <Avatar name={draft.name} colorId={draft.color} photoUrl={photo} size={72} className="mt-4 ring-4 ring-white/25" />
            <p className="mt-4 text-balance text-[28px] font-extrabold leading-[1.06] tracking-[-0.03em] [overflow-wrap:anywhere]">{draft.name}</p>
            <p className="mt-1.5 text-sm font-medium text-white/88">
              {[ROLE_LABELS[profile.role]?.[lang], isStudent && draft.grade ? t.gradeOf(draft.grade) : null].filter(Boolean).join(' · ')}
            </p>
            {draft.interests.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {draft.interests.slice(0, 4).map((id) => (
                  <HeroTag key={id}>{interestLabel(id, lang)}</HeroTag>
                ))}
                {draft.interests.length > 4 && <HeroTag>{`+${draft.interests.length - 4}`}</HeroTag>}
              </div>
            )}
            {draft.bio && <p className="mt-4 line-clamp-4 text-pretty text-[15px] leading-snug text-white/90 [overflow-wrap:anywhere]">{draft.bio}</p>}
          </section>
          {isStudent && (
            <p className="mt-3 flex gap-2.5 px-2 text-sm leading-snug text-ink-3">
              <Icon name="lock" size={16} className="mt-px shrink-0" />
              {t.hidden}
            </p>
          )}
          <div className="mt-5 flex gap-2">
            {saveButton('flex-1')}
            {(dirty || typing) && !leaving && <IconButton icon="undo" tone="surface" size={52} label={t.undo} data-tip-align="end" onClick={cancel} className="aj-pop" />}
          </div>
        </aside>
      </div>

      <ActionBar>
        {(dirty || typing) && !leaving && <IconButton icon="undo" tone="soft" size={52} label={t.undo} tip={false} onClick={cancel} className="aj-pop" />}
        {saveButton('flex-1')}
      </ActionBar>
    </div>
  );
}

/** Место, куда ведут ссылки «Изменить» из профиля. */
function Anchor({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <div id={id} className="rounded-[28px]">
      {children}
    </div>
  );
}

/** Столбики уровня: чем больше закрашено, тем увереннее. */
function LevelBars({ level }: { level: number }) {
  return (
    <span aria-hidden className="flex h-[21px] items-end gap-[3px]">
      {[1, 2, 3, 4].map((bar) => (
        <span key={bar} className={`w-[5px] rounded-full bg-current ${bar <= level ? '' : 'opacity-25'}`} style={{ height: 6 + bar * 3.75 }} />
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Фото                                                               */
/* ------------------------------------------------------------------ */

function PhotoSection({
  profile,
  photo,
  name,
  color,
  onColor,
}: {
  profile: SchoolProfile;
  photo: string | null;
  name: string;
  color: string | null;
  onColor: (color: string) => void;
}) {
  const { state, updateProfile } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const { save } = useProfileSave();
  const inputRef = useRef<HTMLInputElement>(null);
  // Пока файл едет, показываем его прямо с устройства.
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = preview ?? photo;
  const picked = avatarBackground(color, name);

  /** Прежний файл лежит в открытом бакете: убранное фото не должно открываться по старой ссылке. */
  function forget(path: string | null | undefined) {
    if (!path) return;
    void createClient()
      .storage.from('avatars')
      .remove([path])
      .then(({ error: problem }) => problem && console.error('avatars remove', problem.message));
  }

  async function choose(file: File) {
    setError(null);
    setBusy(true);
    const ready = await preparePhoto(file, { longSide: AVATAR_SIDE });
    if (typeof ready === 'string') {
      setError(t.photoProblem[ready]);
      setBusy(false);
      return;
    }
    const local = URL.createObjectURL(ready);
    setPreview(local);
    const previous = profile.avatar_photo_path;
    const storage = createClient().storage.from('avatars');
    const path = `${profile.id}/${Date.now()}.${ready.type === 'image/png' ? 'png' : ready.type === 'image/webp' ? 'webp' : 'jpg'}`;
    const { error: uploadError } = await storage.upload(path, ready, { contentType: ready.type });
    if (uploadError) console.error('avatars upload', uploadError.message);
    const problem = uploadError ? t.photoFail : await save({ avatarPhotoPath: path });
    if (problem) {
      setError(problem);
      setPreview(null);
      if (!uploadError) forget(path);
    } else {
      updateProfile({ avatarPhotoPath: path, avatarPhotoUrl: storage.getPublicUrl(path).data.publicUrl });
      forget(previous);
      toast(t.photoDone, { icon: 'camera' });
    }
    setBusy(false);
  }

  async function remove() {
    haptic();
    setBusy(true);
    const previous = profile.avatar_photo_path;
    const problem = await save({ avatarPhotoPath: null });
    setBusy(false);
    if (problem) {
      toast.error(problem);
      return;
    }
    setPreview(null);
    updateProfile({ avatarPhotoPath: null, avatarPhotoUrl: null });
    forget(previous);
    toast(t.photoGone, { icon: 'trash' });
  }

  return (
    <Anchor id="photo">
      <FormSection title={t.photo}>
        <div className="flex items-center gap-4 sm:gap-6">
          <button
            type="button"
            aria-label={shown ? t.replace : t.upload}
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="relative shrink-0 rounded-full outline-none [--press:.96] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-4 focus-visible:ring-offset-surface"
          >
            <Avatar name={name} colorId={color} photoUrl={shown} size={96} className={`transition-opacity ${busy ? 'opacity-55' : ''}`} />
            <span className="absolute -bottom-0.5 -right-0.5 grid h-9 w-9 place-items-center rounded-full bg-marker text-on-marker ring-4 ring-surface">
              <Icon name="camera" size={18} />
            </span>
          </button>
          <div className="min-w-0">
            <p className="text-pretty text-[15px] leading-snug text-ink-2">{t.photoHint}</p>
            <div className="mt-3 flex flex-wrap items-center gap-1">
              <Button variant="soft" loading={busy} onClick={() => inputRef.current?.click()}>
                {shown ? t.replace : t.upload}
              </Button>
              {shown && !busy && <IconButton icon="trash" tone="danger" label={t.removePhoto} onClick={() => void remove()} />}
            </div>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept={PHOTO_TYPES.join(',')}
            tabIndex={-1}
            aria-hidden
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void choose(file);
            }}
          />
        </div>
        {error && (
          <p role="alert" className="aj-rise !mt-4 flex items-start gap-1.5 text-sm font-semibold leading-snug text-hot">
            <Icon name="alert" size={16} className="mt-px shrink-0" />
            {error}
          </p>
        )}
        {!shown && (
          <FieldShell id="avatar-color" group="radiogroup" label={t.colors}>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {AVATAR_COLORS.map((item) => {
                const on = item.value === picked;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={item.title[lang]}
                    onClick={() => {
                      haptic();
                      onColor(item.id);
                    }}
                    className={`grid h-12 place-items-center rounded-[14px] text-[15px] font-bold text-white outline-none [--press:.92] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                      on ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                    }`}
                    style={{ background: item.value }}
                  >
                    {on ? <Icon name="check" size={20} strokeWidth={2.6} className="aj-draw" /> : avatarInitials(name)}
                  </button>
                );
              })}
            </div>
          </FieldShell>
        )}
      </FormSection>
    </Anchor>
  );
}

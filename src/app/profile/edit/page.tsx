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

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStore } from '@/components/StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { createClient } from '@/lib/supabase/client';
import { AVATAR_COLORS } from '@/lib/avatar';
import { INTERESTS, normalizePhone } from '@/lib/profileFields';
import { parseSocialLinks, type SocialLink } from '@/lib/social';
import { checkPersonName } from '@/lib/personName';
import { ROLE_LABELS } from '@/lib/roles';
import { GRADES, type Grade } from '@/lib/types';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { SocialLinks } from '@/components/SocialLinks';
import { COVER_TYPES, coverError } from '@/components/ImageField';
import { COVERS, coverFor, type CoverStyle } from '@/components/profile/covers';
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
  coverStyle?: CoverStyle;
}

const card = 'rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:p-5';
const label = 'mb-1.5 block text-sm font-semibold text-ink-900';
const input =
  'h-11 w-full rounded-[var(--radius-control)] border border-line-2 bg-raised px-3.5 text-[15px] text-ink-900 outline-none placeholder:text-ink-3 focus:border-brand focus:ring-2 focus:ring-brand/20';

export default function EditProfilePage() {
  const router = useRouter();
  const { state, updateProfile } = useStore();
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
  const name = draft.name ?? profile.name;
  const grade = (draft.grade ?? profile.grade ?? null) as Grade | null;
  const interests = draft.interests ?? profile.interests ?? [];
  const bio = draft.bio ?? profile.bio ?? '';
  const phone = draft.phone ?? profile.phone ?? '';
  const socials = draft.socialLinks ?? parseSocialLinks(profile.social_links);
  const color = draft.avatarColor ?? profile.avatar_color;
  const cover = draft.coverStyle ?? (profile.cover_style as CoverStyle | null) ?? 'indigo';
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
        setPhoneError('Проверь номер: нужно от 10 до 15 цифр.');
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
    if (draft.coverStyle !== undefined) remote.coverStyle = draft.coverStyle;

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
        ...(draft.coverStyle !== undefined ? { cover_style: draft.coverStyle } : {}),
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
        setPhotoError('Не удалось загрузить фото. Попробуй ещё раз.');
        updateProfile({ avatarPhotoUrl: null });
      }
      setPhotoBusy(false);
    };
    reader.onerror = () => {
      setPhotoBusy(false);
      setPhotoError('Не удалось прочитать файл изображения.');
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
        className="inline-flex h-11 items-center justify-center rounded-[var(--radius-control)] border border-line-2 bg-raised px-4 text-sm font-semibold text-ink"
      >
        Отмена
      </Link>
      <button
        type="button"
        onClick={() => void submit()}
        disabled={!dirty || busy || leaving}
        aria-busy={busy || leaving}
        data-press
        className={`inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-600 sm:flex-none ${busy || leaving ? '' : 'disabled:opacity-50'}`}
      >
        {busy || leaving ? <RingSpinner size={16} /> : <Icon name="check" size={16} />}
        {busy || leaving ? 'Сохраняем…' : 'Сохранить'}
      </button>
    </>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 pb-28 pt-5 sm:px-6 lg:pb-10 lg:pt-8">
      <header className="flex items-center gap-3">
        <Link
          href="/profile"
          aria-label="Назад в профиль"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-2 hover:text-ink-900"
        >
          <Icon name="arrow-left" size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-ink-3">Профиль / Редактирование</p>
          <h1 className="truncate text-xl font-bold tracking-[-0.01em] text-ink-900 sm:text-2xl">Редактирование профиля</h1>
        </div>
        <div className="hidden items-center gap-3 lg:flex">
          {dirty && (
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-3">
              <Icon name="info" size={14} />
              Есть несохранённые изменения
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
          <section className={card}>
            <h2 className="text-base font-semibold text-ink-900">Фото профиля</h2>
            <p className="mt-0.5 text-sm text-ink-3">Нет фото? Выбери цвет — аватар с инициалами тоже выглядит живым.</p>
            <div className="mt-4 flex items-center gap-4">
              <Avatar name={name} colorId={color} photoUrl={photo} size={80} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] bg-brand px-3.5 text-sm font-semibold text-on-brand">
                    <Icon name="camera" size={16} />
                    {photoBusy ? 'Загрузка…' : 'Загрузить фото'}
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
                      Убрать фото
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-ink-3">JPG, PNG или WebP, до 4 МБ. Лицо крупно — так видно в списках.</p>
                {photoError && <p className="mt-1 text-xs text-hot">{photoError}</p>}
              </div>
            </div>
            <p className="mt-5 text-center text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">Инициалы на цвете</p>
            <div className="mt-2.5 flex flex-wrap justify-center gap-2.5">
              {AVATAR_COLORS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.title}
                  aria-label={item.title}
                  aria-pressed={color === item.id}
                  onClick={() => patch({ avatarColor: item.id })}
                  className={`h-8 w-8 rounded-full transition-transform hover:scale-110 ${
                    color === item.id ? 'ring-2 ring-brand ring-offset-2 ring-offset-[var(--surface)]' : ''
                  }`}
                  style={{ background: item.value }}
                />
              ))}
            </div>
          </section>

          {/* --- Обложка --- */}
          <section className={card}>
            <h2 className="text-base font-semibold text-ink-900">Обложка</h2>
            <p className="mt-0.5 text-sm text-ink-3">Полоса над аватаром на странице профиля.</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {COVERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={cover === item.id}
                  onClick={() => patch({ coverStyle: item.id })}
                  className={`relative h-16 overflow-hidden rounded-xl text-left ${
                    cover === item.id ? 'ring-2 ring-brand ring-offset-2 ring-offset-[var(--surface)]' : ''
                  }`}
                  style={{ background: item.background }}
                >
                  <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/35 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                    {item.title.ru}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* --- Основное --- */}
          <section className={`${card} space-y-4`}>
            <h2 className="text-base font-semibold text-ink-900">Основное</h2>
            <div>
              <label htmlFor="name" className={label}>
                Имя и фамилия
              </label>
              <input id="name" value={name} maxLength={60} onChange={(event) => patch({ name: event.target.value })} className={input} />
            </div>

            {isStudent && (
              <div>
                <p className={label}>Класс</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {GRADES.map((item) => (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={grade === item}
                      onClick={() => patch({ grade: item })}
                      className={`h-10 rounded-[10px] border text-sm font-semibold tabular-nums transition-colors ${
                        grade === item ? 'border-brand bg-brand-soft text-brand-ink' : 'border-line-2 bg-raised text-ink-2 hover:text-ink-900'
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {showAbout && (
              <div>
                <p className={label}>
                  Интересы <span className="font-normal text-ink-3">— по ним подбираем события, выбрано {interests.length}</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {INTERESTS.map((item) => {
                    const on = interests.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => patch({ interests: on ? interests.filter((id) => id !== item.id) : [...interests, item.id] })}
                        className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors ${
                          on ? 'border-brand bg-brand-soft text-brand-ink' : 'border-line-2 bg-raised text-ink-2 hover:text-ink-900'
                        }`}
                      >
                        {item.title}
                        {on && <Icon name="check" size={12} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {showAbout && (
              <div>
                <label htmlFor="bio" className={`${label} flex justify-between`}>
                  О себе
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
                  placeholder="Например: готовлюсь к олимпиаде по математике и собираю робота. Ищу команду на хакатон."
                  className={`${input} h-auto py-2.5 leading-relaxed`}
                />
              </div>
            )}
          </section>

          {/* --- Контакты --- */}
          <section id="contacts" className={`${card} scroll-mt-6 space-y-4`}>
            <div>
              <h2 className="text-base font-semibold text-ink-900">Контакты и соцсети</h2>
              <p className="mt-0.5 text-sm text-ink-3">Одна ссылка на сеть. Телефон видишь только ты и модераторы.</p>
            </div>
            <div>
              <label htmlFor="phone" className={label}>
                Телефон
              </label>
              <input
                id="phone"
                type="tel"
                value={phone}
                onChange={(event) => patch({ phone: event.target.value })}
                placeholder="+7 700 000 00 00"
                className={input}
              />
              {phoneError && <p className="mt-1 text-xs text-hot">{phoneError}</p>}
            </div>
            <SocialLinks links={socials} editable onChange={(next) => patch({ socialLinks: next })} />
          </section>
        </div>

        {/* --- Предпросмотр --- */}
        <aside className="sticky top-6 hidden space-y-3 lg:block">
          <section className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
            <p className="flex items-center justify-between px-4 py-2.5 text-sm font-semibold text-ink-900">
              Так увидят другие
              <span className="inline-flex items-center gap-1 text-[11px] font-normal text-ink-3">
                <Icon name="eye" size={12} />
                предпросмотр
              </span>
            </p>
            <div className="h-20" style={{ background: coverFor(cover) }} />
            <div className="px-4 pb-4">
              <div className="-mt-8">
                <Avatar name={name} colorId={color} photoUrl={photo} size={60} className="ring-4 ring-[var(--surface)]" />
              </div>
              <p className="mt-1.5 truncate font-semibold text-ink-900">{name}</p>
              <p className="text-xs text-ink-3">
                {[ROLE_LABELS[role]?.ru, isStudent && grade ? `${grade} класс` : null].filter(Boolean).join(' · ')}
              </p>
              {interests.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {interests.slice(0, 2).map((id) => (
                    <span key={id} className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-ink-2">
                      {INTERESTS.find((item) => item.id === id)?.title}
                    </span>
                  ))}
                  {interests.length > 2 && <span className="text-[11px] text-ink-3">+{interests.length - 2}</span>}
                </div>
              )}
            </div>
          </section>
          <p className="flex gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-3 text-xs text-ink-3">
            <Icon name="lock" size={14} className="mt-px shrink-0" />
            Телефон и код для родителей другие не видят.
          </p>
        </aside>
      </div>

      {/* Телефон: действия под пальцем. */}
      <div className="fixed inset-x-0 bottom-0 z-[65] flex gap-2 border-t border-line bg-surface/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl lg:hidden">
        {actions}
      </div>
    </div>
  );
}

'use client';

/**
 * Профиль — витрина, а не форма.
 *
 * Раньше здесь была одна длинная страница со вкладками «Профиль»,
 * «Родителям» и «Настройки», где просмотр и правка шли вперемешку. По
 * макету они разведены: здесь — обложка, аватар, три личные цифры, события
 * по статусам, «О себе», интересы и соцсети; правка — /profile/edit,
 * настройки — /settings по разделам.
 *
 * Старые адреса (?tab=settings, ?tab=family) ведут в нужный раздел настроек:
 * на них ссылаются письма, которые уже ушли.
 */

import Link from 'next/link';
import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CenterProfile } from '@/components/CenterProfile';
import { useStore } from '@/components/StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { usePublishedEvents, useSavedEvents, type SaveStatus } from '@/lib/supabase/events';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { ROLE_LABELS } from '@/lib/roles';
import { INTERESTS } from '@/lib/profileFields';
import { parseSocialLinks, platformMeta, shortenUrl } from '@/lib/social';
import type { SchoolEvent } from '@/lib/events';
import { Avatar } from '@/components/Avatar';
import { Icon, type IconName } from '@/components/Icon';
import { EventCard } from '@/components/EventCard';
import { ParentLinkCard } from '@/components/ParentLinkCard';
import { coverFor } from '@/components/profile/covers';
import { Skeleton } from '@/components/ui';

const STEPS: { id: SaveStatus; label: string; stat: string; icon: IconName; tone: string; box: string }[] = [
  { id: 'saved', label: 'В планах', stat: 'в планах', icon: 'star', tone: 'text-brand-ink', box: 'bg-surface' },
  { id: 'applied', label: 'Заявка подана', stat: 'заявки поданы', icon: 'check', tone: 'text-ok', box: 'bg-surface' },
  { id: 'participated', label: 'Участие', stat: 'участие', icon: 'trophy', tone: 'text-gold-ink', box: 'bg-gold-soft' },
];

function ProfileView() {
  const router = useRouter();
  const tab = useSearchParams().get('tab');
  const { state } = useStore();
  const lang = state.language;
  const { profile, loading } = useSchoolAuth();
  const events = usePublishedEvents();
  const { ids: savedIds, statuses, toggle } = useSavedEvents();

  // Старые ссылки из писем и закладок — в нужный раздел настроек.
  useEffect(() => {
    if (tab === 'settings') router.replace('/settings');
    else if (tab === 'family') router.replace('/settings/family');
  }, [tab, router]);

  if (loading || !profile) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-52 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (profile.role === 'center') return <CenterProfile />;

  const role = profile.role;
  const isParent = role === 'parent';
  const photo = state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile.avatar_photo_path);
  const subtitle = [ROLE_LABELS[role]?.[lang], role === 'student' && profile.grade ? `${profile.grade} класс` : null]
    .filter(Boolean)
    .join(' · ');
  const interests = (profile.interests ?? [])
    .map((id) => INTERESTS.find((item) => item.id === id)?.title)
    .filter(Boolean) as string[];
  const socials = parseSocialLinks(profile.social_links);

  const saved = (events ?? []).filter((event) => savedIds?.has(event.id));
  const statusOf = (event: SchoolEvent): SaveStatus => statuses?.get(event.id) ?? 'saved';
  const groups = STEPS.map((step) => ({
    ...step,
    list: saved
      .filter((event) => statusOf(event) === step.id)
      .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline)),
  }));

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
      {/* --- Обложка, аватар, имя --- */}
      <section className="overflow-hidden rounded-[22px] border border-line bg-surface">
        <div className="relative h-28 overflow-hidden sm:h-40" style={{ background: coverFor(profile.cover_style) }}>
          <span aria-hidden className="absolute -top-10 right-[18%] h-[180%] w-24 rotate-[20deg] rounded-full bg-white/[0.08]" />
        </div>
        <div className="flex flex-col gap-3 px-4 pb-4 sm:flex-row sm:items-end sm:gap-4 sm:px-6 sm:pb-5">
          <div className="relative z-10 -mt-12 shrink-0 sm:-mt-14">
            <Avatar
              name={profile.name}
              colorId={profile.avatar_color}
              photoUrl={photo}
              size={96}
              className="ring-4 ring-[var(--surface)]"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-bold tracking-[-0.02em] text-ink-900 sm:text-[28px]">{profile.name}</h1>
            <p className="text-sm text-ink-3">{subtitle}</p>
          </div>
          <Link
            href="/profile/edit"
            className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-[var(--radius-control)] bg-brand px-4 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-600 sm:self-auto"
          >
            <Icon name="pencil" size={15} />
            Редактировать профиль
          </Link>
        </div>
      </section>

      <div className="mt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-5">
        <div className="min-w-0 space-y-6">
          {!isParent && (
            <div className="grid grid-cols-3 gap-2.5">
              {groups.map((group) => (
                <div key={group.id} className={`rounded-[var(--radius-card)] border border-line p-3 sm:p-4 ${group.box}`}>
                  <div className="flex items-start justify-between">
                    <span className={`font-display text-[28px] font-semibold leading-none tabular-nums ${group.tone}`}>
                      {events === null ? '–' : group.list.length}
                    </span>
                    <Icon name={group.icon} size={17} className={`hidden sm:block ${group.tone}`} />
                  </div>
                  <p className="mt-1.5 text-xs text-ink-2 sm:text-sm">{group.stat}</p>
                </div>
              ))}
            </div>
          )}

          {!isParent && (
            <section>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-lg font-semibold text-ink-900">Мои события</h2>
                <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
                  Мой путь
                  <Icon name="arrow-right" size={14} />
                </Link>
              </div>
              {events === null ? (
                <Skeleton className="h-32 w-full" />
              ) : saved.length === 0 ? (
                <div className="rounded-[var(--radius-card)] border border-dashed border-line-2 px-5 py-6 text-sm text-ink-3">
                  Сохраняй олимпиады и конкурсы из афиши звёздочкой — они появятся здесь по статусам.{' '}
                  <Link href="/events" className="font-semibold text-brand-ink hover:underline">
                    Открыть афишу
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {groups
                    .filter((group) => group.list.length > 0)
                    .map((group) => (
                      <div key={group.id}>
                        <p className={`mb-2 flex items-center gap-1.5 text-xs font-semibold ${group.tone}`}>
                          <Icon name={group.icon} size={13} />
                          {group.label}
                          <span className="text-ink-3">{group.list.length}</span>
                        </p>
                        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                          {group.list.map((event) => (
                            <EventCard
                              key={event.id}
                              event={event}
                              lang={lang}
                              variant="row"
                              saved={savedIds ? savedIds.has(event.id) : null}
                              onToggleSave={() => void toggle(event.id)}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </section>
          )}

          {isParent && (
            <Link
              href="/family"
              className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 hover:border-line-2"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
                <Icon name="users" size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink-900">Дети</span>
                <span className="block text-sm text-ink-3">Сохранённые события детей и сроки регистрации</span>
              </span>
              <Icon name="chevron-right" size={18} className="text-ink-3" />
            </Link>
          )}

          {profile.bio && !isParent && (
            <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
              <h2 className="text-[15px] font-semibold text-ink-900">О себе</h2>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-2 [overflow-wrap:anywhere]">{profile.bio}</p>
            </section>
          )}
        </div>

        <aside className="mt-6 space-y-4 lg:mt-0">
          {interests.length > 0 && (
            <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
              <h2 className="text-[15px] font-semibold text-ink-900">Интересы</h2>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {interests.map((title) => (
                  <span key={title} className="rounded-lg bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink-2">
                    {title}
                  </span>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-ink-900">Где найти</h2>
              <Link href="/profile/edit#contacts" className="text-sm font-semibold text-brand-ink hover:underline">
                Изменить
              </Link>
            </div>
            {socials.length === 0 ? (
              <p className="mt-1.5 text-sm text-ink-3">Добавь Telegram или Instagram — так проще собрать команду на хакатон.</p>
            ) : (
              <ul className="mt-2.5 space-y-2">
                {socials.map((link) => {
                  const meta = platformMeta(link.platform);
                  return (
                    <li key={link.platform}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="flex items-center gap-2.5 rounded-xl border border-line p-2 hover:border-line-2"
                      >
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                          style={{ background: meta.color }}
                        >
                          <Icon name={meta.icon} size={16} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-ink-900">{meta.title}</span>
                          <span className="block truncate text-xs text-ink-3">{shortenUrl(link.url)}</span>
                        </span>
                        <Icon name="external" size={14} className="shrink-0 text-ink-3" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {role === 'student' && <ParentLinkCard compact />}

          <Link
            href="/settings"
            className="flex items-center gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-3 text-sm hover:border-line-2"
          >
            <Icon name="settings" size={17} className="text-ink-3" />
            <span className="flex-1 font-semibold text-ink-900">Настройки</span>
            <span className="text-xs text-ink-3">уведомления, тема, пароль</span>
          </Link>
        </aside>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6">
          <Skeleton className="h-52 w-full" />
        </div>
      }
    >
      <ProfileView />
    </Suspense>
  );
}

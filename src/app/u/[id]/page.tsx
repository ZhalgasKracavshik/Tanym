'use client';

/**
 * Профиль другого ученика.
 *
 * Не-другу — минимум (имя, класс, аватар, интересы) и «Общее с тобой»:
 * общие интересы и общие друзья. События, «О себе» и соцсети — только
 * друзьям, и на их месте честная плашка «События видят только друзья».
 * Что отдать, решает база (student_card), а не эта страница.
 */

import Link from 'next/link';
import { Suspense, use, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { usePublishedEvents, useSavedEvents } from '@/lib/supabase/events';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import {
  friendRemove,
  loadStudentCard,
  mutualFriends,
  useFriendsSaves,
  type Relation,
  type StudentCard,
} from '@/lib/supabase/friends';
import { INTERESTS } from '@/lib/profileFields';
import { parseSocialLinks, platformMeta, shortenUrl } from '@/lib/social';
import { eventStatus, type SchoolEvent } from '@/lib/events';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { EventCard } from '@/components/EventCard';
import { EmptyState, Skeleton } from '@/components/ui';
import { coverFor } from '@/components/profile/covers';
import { FriendAction } from '@/components/friends/FriendParts';

const interestTitle = (id: string) => INTERESTS.find((item) => item.id === id)?.title ?? id;
// «с ноября 2026»: месяц в родительном падеже даёт только формат с числом — число отрезаем.
const monthYear = (iso: string) =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Almaty' })
    .format(new Date(iso))
    .replace(/^\d+\s/, '')
    .replace(/\s?г\.$/, '');
const dayMonth = (iso: string) =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' }).format(new Date(iso));

export default function StudentProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // useSearchParams требует границы Suspense — иначе сборка падает на пререндере.
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-6 sm:px-6"><Skeleton className="h-52 w-full" /></div>}>
      <StudentProfile id={id} />
    </Suspense>
  );
}

function StudentProfile({ id }: { id: string }) {
  const code = useSearchParams().get('code');
  const { profile, loading } = useSchoolAuth();
  const [card, setCard] = useState<StudentCard | null | undefined>(undefined);
  const [relation, setRelation] = useState<Relation>('none');
  const [mutual, setMutual] = useState<Awaited<ReturnType<typeof mutualFriends>>>([]);
  const [refresh, setRefresh] = useState(0);
  const events = usePublishedEvents();
  const { ids: mySaved, toggle } = useSavedEvents();
  const friendSaves = useFriendsSaves(card?.events_visible ? [id] : []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadStudentCard(id, code), mutualFriends(id)]).then(([row, common]) => {
      if (cancelled) return;
      setCard(row);
      if (row) setRelation(row.relation);
      setMutual(common);
    });
    return () => {
      cancelled = true;
    };
  }, [id, code, refresh]);

  const theirEvents = useMemo(() => {
    const list: { event: SchoolEvent; status: string }[] = [];
    for (const event of events ?? []) {
      const save = friendSaves.get(event.id)?.[0];
      if (save) list.push({ event, status: save.status });
    }
    return list.sort((a, b) => a.event.registrationDeadline.localeCompare(b.event.registrationDeadline));
  }, [events, friendSaves]);

  if (loading || card === undefined) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-52 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (profile?.id === id) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState icon="user" title="Это ты" description="Так твой профиль видят другие ученики." action={<Link href="/profile" className="font-semibold text-brand-ink">Открыть свой профиль</Link>} />
      </div>
    );
  }
  if (!card) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          icon="users"
          title="Профиль недоступен"
          description="Ученик скрыт из поиска или такой страницы нет. Попроси у него ссылку-приглашение."
          action={<Link href="/friends" className="font-semibold text-brand-ink">К друзьям</Link>}
        />
      </div>
    );
  }

  const firstName = card.name.split(' ')[0];
  const isFriend = relation === 'friends';
  const sharedInterests = card.interests.filter((item) => profile?.interests?.includes(item));
  const sameEvents = theirEvents.filter(({ event }) => mySaved?.has(event.id) && ['open', 'closing-soon'].includes(eventStatus(event)));
  const socials = isFriend ? parseSocialLinks(card.social_links) : [];
  const counts = {
    saved: theirEvents.filter((item) => item.status === 'saved').length,
    applied: theirEvents.filter((item) => item.status === 'applied').length,
    participated: theirEvents.filter((item) => item.status === 'participated').length,
  };

  const common = (
    <section className="rounded-[var(--radius-card)] border-2 border-edge bg-surface p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold text-ink-900">Общее с тобой</h2>
        <span className="text-xs text-ink-3">{sharedInterests.length + sameEvents.length + mutual.length} совпадений</span>
      </div>
      {sharedInterests.length > 0 && (
        <>
          <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-3">Интересы</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {sharedInterests.map((item) => (
              <span key={item} className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-ink">
                {interestTitle(item)}
                <Icon name="check" size={11} />
              </span>
            ))}
          </div>
        </>
      )}
      {sameEvents.length > 0 && (
        <>
          <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-3">Идёте на одно событие</p>
          <ul className="mt-1.5 space-y-1.5">
            {sameEvents.slice(0, 3).map(({ event }) => (
              <li key={event.id}>
                <EventCard event={event} lang="ru" variant="row" saved={mySaved ? mySaved.has(event.id) : null} onToggleSave={() => void toggle(event.id)} />
              </li>
            ))}
          </ul>
        </>
      )}
      {mutual.length > 0 && (
        <p className="mt-3 flex items-center gap-2 text-xs text-ink-3">
          <span className="flex -space-x-2">
            {mutual.slice(0, 3).map((item) => (
              <Avatar key={item.id} name={item.name} colorId={item.avatar_color} photoUrl={avatarPhotoUrl(item.avatar_photo_path)} size={24} className="ring-2 ring-[var(--surface)]" />
            ))}
          </span>
          Общие друзья: {mutual.slice(0, 3).map((item) => item.name.split(' ')[0]).join(', ')}
          {mutual.length > 3 && ` и ещё ${mutual.length - 3}`}
        </p>
      )}
      {sharedInterests.length + sameEvents.length + mutual.length === 0 && <p className="mt-2 text-sm text-ink-3">Пока совпадений нет.</p>}
    </section>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
      <nav className="mb-4 flex items-center gap-1.5 text-sm text-ink-3">
        <Link href="/friends" className="inline-flex items-center gap-1 font-semibold text-ink-2 hover:text-ink-900">
          <Icon name="arrow-left" size={15} />
          Друзья
        </Link>
        <span aria-hidden>/</span>
        <span className="truncate">{card.name}</span>
      </nav>

      <section className="overflow-hidden rounded-[var(--radius-card)] border-2 border-edge bg-surface">
        <div className="h-28 sm:h-40" style={{ background: coverFor(card.cover_style) }} />
        <div className="flex flex-col gap-3 px-4 pb-4 sm:flex-row sm:items-end sm:gap-4 sm:px-6 sm:pb-5">
          <div className="-mt-12 shrink-0 sm:-mt-14">
            <Avatar name={card.name} colorId={card.avatar_color} photoUrl={avatarPhotoUrl(card.avatar_photo_path)} size={96} className="ring-4 ring-[var(--surface)]" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-bold tracking-[-0.02em] text-ink-900 sm:text-[28px]">{card.name}</h1>
            <p className="text-sm text-ink-3">
              {[card.grade ? `Ученик · ${card.grade} класс` : 'Ученик', `в AltynJol с ${monthYear(card.member_since)}`].join(' · ')}
              {isFriend && card.friends_since && <span className="font-semibold text-ok"> · друзья с {dayMonth(card.friends_since)}</span>}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <FriendAction
              id={card.id}
              relation={relation}
              code={code}
              size="md"
              onChange={(next) => {
                setRelation(next);
                setRefresh((value) => value + 1);
              }}
            />
            {isFriend && (
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm(`Удалить ${firstName} из друзей? Вы перестанете видеть события друг друга.`)) return;
                  if (await friendRemove(card.id)) {
                    setRelation('none');
                    setRefresh((value) => value + 1);
                  }
                }}
                className="h-10 rounded-[var(--radius-control)] px-3 text-sm font-semibold text-ink-3 hover:bg-surface-2 hover:text-hot"
              >
                Удалить
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="mt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-5">
        <div className="min-w-0 space-y-5">
          {card.events_visible ? (
            <>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  [counts.saved, 'в планах', 'text-brand-ink'],
                  [counts.applied, 'заявки поданы', 'text-ok'],
                  [counts.participated, 'участие', 'text-gold-ink'],
                ].map(([value, label, tone]) => (
                  <div key={label as string} className="rounded-[var(--radius-card)] border-2 border-edge bg-surface p-3 sm:p-4">
                    <p className={`font-display text-[26px] font-semibold leading-none ${tone}`}>{value}</p>
                    <p className="mt-1.5 text-xs text-ink-2 sm:text-sm">{label}</p>
                  </div>
                ))}
              </div>
              <section>
                <h2 className="mb-3 flex items-baseline justify-between text-lg font-semibold text-ink-900">
                  События {firstName}
                  <span className="text-xs font-normal text-ink-3">видят только друзья</span>
                </h2>
                {theirEvents.length === 0 ? (
                  <p className="text-sm text-ink-3">Пока ничего не сохранено.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {theirEvents.map(({ event }) => (
                      <EventCard key={event.id} event={event} lang="ru" variant="row" saved={mySaved ? mySaved.has(event.id) : null} onToggleSave={() => void toggle(event.id)} />
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="rounded-[var(--radius-card)] border-2 border-edge bg-surface p-6 text-center">
              <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-surface-2 text-ink-3">
                <Icon name="lock" size={18} />
              </span>
              <h2 className="mt-2 font-semibold text-ink-900">{isFriend ? `${firstName} скрыл(а) свои события` : 'События видят только друзья'}</h2>
              {!isFriend && (
                <p className="mx-auto mt-1 max-w-sm text-sm text-ink-3">
                  Добавь {firstName} в друзья — увидишь, на что он(а) идёт, и сможете подавать заявки вместе.
                </p>
              )}
            </section>
          )}

          {isFriend && card.bio && (
            <section className="rounded-[var(--radius-card)] border-2 border-edge bg-surface p-4">
              <h2 className="text-[15px] font-semibold text-ink-900">О себе</h2>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-2 [overflow-wrap:anywhere]">{card.bio}</p>
            </section>
          )}

          <div className="lg:hidden">{common}</div>
        </div>

        <aside className="mt-5 space-y-4 lg:mt-0">
          <div className="hidden lg:block">{common}</div>
          {card.interests.length > 0 && (
            <section className="rounded-[var(--radius-card)] border-2 border-edge bg-surface p-4">
              <h2 className="text-[15px] font-semibold text-ink-900">Интересы</h2>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {card.interests.map((item) => (
                  <span key={item} className="rounded-lg bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink-2">
                    {interestTitle(item)}
                  </span>
                ))}
              </div>
            </section>
          )}
          {socials.length > 0 && (
            <section className="rounded-[var(--radius-card)] border-2 border-edge bg-surface p-4">
              <h2 className="text-[15px] font-semibold text-ink-900">Где найти</h2>
              <ul className="mt-2.5 space-y-2">
                {socials.map((link) => {
                  const meta = platformMeta(link.platform);
                  return (
                    <li key={link.platform}>
                      <a href={link.url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-2.5 rounded-xl border border-line p-2 hover:border-line-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: meta.color }}>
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
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

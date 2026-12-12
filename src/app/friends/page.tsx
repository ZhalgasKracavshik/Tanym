'use client';

/**
 * «Друзья» — вместе веселее и не пропустишь дедлайн.
 *
 * Друг в AltynJol нужен не ради ленты: главное — «Тоже идёт: …», то есть
 * на какие из твоих событий собирается и он. Поэтому на карточке друга
 * общие сохранённые события подсвечены золотом, а ниже — его интересы.
 *
 * Вкладки: «Друзья», «Заявки» (входящие и отправленные), «Найти людей»
 * (поиск по имени среди учеников; без запроса — «Можешь знать»: тот же
 * класс или общие интересы). Справа — заявки, ссылка-приглашение и
 * подсказки. Дружат только ученики.
 */

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { usePublishedEvents, useSavedEvents } from '@/lib/supabase/events';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { searchStudents, useFriendsSaves, useMyFriends, type Relation, type StudentBrief } from '@/lib/supabase/friends';
import { INTERESTS } from '@/lib/profileFields';
import { eventStatus } from '@/lib/events';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { EmptyState, Skeleton } from '@/components/ui';
import { FriendAction, InviteCard, PrivacyNote } from '@/components/friends/FriendParts';

type Tab = 'friends' | 'requests' | 'search';

const interestTitle = (id: string) => INTERESTS.find((item) => item.id === id)?.title ?? id;

export default function FriendsPage() {
  const { profile, loading } = useSchoolAuth();
  const { list, reload } = useMyFriends();
  const events = usePublishedEvents();
  const { ids: mySaved } = useSavedEvents();
  const [tab, setTab] = useState<Tab>('friends');
  const [query, setQuery] = useState('');
  const [gradeOnly, setGradeOnly] = useState(true);
  const [results, setResults] = useState<StudentBrief[] | null>(null);
  const [suggestions, setSuggestions] = useState<StudentBrief[]>([]);
  const [overrides, setOverrides] = useState<Record<string, Relation>>({});
  const grade = profile?.grade ?? null;

  const friends = (list ?? []).filter((item) => item.relation === 'friends');
  const incoming = (list ?? []).filter((item) => item.relation === 'incoming');
  const outgoing = (list ?? []).filter((item) => item.relation === 'outgoing');
  const friendSaves = useFriendsSaves(friends.map((item) => item.id));

  // «Тоже идёт»: мои открытые сохранённые события, которые сохранил и друг.
  const together = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const event of events ?? []) {
      if (!mySaved?.has(event.id) || !['open', 'closing-soon'].includes(eventStatus(event))) continue;
      for (const save of friendSaves.get(event.id) ?? []) map.set(save.userId, [...(map.get(save.userId) ?? []), event.title]);
    }
    return map;
  }, [events, mySaved, friendSaves]);

  // «Можешь знать» — один раз при открытии.
  useEffect(() => {
    if (profile?.role !== 'student') return;
    let cancelled = false;
    searchStudents('', null).then((rows) => {
      if (!cancelled) setSuggestions(rows.filter((row) => row.relation === 'none').slice(0, 5));
    });
    return () => {
      cancelled = true;
    };
  }, [profile?.role]);

  // Поиск с задержкой: не на каждую букву.
  useEffect(() => {
    if (tab !== 'search' || profile?.role !== 'student') return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchStudents(query, gradeOnly ? grade : null).then((rows) => {
        if (!cancelled) setResults(rows);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [tab, query, gradeOnly, grade, profile?.role]);

  if (loading) return null;
  if (profile?.role !== 'student') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState icon="users" title="Друзья — для учеников" description="Ученики добавляют друг друга, чтобы видеть, кто идёт на ту же олимпиаду." />
      </div>
    );
  }

  const relationOf = (item: StudentBrief) => overrides[item.id] ?? item.relation;
  const changed = (id: string) => (next: Relation) => {
    setOverrides((current) => ({ ...current, [id]: next }));
    reload();
  };

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'friends', label: 'Друзья', count: friends.length },
    { id: 'requests', label: 'Заявки', count: incoming.length },
    { id: 'search', label: 'Найти людей' },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sm text-ink-3">Вместе веселее и не пропустишь дедлайн</p>
          <h1 className="mt-0.5 text-[28px] font-bold tracking-[-0.02em] text-ink-900 sm:text-[32px]">Друзья</h1>
        </div>
        <a
          href="#invite"
          className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] bg-brand px-3 text-sm font-semibold text-on-brand sm:px-4"
        >
          <Icon name="link" size={16} />
          <span className="hidden sm:inline">Позвать друга</span>
          <span className="sm:hidden">Позвать</span>
        </a>
      </header>

      <div className="mt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-5">
        <div className="min-w-0">
          <div className="flex rounded-[12px] bg-surface-2 p-1" role="tablist">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[9px] text-sm font-semibold ${
                  tab === item.id ? 'bg-raised text-ink-900 shadow-[var(--shadow-1)]' : 'text-ink-3'
                }`}
              >
                {item.label}
                {item.count !== undefined && item.count > 0 && (
                  <span
                    className={`rounded-full px-1.5 text-[11px] ${
                      item.id === 'requests' ? 'bg-gold text-[#2a1e04]' : 'text-ink-3'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {tab === 'friends' && incoming.length > 0 && (
            <button
              type="button"
              onClick={() => setTab('requests')}
              className="mt-3 flex w-full items-center justify-between rounded-[var(--radius-control)] bg-gold-soft px-3.5 py-2.5 text-sm font-semibold text-gold-ink lg:hidden"
            >
              <span className="flex items-center gap-2">
                <Icon name="inbox" size={16} />
                Новые заявки: {incoming.length}
              </span>
              Открыть
            </button>
          )}

          <div className="mt-4">
            {list === null ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Skeleton className="h-40" />
                <Skeleton className="h-40" />
              </div>
            ) : tab === 'friends' ? (
              friends.length === 0 ? (
                <div className="rounded-[var(--radius-card)] border border-dashed border-line-2 p-8 text-center">
                  <Icon name="users" size={30} className="mx-auto text-ink-3" />
                  <p className="mt-2 font-semibold text-ink-900">Пока никого — и это нормально</p>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-ink-3">
                    Добавь одноклассников — увидите, кто идёт на ту же олимпиаду, и не пропустите дедлайн вдвоём.
                  </p>
                  <div className="mt-4 flex justify-center gap-2">
                    <a href="#invite" className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-control)] bg-brand px-4 text-sm font-semibold text-on-brand">
                      <Icon name="link" size={15} />
                      Позвать друга
                    </a>
                    <button
                      type="button"
                      onClick={() => setTab('search')}
                      className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-control)] border border-line-2 bg-raised px-4 text-sm font-semibold text-ink"
                    >
                      <Icon name="search" size={15} />
                      Найти людей
                    </button>
                  </div>
                </div>
              ) : (
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {friends.map((friend) => (
                    <li key={friend.id}>
                      <FriendCard friend={friend} together={together.get(friend.id) ?? []} />
                    </li>
                  ))}
                </ul>
              )
            ) : tab === 'requests' ? (
              <div className="space-y-5">
                <section>
                  <h2 className="mb-2 text-[15px] font-semibold text-ink-900">
                    Хотят добавить тебя <span className="font-normal text-ink-3">{incoming.length}</span>
                  </h2>
                  {incoming.length === 0 ? (
                    <p className="text-sm text-ink-3">Новых заявок нет.</p>
                  ) : (
                    <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {incoming.map((item) => (
                        <li key={item.id}>
                          <PersonRow person={item} relation={relationOf(item)} onChange={changed(item.id)} />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <section>
                  <h2 className="mb-2 text-[15px] font-semibold text-ink-900">
                    Ты отправил(а) <span className="font-normal text-ink-3">{outgoing.length}</span>
                  </h2>
                  {outgoing.length === 0 ? (
                    <p className="text-sm text-ink-3">Отправленных заявок нет.</p>
                  ) : (
                    <ul className="space-y-2">
                      {outgoing.map((item) => (
                        <li key={item.id}>
                          <PersonRow person={item} relation={relationOf(item)} onChange={changed(item.id)} />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <PrivacyNote />
              </div>
            ) : (
              <div>
                <label className="relative flex items-center">
                  <Icon name="search" size={17} className="pointer-events-none absolute left-3 text-ink-3" />
                  <input
                    type="search"
                    autoFocus
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Найти по имени"
                    aria-label="Найти по имени"
                    className="h-11 w-full rounded-[var(--radius-control)] border border-line bg-surface pl-9 pr-3 text-[15px] text-ink-900 outline-none placeholder:text-ink-3 focus:border-brand"
                  />
                </label>
                {grade && (
                  <button
                    type="button"
                    onClick={() => setGradeOnly((value) => !value)}
                    aria-pressed={gradeOnly}
                    className={`mt-2.5 inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold ${
                      gradeOnly ? 'bg-brand-soft text-brand-ink' : 'bg-surface text-ink-2 ring-1 ring-inset ring-line'
                    }`}
                  >
                    {grade} класс
                    {gradeOnly && <Icon name="check" size={12} />}
                  </button>
                )}
                <div className="mt-3">
                  {results === null ? (
                    <Skeleton className="h-32 w-full" />
                  ) : results.length === 0 ? (
                    <p className="rounded-[var(--radius-card)] border border-dashed border-line-2 p-5 text-sm text-ink-3">
                      {query.trim().length >= 2 ? 'Никого не нашли. Проверь имя или позови по ссылке.' : 'Начни вводить имя — от двух букв.'}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {results.map((item) => (
                        <li key={item.id}>
                          <PersonRow person={item} relation={relationOf(item)} onChange={changed(item.id)} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <p className="mt-3 text-xs text-ink-3">Ищем только среди учеников. Те, кто скрыл профиль из поиска, здесь не показываются.</p>
              </div>
            )}
          </div>
        </div>

        <aside className="mt-6 space-y-4 lg:mt-0">
          {incoming.length > 0 && (
            <section className="hidden rounded-[var(--radius-card)] bg-gold-soft p-4 lg:block">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-gold-ink">
                <Icon name="inbox" size={15} />
                Новые заявки: {incoming.length}
              </h2>
              <ul className="mt-2.5 space-y-2">
                {incoming.slice(0, 3).map((item) => (
                  <li key={item.id} className="flex items-center gap-2">
                    <Avatar name={item.name} colorId={item.avatar_color} photoUrl={avatarPhotoUrl(item.avatar_photo_path)} size={28} />
                    <Link href={`/u/${item.id}`} className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-900 hover:underline">
                      {item.name}
                    </Link>
                    <FriendAction id={item.id} relation={relationOf(item)} onChange={changed(item.id)} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div id="invite" className="scroll-mt-6">
            <InviteCard code={profile.friend_code} />
          </div>
          {suggestions.length > 0 && (
            <section className="rounded-[var(--radius-card)] border-2 border-edge bg-surface p-4">
              <h2 className="text-[15px] font-semibold text-ink-900">Можешь знать</h2>
              <p className="text-xs text-ink-3">Подбираем по классу и интересам</p>
              <ul className="mt-3 space-y-2.5">
                {suggestions.map((item) => (
                  <li key={item.id} className="flex items-center gap-2.5">
                    <Avatar name={item.name} colorId={item.avatar_color} photoUrl={avatarPhotoUrl(item.avatar_photo_path)} size={32} />
                    <Link href={`/u/${item.id}`} className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink-900">{item.name}</span>
                      <span className="block truncate text-xs text-ink-3">
                        {[item.grade ? `${item.grade} класс` : null, ...item.interests.slice(0, 2).map(interestTitle)].filter(Boolean).join(' · ')}
                      </span>
                    </Link>
                    <FriendAction id={item.id} relation={relationOf(item)} onChange={changed(item.id)} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="hidden lg:block">
            <PrivacyNote />
          </div>
        </aside>
      </div>
    </div>
  );
}

function FriendCard({ friend, together }: { friend: StudentBrief; together: string[] }) {
  return (
    <article className="flex h-full flex-col rounded-[var(--radius-card)] border-2 border-edge bg-surface p-4">
      <div className="flex items-center gap-3">
        <Avatar name={friend.name} colorId={friend.avatar_color} photoUrl={avatarPhotoUrl(friend.avatar_photo_path)} size={44} />
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink-900">{friend.name}</p>
          {friend.grade && <p className="text-xs text-ink-3">{friend.grade} класс</p>}
        </div>
      </div>
      {friend.interests.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {friend.interests.slice(0, 3).map((id) => (
            <span key={id} className="rounded-md bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">
              {interestTitle(id)}
            </span>
          ))}
        </div>
      )}
      {together.length > 0 && (
        <p className="mt-3 flex gap-1.5 rounded-[10px] bg-gold-soft px-2.5 py-2 text-xs font-semibold text-gold-ink">
          <Icon name="flame" size={13} className="mt-px shrink-0" />
          Тоже идёт: {together.slice(0, 2).join(' · ')}
          {together.length > 2 && ` и ещё ${together.length - 2}`}
        </p>
      )}
      <div className="mt-auto pt-3">
        <Link
          href={`/u/${friend.id}`}
          className="inline-flex h-9 items-center rounded-[10px] bg-surface-2 px-3 text-xs font-semibold text-ink-900 hover:bg-line"
        >
          Открыть профиль
        </Link>
      </div>
    </article>
  );
}

function PersonRow({ person, relation, onChange }: { person: StudentBrief; relation: Relation; onChange: (next: Relation) => void }) {
  const details = [person.grade ? `${person.grade} класс` : null, ...person.interests.slice(0, 2).map(interestTitle)].filter(Boolean).join(' · ');
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border-2 border-edge bg-surface p-3">
      <Avatar name={person.name} colorId={person.avatar_color} photoUrl={avatarPhotoUrl(person.avatar_photo_path)} size={40} />
      <Link href={`/u/${person.id}`} className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink-900">{person.name}</span>
        {details && <span className="block truncate text-xs text-ink-3">{details}</span>}
      </Link>
      <FriendAction id={person.id} relation={relation} onChange={onChange} />
    </div>
  );
}

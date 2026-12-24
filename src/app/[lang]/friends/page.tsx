'use client';

/**
 * «Друзья»: кто идёт на ту же олимпиаду.
 *
 * Друг в AltynJol нужен не ради ленты: главное — «Тоже в планах: …», то есть
 * какие из твоих событий сохранил и он. Всё на одной странице, без вкладок:
 * сверху поиск, под ним новые заявки (их решают сразу, одной кнопкой), потом
 * друзья. Рядом «Можешь знать», отправленные заявки и приглашение.
 * Дружат только ученики.
 */

import { AnimatePresence } from 'framer-motion';
import { useEffect, useMemo, useState, ViewTransition, type ReactNode, type Ref } from 'react';
import { Avatar } from '@/components/Avatar';
import { FriendButton, InviteCard, InviteSheet, PersonRow, RequestCard, useFriendText } from '@/components/friends/FriendParts';
import { Icon } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { motion } from '@/components/motion';
import { useStore } from '@/components/StoreProvider';
import { Button, ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { SearchField } from '@/components/ui/fields';
import { PageHeader } from '@/components/ui/PageHeader';
import { Chip } from '@/components/ui/Segmented';
import { dateFormat } from '@/lib/dateFormat';
import { eventStatus } from '@/lib/events';
import type { Dict } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { pluralEn, pluralRu } from '@/lib/plural';
import { interestLabel } from '@/lib/profileFields';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { usePublishedEvents, useSavedEvents } from '@/lib/supabase/events';
import { searchStudents, useFriendsRevision, useFriendsSaves, useMyFriends, type StudentBrief } from '@/lib/supabase/friends';
import { useSchoolAuth, type SchoolProfile } from '@/lib/supabase/useSchoolAuth';

const TEXT: Dict<{
  title: string;
  text: string;
  onlyStudents: string;
  onlyStudentsText: string;
  toEvents: string;
  search: string;
  grade: (n: number) => string;
  gradeOnly: (n: number) => string;
  found: (n: number) => string;
  nobody: string;
  nobodyText: string;
  requests: string;
  mine: string;
  empty: string;
  emptyText: string;
  together: string;
  more: (n: number) => string;
  showAll: (n: number) => string;
  suggestions: string;
  shared: (n: number) => string;
  outgoing: string;
  waiting: (date: string) => string;
  privacy: string;
  privacyLink: string;
}> = {
  ru: {
    title: 'Друзья',
    text: 'Видно, кто собирается на те же олимпиады. Вместе проще решиться и не пропустить срок.',
    onlyStudents: 'Друзья есть только у учеников',
    onlyStudentsText: 'Ученики добавляют друг друга, чтобы видеть, кто идёт на ту же олимпиаду.',
    toEvents: 'Открыть афишу',
    search: 'Найти ученика по имени',
    grade: (n) => `${n} класс`,
    gradeOnly: (n) => `Только ${n} класс`,
    found: (n) => (n === 0 ? 'Никого не нашли' : `Нашли: ${n}`),
    nobody: 'Никого не нашли',
    nobodyText: 'Проверь, как пишется имя. Если человек скрыт из поиска, отправь ему ссылку-приглашение.',
    requests: 'Хотят добавить тебя',
    mine: 'Мои друзья',
    empty: 'Пока никого нет',
    emptyText: 'Добавь одноклассников: увидишь, кто идёт на ту же олимпиаду, и сможете готовиться вместе.',
    together: 'Тоже в планах:',
    more: (n) => `и ещё ${n}`,
    showAll: (n) => `Показать всех: ${n}`,
    suggestions: 'Можешь знать',
    shared: (n) => `${n} ${pluralRu(n, 'общий интерес', 'общих интереса', 'общих интересов')}`,
    outgoing: 'Ждут ответа',
    waiting: (date) => `заявка от ${date}`,
    privacy: 'Не друзья видят только имя, класс и интересы. Телефон и код для родителей не видит никто.',
    privacyLink: 'Настроить, что видят друзья',
  },
  kk: {
    title: 'Достар',
    text: 'Сол олимпиадаға тағы кім баратыны көрінеді. Бірге барған оңай әрі мерзімді өткізіп алмайсың.',
    onlyStudents: 'Достар тек оқушыларда болады',
    onlyStudentsText: 'Оқушылар бір олимпиадаға кім баратынын көру үшін бірін-бірі қосады.',
    toEvents: 'Афишаны ашу',
    search: 'Оқушыны аты бойынша табу',
    grade: (n) => `${n}-сынып`,
    gradeOnly: (n) => `Тек ${n}-сынып`,
    found: (n) => (n === 0 ? 'Ешкім табылмады' : `Табылды: ${n}`),
    nobody: 'Ешкім табылмады',
    nobodyText: 'Атының жазылуын тексер. Ол іздеуден жасырын болса, шақыру сілтемесін жібер.',
    requests: 'Сені қосқысы келеді',
    mine: 'Менің достарым',
    empty: 'Әзірге ешкім жоқ',
    emptyText: 'Сыныптастарыңды қос: бір олимпиадаға кім баратынын көріп, бірге дайындаласыңдар.',
    together: 'Жоспарында бар:',
    more: (n) => `және тағы ${n}`,
    showAll: (n) => `Барлығын көрсету: ${n}`,
    suggestions: 'Танитын шығарсың',
    shared: (n) => `${n} ортақ қызығушылық`,
    outgoing: 'Жауап күтілуде',
    waiting: (date) => `өтінім: ${date}`,
    privacy: 'Дос еместер тек атыңды, сыныбыңды және қызығушылықтарыңды көреді. Телефон мен ата-анаға арналған кодты ешкім көрмейді.',
    privacyLink: 'Достар не көретінін баптау',
  },
  en: {
    title: 'Friends',
    text: 'See who is planning the same olympiads. Together it is easier to go for it and not miss a deadline.',
    onlyStudents: 'Friends are for students',
    onlyStudentsText: 'Students add each other to see who is going to the same olympiad.',
    toEvents: 'Open events',
    search: 'Find a student by name',
    grade: (n) => `Grade ${n}`,
    gradeOnly: (n) => `Grade ${n} only`,
    found: (n) => (n === 0 ? 'No one found' : `Found: ${n}`),
    nobody: 'No one found',
    nobodyText: 'Check the spelling. If they are hidden from search, send them your invite link.',
    requests: 'Want to add you',
    mine: 'My friends',
    empty: 'No one here yet',
    emptyText: 'Add your classmates to see who is going to the same olympiad and prepare together.',
    together: 'Also planning:',
    more: (n) => `and ${n} more`,
    showAll: (n) => `Show all ${n}`,
    suggestions: 'People you may know',
    shared: (n) => `${n} shared ${pluralEn(n, 'interest', 'interests')}`,
    outgoing: 'Waiting for a reply',
    waiting: (date) => `sent ${date}`,
    privacy: 'People who are not your friends see only your name, grade and interests. No one sees your phone or parent code.',
    privacyLink: 'Choose what friends can see',
  },
};

/** Сколько друзей видно сразу: дальше кнопка, чтобы остальное не уезжало вниз. */
const FIRST = 10;

export default function FriendsPage() {
  const { state } = useStore();
  const t = TEXT[state.language];
  const { profile, loading } = useSchoolAuth();

  if (!loading && profile?.role === 'student') return <Friends profile={profile} />;
  return (
    <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:py-10">
      <PageHeader title={t.title} text={loading ? t.text : undefined} className="mb-6" />
      {loading ? (
        <Tiles />
      ) : (
        <EmptyState icon="users" title={t.onlyStudents} description={t.onlyStudentsText} action={<ButtonLink href="/events">{t.toEvents}</ButtonLink>} />
      )}
    </div>
  );
}

function Tiles() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {[0, 1, 2, 3].map((item) => (
        <Skeleton key={item} className="h-[132px] rounded-[var(--radius-card)]" />
      ))}
    </div>
  );
}

function Title({ children, count }: { children: ReactNode; count?: number }) {
  return (
    <h2 className="mb-3 text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
      {children}
      {count !== undefined && count > 0 && <span className="ml-2 font-bold text-ink-3">{count}</span>}
    </h2>
  );
}

/** Строка исчезает на месте, соседние подтягиваются: видно, что изменилось. */
function Leaving({ ref, children }: { ref?: Ref<HTMLLIElement>; children: ReactNode }) {
  return (
    <motion.li ref={ref} layout exit={{ opacity: 0, scale: 0.94 }} transition={{ type: 'spring', stiffness: 420, damping: 36 }} className="min-w-0">
      {children}
    </motion.li>
  );
}

function Friends({ profile }: { profile: SchoolProfile }) {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const invite = useFriendText();
  const { list, failed, retry } = useMyFriends();
  const events = usePublishedEvents();
  const { ids: mySaved } = useSavedEvents();
  const version = useFriendsRevision();
  const [query, setQuery] = useState('');
  const [gradeOnly, setGradeOnly] = useState(false);
  const [found, setFound] = useState<{ query: string; list: StudentBrief[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [suggestions, setSuggestions] = useState<StudentBrief[] | null>(null);
  const [everyone, setEveryone] = useState(false);
  const [inviting, setInviting] = useState(false);

  const text = query.trim();
  const searching = text.length >= 2;
  const friends = useMemo(() => (list ?? []).filter((item) => item.relation === 'friends'), [list]);
  const incoming = (list ?? []).filter((item) => item.relation === 'incoming');
  const outgoing = (list ?? []).filter((item) => item.relation === 'outgoing');
  const friendSaves = useFriendsSaves(friends.map((item) => item.id));

  // «Тоже в планах»: мои открытые события, которые сохранил и друг.
  const together = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const event of events ?? []) {
      if (!mySaved?.has(event.id) || !['open', 'closing-soon'].includes(eventStatus(event))) continue;
      for (const save of friendSaves.get(event.id) ?? []) map.set(save.userId, [...(map.get(save.userId) ?? []), event.title]);
    }
    return map;
  }, [events, mySaved, friendSaves]);

  // Сначала те, с кем есть общие планы: ради них сюда и заходят.
  const ordered = useMemo(
    () => [...friends].sort((a, b) => (together.get(b.id)?.length ?? 0) - (together.get(a.id)?.length ?? 0) || a.name.localeCompare(b.name, 'ru')),
    [friends, together],
  );

  useEffect(() => {
    let cancelled = false;
    void searchStudents('', null).then((rows) => {
      // Не ответили: остаются прежние, а без них колонка обходится без подсказок.
      if (!cancelled) setSuggestions((shown) => rows?.filter((row) => row.relation === 'none').slice(0, 5) ?? shown ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [version]);

  // Поиск с задержкой: не на каждую букву.
  useEffect(() => {
    if (!searching) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void searchStudents(text, gradeOnly ? profile.grade : null).then((rows) => {
        if (!cancelled) setFound({ query: text, list: rows });
      });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searching, text, gradeOnly, profile.grade, version, attempt]);

  const about = (person: StudentBrief) =>
    [
      person.grade ? t.grade(person.grade) : null,
      person.shared ? t.shared(person.shared) : person.interests.slice(0, 2).map((id) => interestLabel(id, lang)).join(', '),
    ]
      .filter(Boolean)
      .join(' · ');
  const sentOn = (iso?: string) => (iso ? t.waiting(dateFormat(lang, { day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' }).format(new Date(iso))) : undefined);
  const openInvite = () => setInviting(true);
  const code = profile.friend_code;

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:py-10">
      <PageHeader title={t.title} text={t.text} action={code ? { label: invite.invite, icon: 'userPlus', onClick: openInvite } : undefined} />

      <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8">
        <div className="min-w-0">
          <SearchField value={query} onChange={setQuery} label={t.search} />

          {searching ? (
            <section className="mt-4" aria-busy={found?.query !== text}>
              {profile.grade && (
                <Chip selected={gradeOnly} onClick={() => setGradeOnly((value) => !value)}>
                  {t.gradeOnly(profile.grade)}
                </Chip>
              )}
              <p role="status" className="sr-only">
                {found?.query === text && found.list ? t.found(found.list.length) : ''}
              </p>
              <div className="mt-3">
                {found === null ? (
                  <Skeleton className="h-[230px] rounded-[var(--radius-card)]" />
                ) : found.list === null ? (
                  <LoadFailed
                    onRetry={() => {
                      setFound(null);
                      setAttempt((value) => value + 1);
                    }}
                  />
                ) : found.list.length === 0 ? (
                  <EmptyState
                    icon="search"
                    title={t.nobody}
                    description={t.nobodyText}
                    action={code && <Button onClick={openInvite}>{invite.invite}</Button>}
                  />
                ) : (
                  <ul className={`space-y-1 rounded-[var(--radius-card)] bg-surface p-2.5 transition-opacity duration-200 sm:p-4 ${found.query === text ? '' : 'opacity-55'}`}>
                    {found.list.map((person, index) => (
                      <li key={person.id} className="aj-rise p-1.5" style={{ '--i': Math.min(index, 8) } as React.CSSProperties}>
                        <PersonRow person={person} details={about(person)}>
                          <FriendButton person={person} relation={person.relation} />
                        </PersonRow>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ) : list === null && !failed ? (
            // Без заголовка: придут заявки, и он уехал бы вниз.
            <div className="mt-6">
              <Tiles />
            </div>
          ) : (
            <div className="mt-6 space-y-8">
              {incoming.length > 0 && (
                <section>
                  <Title count={incoming.length}>{t.requests}</Title>
                  <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <AnimatePresence initial={false} mode="popLayout">
                      {incoming.map((person) => (
                        <Leaving key={person.id}>
                          <RequestCard person={person} details={about(person)} />
                        </Leaving>
                      ))}
                    </AnimatePresence>
                  </ul>
                </section>
              )}

              <section>
                <Title count={friends.length}>{t.mine}</Title>
                {failed ? (
                  <LoadFailed onRetry={retry} />
                ) : friends.length === 0 ? (
                  <EmptyState
                    icon="users"
                    title={t.empty}
                    description={t.emptyText}
                    action={
                      code && (
                        <Button size="lg" onClick={openInvite}>
                          <Icon name="userPlus" size={20} />
                          {invite.invite}
                        </Button>
                      )
                    }
                  />
                ) : (
                  <>
                    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {(everyone ? ordered : ordered.slice(0, FIRST)).map((friend, index) => (
                        <li key={friend.id} className="aj-rise min-w-0" style={{ '--i': Math.min(index, 8) } as React.CSSProperties}>
                          <FriendTile
                            friend={friend}
                            details={[friend.grade ? t.grade(friend.grade) : null, friend.interests.slice(0, 3).map((id) => interestLabel(id, lang)).join(', ')].filter(Boolean).join(' · ')}
                            plans={together.get(friend.id) ?? []}
                          />
                        </li>
                      ))}
                    </ul>
                    {!everyone && ordered.length > FIRST && (
                      <Button variant="secondary" size="lg" className="mt-4 w-full !bg-surface" onClick={() => setEveryone(true)}>
                        {t.showAll(ordered.length)}
                      </Button>
                    )}
                  </>
                )}
              </section>
            </div>
          )}
        </div>

        {/* Колонка появляется целиком: подсказки сверху не сдвигают уже показанное. */}
        {suggestions === null || (list === null && !failed) ? (
          <Skeleton className="mt-8 h-72 rounded-[var(--radius-card)] lg:mt-0" />
        ) : (
          <aside className="mt-8 space-y-4 lg:mt-0">
            {suggestions.length > 0 && !searching && (
              <section className="rounded-[var(--radius-card)] bg-surface p-5">
                <h2 className="text-lg font-extrabold leading-tight tracking-[-0.01em] text-ink">{t.suggestions}</h2>
                <ul className="mt-3 space-y-3">
                  <AnimatePresence initial={false} mode="popLayout">
                    {suggestions.map((person) => (
                      <Leaving key={person.id}>
                        <PersonRow person={person} details={about(person)}>
                          <FriendButton compact person={person} relation={person.relation} />
                        </PersonRow>
                      </Leaving>
                    ))}
                  </AnimatePresence>
                </ul>
              </section>
            )}
            {outgoing.length > 0 && (
              <section className="rounded-[var(--radius-card)] bg-surface p-5">
                <h2 className="text-lg font-extrabold leading-tight tracking-[-0.01em] text-ink">{t.outgoing}</h2>
                <ul className="mt-3 space-y-3">
                  <AnimatePresence initial={false} mode="popLayout">
                    {outgoing.map((person) => (
                      <Leaving key={person.id}>
                        <PersonRow person={person} details={sentOn(person.since)}>
                          <FriendButton compact person={person} relation={person.relation} />
                        </PersonRow>
                      </Leaving>
                    ))}
                  </AnimatePresence>
                </ul>
              </section>
            )}
            {code && <InviteCard onOpen={openInvite} />}
            <div className="px-1 text-sm leading-snug text-ink-3">
              <p className="text-pretty">{t.privacy}</p>
              <Link href="/settings/privacy" className="tap mt-2 inline-flex items-center gap-1.5 font-bold text-brand-ink">
                <Icon name="lock" size={15} />
                {t.privacyLink}
              </Link>
            </div>
          </aside>
        )}
      </div>

      {code && <InviteSheet code={code} name={profile.name} open={inviting} onClose={() => setInviting(false)} />}
    </div>
  );
}

function FriendTile({ friend, details, plans }: { friend: StudentBrief; details: string; plans: string[] }) {
  const { state } = useStore();
  const t = TEXT[state.language];
  return (
    <article className="aj-card relative flex h-full flex-col gap-3 rounded-[var(--radius-card)] bg-surface p-4">
      <div className="flex items-center gap-3.5">
        {/* Лицо перетекает в страницу друга. */}
        <ViewTransition name={`face-${friend.id}`} share="morph" default="none">
          <Avatar name={friend.name} colorId={friend.avatar_color} photoUrl={avatarPhotoUrl(friend.avatar_photo_path)} size={56} />
        </ViewTransition>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[17px] font-bold tracking-[-0.01em] text-ink">
            <Link
              href={`/u/${friend.id}`}
              className="outline-none after:absolute after:inset-0 after:rounded-[var(--radius-card)] focus-visible:after:ring-2 focus-visible:after:ring-brand"
            >
              {friend.name}
            </Link>
          </h3>
          {details && <p className="mt-0.5 truncate text-sm text-ink-3">{details}</p>}
        </div>
        <Icon name="chevron-right" size={18} className="shrink-0 text-ink-3" />
      </div>
      {plans.length > 0 && (
        <p className="flex gap-2 rounded-[16px] bg-brand-soft px-3 py-2.5 text-[13.5px] leading-snug text-brand-ink">
          <Icon name="calendar" size={16} className="mt-px shrink-0" />
          <span className="line-clamp-2 min-w-0">
            {t.together} <b className="font-bold">{plans.slice(0, 2).join(' · ')}</b>
            {plans.length > 2 && ` ${t.more(plans.length - 2)}`}
          </span>
        </p>
      )}
    </article>
  );
}

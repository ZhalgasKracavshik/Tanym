'use client';

/**
 * Страница другого ученика.
 *
 * Не-другу видны имя, класс и интересы, другу ещё «О себе», время на
 * команду, соцсети и планы.
 * Что отдать, решает база (student_card), а не эта страница. На своём адресе
 * ученик видит предпросмотр: как страницу видят друзья и как остальные.
 */

import { useSearchParams } from 'next/navigation';
import { Suspense, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { FriendHeroAction, PersonRow } from '@/components/friends/FriendParts';
import { Icon } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { AboutCard, EventsByStatus, HERO_GLASS, HeroTag, InterestsCard, memberSince, ProfileCard, ProfileHero, SocialsCard } from '@/components/profile/ProfileParts';
import { useStore } from '@/components/StoreProvider';
import { BackLink, ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { Segmented } from '@/components/ui/Segmented';
import { dateFormat } from '@/lib/dateFormat';
import { eventStatus } from '@/lib/events';
import type { Dict } from '@/lib/i18n';
import { pluralEn, pluralRu } from '@/lib/plural';
import { parseSocialLinks } from '@/lib/social';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { usePublishedEvents, useSavedEvents, type SaveStatus } from '@/lib/supabase/events';
import { loadStudentCard, mutualFriends, useFriendsRevision, useFriendsSaves, type MutualFriend, type Relation, type StudentCard } from '@/lib/supabase/friends';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

const TEXT: Dict<{
  back: string;
  backProfile: string;
  grade: (n: number) => string;
  since: (date: string) => string;
  sameEvents: (n: number) => string;
  sameInterests: (n: number) => string;
  mutualTag: (n: number) => string;
  mutual: string;
  plans: string;
  plansEmpty: string;
  plansEmptyText: string;
  toEvents: string;
  locked: string;
  lockedText: Record<Exclude<Relation, 'friends'>, string>;
  hidden: string;
  hiddenText: string;
  gone: string;
  goneText: string;
  toFriends: string;
  onlyStudents: string;
  onlyStudentsText: string;
  home: string;
  preview: string;
  previewLabel: string;
  asFriend: string;
  asOther: string;
  previewOff: string;
  privacy: string;
  edit: string;
}> = {
  ru: {
    back: 'Друзья',
    backProfile: 'Профиль',
    grade: (n) => `${n} класс`,
    since: (date) => `друзья с ${date}`,
    sameEvents: (n) => `${n} ${pluralRu(n, 'общее событие', 'общих события', 'общих событий')}`,
    sameInterests: (n) => `${n} ${pluralRu(n, 'общий интерес', 'общих интереса', 'общих интересов')}`,
    mutualTag: (n) => `${n} ${pluralRu(n, 'общий друг', 'общих друга', 'общих друзей')}`,
    mutual: 'Общие друзья',
    plans: 'Планы',
    plansEmpty: 'Планов пока нет',
    plansEmptyText: 'Нашлась подходящая олимпиада? Отправь ссылку и предложи пойти вместе.',
    toEvents: 'Открыть афишу',
    locked: 'Планы видят только друзья',
    lockedText: {
      none: 'Добавьте друг друга, и будет видно, кто идёт на ту же олимпиаду и какой срок ближе.',
      outgoing: 'Заявка отправлена. Как только на неё ответят, здесь появятся планы.',
      incoming: 'Прими заявку, и вы увидите планы друг друга.',
    },
    hidden: 'Планы скрыты',
    hiddenText: 'Так выбрано в настройках приватности. Остальное видно как обычно.',
    gone: 'Страница недоступна',
    goneText: 'Этот ученик скрыт из поиска, или ссылка неполная. Попроси прислать ссылку-приглашение.',
    toFriends: 'К друзьям',
    onlyStudents: 'Страницы учеников видят только ученики',
    onlyStudentsText: 'Так в AltynJol защищены данные школьников.',
    home: 'На главную',
    preview: 'Так твою страницу видят',
    previewLabel: 'Чьими глазами смотреть',
    asFriend: 'Друзья',
    asOther: 'Остальные',
    previewOff: 'Поиск по имени выключен: страница откроется только у друзей и по твоей ссылке.',
    privacy: 'Настроить приватность',
    edit: 'Редактировать',
  },
  kk: {
    back: 'Достар',
    backProfile: 'Профиль',
    grade: (n) => `${n}-сынып`,
    since: (date) => `${date} күнінен бері доссыңдар`,
    sameEvents: (n) => `${n} ортақ іс-шара`,
    sameInterests: (n) => `${n} ортақ қызығушылық`,
    mutualTag: (n) => `${n} ортақ дос`,
    mutual: 'Ортақ достар',
    plans: 'Жоспарлар',
    plansEmpty: 'Әзірге жоспар жоқ',
    plansEmptyText: 'Лайықты олимпиада таптың ба? Сілтемесін жіберіп, бірге баруды ұсын.',
    toEvents: 'Афишаны ашу',
    locked: 'Жоспарларды тек достар көреді',
    lockedText: {
      none: 'Бірін-бірің қосыңдар, сонда бір олимпиадаға кім баратыны және қай мерзім жақын екені көрінеді.',
      outgoing: 'Өтінім жіберілді. Жауап келген соң осында жоспарлар шығады.',
      incoming: 'Өтінімді қабылда, сонда бір-біріңнің жоспарларыңды көресіңдер.',
    },
    hidden: 'Жоспарлар жасырылған',
    hiddenText: 'Құпиялық баптауларында осылай таңдалған. Қалғаны әдеттегідей көрінеді.',
    gone: 'Бет қолжетімсіз',
    goneText: 'Бұл оқушы іздеуден жасырылған немесе сілтеме толық емес. Шақыру сілтемесін жіберуін сұра.',
    toFriends: 'Достарға',
    onlyStudents: 'Оқушылардың бетін тек оқушылар көреді',
    onlyStudentsText: 'AltynJol оқушылардың деректерін осылай қорғайды.',
    home: 'Басты бетке',
    preview: 'Бетіңді осылай көреді',
    previewLabel: 'Кімнің көзімен қарау керек',
    asFriend: 'Достар',
    asOther: 'Басқалар',
    previewOff: 'Сен іздеуден жасырынсың: бет тек достарға және сілтемең арқылы ашылады.',
    privacy: 'Құпиялықты баптау',
    edit: 'Өңдеу',
  },
  en: {
    back: 'Friends',
    backProfile: 'Profile',
    grade: (n) => `Grade ${n}`,
    since: (date) => `friends since ${date}`,
    sameEvents: (n) => `${n} shared ${pluralEn(n, 'event', 'events')}`,
    sameInterests: (n) => `${n} shared ${pluralEn(n, 'interest', 'interests')}`,
    mutualTag: (n) => `${n} mutual ${pluralEn(n, 'friend', 'friends')}`,
    mutual: 'Mutual friends',
    plans: 'Plans',
    plansEmpty: 'No plans yet',
    plansEmptyText: 'Found a good olympiad? Send the link and suggest going together.',
    toEvents: 'Open events',
    locked: 'Only friends can see plans',
    lockedText: {
      none: 'Add each other to see who is going to the same olympiad and which deadline is closer.',
      outgoing: 'Request sent. Plans will appear here once it is accepted.',
      incoming: 'Accept the request to see each other’s plans.',
    },
    hidden: 'Plans are hidden',
    hiddenText: 'That is a privacy setting. Everything else is visible as usual.',
    gone: 'This page is unavailable',
    goneText: 'The student is hidden from search, or the link is incomplete. Ask them for an invite link.',
    toFriends: 'To friends',
    onlyStudents: 'Only students can see student pages',
    onlyStudentsText: 'This is how AltynJol protects students’ data.',
    home: 'To the home page',
    preview: 'How your page looks to',
    previewLabel: 'Whose view to show',
    asFriend: 'Friends',
    asOther: 'Everyone else',
    previewOff: 'You are hidden from search: only friends and people with your link can open this page.',
    privacy: 'Privacy settings',
    edit: 'Edit',
  },
};

export default function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // useSearchParams требует границы Suspense — иначе сборка падает на пререндере.
  return (
    <Suspense fallback={<Shell><Loading /></Shell>}>
      <Student key={id} id={id} />
    </Suspense>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-[1360px] px-4 py-3 sm:px-6 lg:py-6">{children}</div>;
}

function Loading() {
  return (
    <div className="space-y-4 pt-12">
      <Skeleton className="h-[300px] rounded-[28px]" />
      <Skeleton className="h-40 rounded-[var(--radius-card)]" />
    </div>
  );
}

function Student({ id }: { id: string }) {
  const code = useSearchParams().get('code');
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const { profile, loading } = useSchoolAuth();
  const isStudent = profile?.role === 'student';
  const own = profile?.id === id;
  const version = useFriendsRevision();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<StudentCard | null | 'failed'>();
  const [mutual, setMutual] = useState<MutualFriend[]>([]);
  const [asFriend, setAsFriend] = useState(true);
  const events = usePublishedEvents();
  const { ids: mySaved, statuses, toggle } = useSavedEvents();

  useEffect(() => {
    if (!isStudent) return;
    let cancelled = false;
    void Promise.all([loadStudentCard(id, code), own ? [] : mutualFriends(id)]).then(([card, common]) => {
      if (cancelled) return;
      // Сбой обновления не прячет уже открытую страницу.
      setLoaded((shown) => (card === 'failed' && shown && shown !== 'failed' ? shown : card));
      setMutual(common);
    });
    return () => {
      cancelled = true;
    };
  }, [id, code, own, isStudent, version, attempt]);

  // Своя страница: база отдаёт себе только имя и класс, остальное уже есть в профиле.
  const card = useMemo<StudentCard | null>(() => {
    if (!loaded || loaded === 'failed') return null;
    if (!own || !profile) return loaded;
    return {
      ...loaded,
      relation: asFriend ? 'friends' : 'none',
      bio: profile.bio,
      social_links: profile.social_links,
      availability: profile.availability,
      events_visible: asFriend && profile.friends_see_events !== false,
    };
  }, [loaded, own, profile, asFriend]);

  const friendSaves = useFriendsSaves(card?.events_visible && !own ? [id] : []);
  const plans = useMemo(() => {
    if (!card?.events_visible) return [];
    return (events ?? []).flatMap((event) => {
      const status = own ? statuses?.get(event.id) : friendSaves.get(event.id)?.[0]?.status;
      return status ? [{ event, status: status as SaveStatus }] : [];
    });
  }, [card?.events_visible, events, own, statuses, friendSaves]);

  if (loading || (isStudent && loaded === undefined)) return <Shell><Loading /></Shell>;
  if (!isStudent) {
    return (
      <Shell>
        <div className="mx-auto max-w-2xl py-8">
          <EmptyState as="h1" icon="lock" title={t.onlyStudents} description={t.onlyStudentsText} action={<ButtonLink href="/dashboard">{t.home}</ButtonLink>} />
        </div>
      </Shell>
    );
  }
  if (!card) {
    return (
      <Shell>
        <BackLink href="/friends">{t.back}</BackLink>
        <div className="mx-auto max-w-2xl py-6">
          {loaded === 'failed' ? (
            <LoadFailed
              as="h1"
              onRetry={() => {
                setLoaded(undefined);
                setAttempt((value) => value + 1);
              }}
            />
          ) : (
            <EmptyState as="h1" icon="users" title={t.gone} description={t.goneText} action={<ButtonLink href="/friends">{t.toFriends}</ButtonLink>} />
          )}
        </div>
      </Shell>
    );
  }

  const relation = card.relation;
  const isFriend = relation === 'friends';
  const myInterests = own ? [] : (profile?.interests ?? []);
  const sharedInterests = card.interests.filter((item) => myInterests.includes(item)).length;
  const sameEvents = own ? 0 : plans.filter(({ event }) => mySaved?.has(event.id) && ['open', 'closing-soon'].includes(eventStatus(event))).length;
  const socials = isFriend ? parseSocialLinks(card.social_links) : [];
  const since = isFriend && card.friends_since && t.since(dateFormat(lang, { day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' }).format(new Date(card.friends_since)));

  return (
    <Shell>
      <BackLink href={own ? '/profile' : '/friends'}>{own ? t.backProfile : t.back}</BackLink>

      {own && (
        <section className="mb-4 mt-1 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[var(--radius-card)] bg-surface p-4 sm:px-5">
          <p className="text-[17px] font-extrabold tracking-[-0.01em] text-ink">{t.preview}</p>
          <Segmented
            label={t.previewLabel}
            value={asFriend ? 'friend' : 'other'}
            onChange={(value) => setAsFriend(value === 'friend')}
            options={[
              { value: 'friend', label: t.asFriend, icon: 'userCheck' },
              { value: 'other', label: t.asOther, icon: 'users' },
            ]}
          />
          <ButtonLink href="/settings/privacy" variant="ghost" className="max-sm:-ml-3 sm:ml-auto">
            <Icon name="lock" size={18} />
            {t.privacy}
          </ButtonLink>
          {!asFriend && profile?.discoverable === false && <p className="w-full text-pretty text-sm leading-snug text-ink-2">{t.previewOff}</p>}
        </section>
      )}

      <ProfileHero
        id={card.id}
        name={card.name}
        colorId={card.avatar_color}
        photo={avatarPhotoUrl(card.avatar_photo_path)}
        subtitle={[card.grade && t.grade(card.grade), memberSince(card.member_since, lang)].filter(Boolean).join(' · ')}
        actions={
          own ? (
            <ButtonLink href="/profile/edit" size="lg" className={HERO_GLASS}>
              <Icon name="pencil" size={19} />
              {t.edit}
            </ButtonLink>
          ) : (
            <FriendHeroAction person={card} relation={relation} code={code} />
          )
        }
      >
        {(since || sameEvents + sharedInterests + mutual.length > 0) && !own && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {since && (
              <HeroTag>
                <Icon name="userCheck" size={16} />
                {since}
              </HeroTag>
            )}
            {sameEvents > 0 && <HeroTag>{t.sameEvents(sameEvents)}</HeroTag>}
            {sharedInterests > 0 && <HeroTag>{t.sameInterests(sharedInterests)}</HeroTag>}
            {mutual.length > 0 && !isFriend && <HeroTag>{t.mutualTag(mutual.length)}</HeroTag>}
          </div>
        )}
      </ProfileHero>

      <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8">
        <section className="min-w-0">
          {card.events_visible ? (
            <>
              <h2 className="mb-3 text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{t.plans}</h2>
              {events === null ? (
                <Skeleton className="h-32 rounded-[var(--radius-card)]" />
              ) : plans.length === 0 ? (
                <EmptyState icon="calendar" title={t.plansEmpty} description={own ? undefined : t.plansEmptyText} action={<ButtonLink href="/events">{t.toEvents}</ButtonLink>} />
              ) : (
                <EventsByStatus items={plans} mySaved={mySaved} onToggle={(event) => void toggle(event)} />
              )}
            </>
          ) : (
            <div className="flex items-start gap-4 rounded-[var(--radius-card)] bg-surface p-5 sm:p-6">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[18px] bg-surface-2 text-ink-2">
                <Icon name="lock" size={22} />
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-extrabold leading-tight tracking-[-0.01em] text-ink">{isFriend ? t.hidden : t.locked}</h2>
                <p className="mt-1.5 max-w-[52ch] text-pretty text-[15px] leading-snug text-ink-2">{relation === 'friends' ? t.hiddenText : t.lockedText[relation]}</p>
              </div>
            </div>
          )}
        </section>

        <aside className="mt-6 space-y-4 lg:mt-0">
          {isFriend && (card.bio || card.availability) && <AboutCard bio={card.bio} teamTime={card.availability} />}
          {card.interests.length > 0 && <InterestsCard ids={card.interests} mine={myInterests} />}
          {mutual.length > 0 && (
            <ProfileCard title={t.mutual} aside={<span className="text-sm font-semibold text-ink-3">{mutual.length}</span>}>
              <ul className="mt-3 space-y-3">
                {mutual.map((person) => (
                  <li key={person.id}>
                    <PersonRow person={person} />
                  </li>
                ))}
              </ul>
            </ProfileCard>
          )}
          {socials.length > 0 && <SocialsCard links={socials} />}
        </aside>
      </div>
    </Shell>
  );
}

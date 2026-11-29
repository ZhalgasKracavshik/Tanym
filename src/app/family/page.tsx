'use client';

/**
 * «Дети» — главный экран родителя: куда собираются дети и когда закрывается регистрация.
 *
 * Сверху — один вывод на ребёнка: «на этой неделе 3 дедлайна, по одному
 * заявка ещё не подана» и кнопка «Напомнить» (WhatsApp с готовым текстом —
 * своих сообщений у нас нет). Если ребёнок ничего не сохранил — подборка
 * для его класса, которую можно отправить ему же. Ниже общий список сроков
 * по порядку с фильтром по ребёнку. Справа — дети, добавление по коду и
 * что именно родитель видит.
 *
 * Родитель ничего не меняет за ребёнка: статусы ставит сам ученик.
 */

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { formatParentCode, redeemParentInvite, useFamily, type ChildSave, type FamilyMember } from '@/lib/supabase/family';
import { describeRoleError, normalizeParentCode } from '@/lib/supabase/roleErrors';
import { usePublishedEvents, type SaveStatus } from '@/lib/supabase/events';
import { EVENT_KIND, daysLeftUntil, eventStatus, formatEventDate, type SchoolEvent } from '@/lib/events';
import { almatyDateIso } from '@/lib/date';
import { pluralRu } from '@/lib/plural';
import { SITE_URL } from '@/lib/site';
import { useStore } from '@/components/StoreProvider';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { EventCover } from '@/components/EventCover';
import { DaysChip } from '@/components/EventCard';
import { childFriends } from '@/lib/supabase/friends';
import { ButtonLink, EmptyState, Skeleton } from '@/components/ui';

const STATUS_CHIP: Record<SaveStatus, { label: string; cls: string }> = {
  saved: { label: 'Заявки нет', cls: 'bg-brand-soft text-brand-ink' },
  applied: { label: 'Подана', cls: 'bg-ok-soft text-ok' },
  participated: { label: 'Участие', cls: 'bg-gold-soft text-gold-ink' },
};

function shiftIso(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const firstName = (name: string) => name.split(' ')[0] || name;
const running = (event: SchoolEvent) => ['open', 'closing-soon'].includes(eventStatus(event));
const whatsapp = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

export default function FamilyPage() {
  const { state } = useStore();
  const lang = state.language;
  const { profile, loading } = useSchoolAuth();
  const { members, saves, reload, unlink } = useFamily();
  const events = usePublishedEvents();
  const router = useRouter();
  const [filter, setFilter] = useState<string | 'all'>('all');
  const today = almatyDateIso();

  // Ученику его сторона связи — в настройках: там код для родителя.
  const isStudent = profile?.role === 'student';
  useEffect(() => {
    if (isStudent) router.replace('/settings/family');
  }, [isStudent, router]);

  const rows = useMemo(() => {
    const list: { child: FamilyMember; save: ChildSave }[] = [];
    for (const child of members ?? []) for (const save of saves.get(child.id) ?? []) list.push({ child, save });
    return list
      .filter(({ save }) => running(save.event))
      .sort((a, b) => a.save.event.registrationDeadline.localeCompare(b.save.event.registrationDeadline));
  }, [members, saves]);

  if (loading || isStudent) return null;

  if (profile?.role !== 'parent') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          icon="users"
          title="Куда собираются дети"
          description="Эта страница для аккаунта родителя."
          action={<ButtonLink href="/events">Открыть афишу</ButtonLink>}
        />
      </div>
    );
  }

  const dateLine = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' }).format(
    new Date(),
  );
  const weekEnd = shiftIso(today, 6);
  const nextWeekEnd = shiftIso(today, 13);
  const shown = filter === 'all' ? rows : rows.filter(({ child }) => child.id === filter);
  const buckets = [
    { title: 'Эта неделя', list: shown.filter(({ save }) => save.event.registrationDeadline <= weekEnd) },
    {
      title: 'Следующая неделя',
      list: shown.filter(({ save }) => save.event.registrationDeadline > weekEnd && save.event.registrationDeadline <= nextWeekEnd),
    },
    { title: 'Позже', list: shown.filter(({ save }) => save.event.registrationDeadline > nextWeekEnd) },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sm text-ink-3 first-letter:uppercase">{dateLine}</p>
          <h1 className="mt-0.5 text-[26px] font-bold tracking-[-0.02em] text-ink-900 sm:text-[30px]">Куда собираются дети</h1>
        </div>
        <a
          href="#add"
          className="hidden h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line-2 bg-raised px-4 text-sm font-semibold text-ink hover:bg-surface-2 sm:inline-flex"
        >
          <Icon name="plus" size={16} />
          Добавить ребёнка
        </a>
      </header>

      {members === null ? (
        <div className="mt-5 space-y-3">
          <Skeleton className="h-48" />
          <Skeleton className="h-64" />
        </div>
      ) : members.length === 0 ? (
        <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <EmptyState
            icon="users"
            title="Пока нет связанных детей"
            description="Попросите ребёнка открыть «Профиль → Родителям» и создать код. Код действует сутки."
          />
          <AddChildForm onAdded={reload} />
        </div>
      ) : (
        <>
          {/* Телефон: чипы детей */}
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {members.map((child) => {
              const count = rows.filter((row) => row.child.id === child.id && row.save.event.registrationDeadline <= weekEnd).length;
              return (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => setFilter(filter === child.id ? 'all' : child.id)}
                  className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full pl-1 pr-3 text-sm font-semibold ${
                    filter === child.id ? 'bg-ink-900 text-bg' : 'bg-surface text-ink-900 ring-1 ring-inset ring-line'
                  }`}
                >
                  <Avatar name={child.name} colorId={child.avatarColor} size={30} />
                  {firstName(child.name)}
                  {count > 0 && <span className="rounded-full bg-gold px-1.5 text-[11px] text-[#3a2a06]">{count}</span>}
                </button>
              );
            })}
            <a href="#add" aria-label="Добавить ребёнка" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ring-line">
              <Icon name="plus" size={16} />
            </a>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {members.slice(0, 2).map((child) => (
              <ChildSummary
                key={child.id}
                child={child}
                rows={rows.filter((row) => row.child.id === child.id)}
                allEvents={events ?? []}
                weekEnd={weekEnd}
                lang={lang}
              />
            ))}
          </div>

          <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-5">
            <section className="min-w-0">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-ink-900">Дедлайны по порядку</h2>
                {members.length > 1 && (
                  <div className="hidden rounded-[10px] bg-surface-2 p-0.5 lg:flex">
                    {[{ id: 'all', name: 'Все дети' }, ...members.map((child) => ({ id: child.id, name: firstName(child.name) }))].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFilter(item.id)}
                        className={`h-8 rounded-[8px] px-3 text-xs font-semibold ${
                          filter === item.id ? 'bg-raised text-ink-900 shadow-[var(--shadow-1)]' : 'text-ink-3'
                        }`}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {shown.length === 0 ? (
                <p className="rounded-[var(--radius-card)] border border-dashed border-line-2 p-5 text-sm text-ink-3">
                  Открытых сроков у детей сейчас нет. Новые появятся, когда они сохранят события из афиши.
                </p>
              ) : (
                <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
                  {buckets
                    .filter((bucket) => bucket.list.length > 0)
                    .map((bucket) => (
                      <div key={bucket.title}>
                        <p className="bg-surface-2 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-3">
                          {bucket.title}
                        </p>
                        <ul className="divide-y divide-line">
                          {bucket.list.map(({ child, save }) => (
                            <DeadlineRow key={`${child.id}-${save.event.id}`} child={child} save={save} lang={lang} />
                          ))}
                        </ul>
                      </div>
                    ))}
                </div>
              )}
            </section>

            <aside className="mt-6 space-y-4 lg:mt-0">
              <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
                <h2 className="text-[15px] font-semibold text-ink-900">Дети</h2>
                <ul className="mt-2 space-y-2.5">
                  {members.map((child) => {
                    const list = saves.get(child.id) ?? [];
                    const planned = list.filter((save) => save.status === 'saved').length;
                    const applied = list.filter((save) => save.status === 'applied').length;
                    return (
                      <li key={child.id}>
                        <div className="flex items-center gap-2.5">
                        <Avatar name={child.name} colorId={child.avatarColor} size={34} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink-900">{child.name}</span>
                          <span className="block text-xs text-ink-3">
                            {[child.grade ? `${child.grade} класс` : null, list.length ? `${planned} в планах · ${applied} подано` : 'пока ничего']
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Отвязать ${child.name}? Вы перестанете видеть события ребёнка; связаться снова можно новым кодом.`))
                              void unlink(child.id);
                          }}
                          className="rounded-lg px-2 py-1 text-xs font-semibold text-ink-3 hover:bg-surface-2 hover:text-hot"
                        >
                          Отвязать
                        </button>
                        </div>
                        <ChildFriends childId={child.id} />
                      </li>
                    );
                  })}
                </ul>
              </section>
              <AddChildForm onAdded={reload} />
              <ul className="space-y-1.5 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-xs text-ink-3">
                <li className="flex gap-1.5">
                  <Icon name="check" size={13} className="mt-px shrink-0 text-ok" />
                  Видите сохранённые события, статусы и сроки
                </li>
                <li className="flex gap-1.5">
                  <Icon name="close" size={13} className="mt-px shrink-0" />
                  Не видите ответы в архиве и переписку
                </li>
              </ul>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

function ChildSummary({
  child,
  rows,
  allEvents,
  weekEnd,
  lang,
}: {
  child: FamilyMember;
  rows: { child: FamilyMember; save: ChildSave }[];
  allEvents: SchoolEvent[];
  weekEnd: string;
  lang: 'ru' | 'kk' | 'en';
}) {
  const name = firstName(child.name);
  const head = (
    <p className="flex items-center gap-2 text-xs font-semibold">
      <Avatar name={child.name} colorId={child.avatarColor} size={22} />
      {name}
      {child.grade && ` · ${child.grade} класс`}
    </p>
  );

  if (rows.length === 0) {
    const forGrade = allEvents.filter(
      (event) => running(event) && (!child.grade || event.grades.length === 0 || event.grades.includes(child.grade as SchoolEvent['grades'][number])),
    );
    const pick = forGrade[0];
    const text = `${name}, посмотри — олимпиады и конкурсы со сроками регистрации: ${SITE_URL}/events`;
    return (
      <section className="rounded-[22px] border border-line bg-surface p-5 text-ink-900">
        <div className="text-ink-2">{head}</div>
        <h3 className="mt-3 text-lg font-semibold">Пока ничего не сохранено</h3>
        <p className="mt-1 text-sm text-ink-3">
          {child.grade ? `Для ${child.grade} класса сейчас открыто ${forGrade.length} ${pluralRu(forGrade.length, 'событие', 'события', 'событий')}. ` : ''}
          Отправьте подборку — ребёнок сохранит то, что интересно.
        </p>
        {pick && (
          <Link href={`/events/${pick.id}`} className="mt-3 flex items-center gap-2.5 rounded-xl border border-line p-2 hover:border-line-2">
            <EventCover type={pick.type} iconSize={16} className="h-9 w-9 shrink-0 rounded-[10px]" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{pick.title}</span>
              <span className="flex items-center gap-1.5 text-[11px] text-ink-3">
                до {formatEventDate(pick.registrationDeadline, lang)}
                <DaysChip days={daysLeftUntil(pick.registrationDeadline)} lang={lang} className="!py-0 !text-[10px]" />
              </span>
            </span>
          </Link>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a
            href={whatsapp(text)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] bg-brand px-4 text-sm font-semibold text-on-brand"
          >
            <Icon name="whatsapp" size={16} />
            Отправить подборку
          </a>
          <Link href="/events" className="text-sm font-semibold text-brand-ink hover:underline">
            Открыть афишу
          </Link>
        </div>
      </section>
    );
  }

  const week = rows.filter(({ save }) => save.event.registrationDeadline <= weekEnd);
  const noApplication = week.filter(({ save }) => save.status === 'saved');
  const focus = (noApplication[0] ?? week[0] ?? rows[0]).save;
  const days = daysLeftUntil(focus.event.registrationDeadline);
  const remind = `${name}, напоминаю: «${focus.event.title}» — регистрация до ${formatEventDate(
    focus.event.registrationDeadline,
    lang,
  )}. Заявка уже подана? ${SITE_URL}/events/${focus.event.id}`;

  return (
    <section className="relative isolate overflow-hidden rounded-[22px] bg-hero p-5 text-hero-ink">
      <span aria-hidden className="absolute -right-10 -top-16 -z-10 h-[150%] w-40 rotate-[20deg] rounded-full bg-white/[0.06]" />
      <div className="text-hero-ink-2">{head}</div>
      <h3 className="mt-3 text-xl font-semibold leading-snug">
        {week.length > 0 ? (
          <>
            На этой неделе — <span className="text-gold">{week.length} {pluralRu(week.length, 'дедлайн', 'дедлайна', 'дедлайнов')}</span>
            {noApplication.length > 0 &&
              (noApplication.length === 1 ? ', по одному заявка ещё не подана' : `, по ${noApplication.length} заявки ещё не поданы`)}
          </>
        ) : (
          <>
            Ближайший срок — через {days} {pluralRu(days, 'день', 'дня', 'дней')}
          </>
        )}
      </h3>
      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white/[0.07] p-2.5">
        <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-gold text-[#3a2a06]">
          <span className="font-display text-lg font-bold leading-none">{days}</span>
          <span className="text-[9px] font-semibold">{pluralRu(days, 'день', 'дня', 'дней')}</span>
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{focus.event.title}</span>
          <span className="block text-[11px] text-hero-ink-2">
            до {formatEventDate(focus.event.registrationDeadline, lang)} · {STATUS_CHIP[focus.status].label.toLowerCase()}
          </span>
        </span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={whatsapp(remind)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] bg-white px-4 text-sm font-semibold text-[#17152c]"
        >
          <Icon name="bell" size={15} />
          Напомнить: {name}
        </a>
        <Link
          href={`/events/${focus.event.id}`}
          className="inline-flex h-10 items-center rounded-[var(--radius-control)] border border-white/20 px-4 text-sm font-semibold hover:bg-white/10"
        >
          Открыть событие
        </Link>
      </div>
    </section>
  );
}

function DeadlineRow({ child, save, lang }: { child: FamilyMember; save: ChildSave; lang: 'ru' | 'kk' | 'en' }) {
  const event = save.event;
  const date = new Date(`${event.registrationDeadline}T00:00:00Z`);
  const chip = STATUS_CHIP[save.status];
  return (
    <li>
      <Link href={`/events/${event.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2/60">
        <span className="w-16 shrink-0">
          <span className="block text-sm font-semibold tabular-nums text-ink-900">
            {new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(date).replace('.', '')}
          </span>
          <span className="block text-[11px] text-ink-3">{new Intl.DateTimeFormat('ru-RU', { weekday: 'long', timeZone: 'UTC' }).format(date)}</span>
        </span>
        <Avatar name={child.name} colorId={child.avatarColor} size={26} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink-900">{event.title}</span>
          <span className="block truncate text-xs text-ink-3">
            {EVENT_KIND[event.type][lang]} · {event.online ? 'онлайн' : event.location}
          </span>
        </span>
        <span className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold sm:inline ${chip.cls}`}>{chip.label}</span>
        <DaysChip days={daysLeftUntil(event.registrationDeadline)} lang={lang} />
      </Link>
    </li>
  );
}

function AddChildForm({ onAdded }: { onAdded: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const clean = normalizeParentCode(code);

  return (
    <section id="add" className="scroll-mt-6 rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <h2 className="text-[15px] font-semibold text-ink-900">Добавить ребёнка</h2>
      <p className="mt-1 text-xs text-ink-3">Ребёнок создаёт код в своём профиле: «Профиль → Родителям». Код действует сутки.</p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setMessage(null);
          const result = await redeemParentInvite(clean);
          setBusy(false);
          if (result.ok) {
            setCode('');
            setMessage({ tone: 'success', text: `Готово: ${result.childName} теперь в вашем списке.` });
            onAdded();
          } else {
            setMessage({ tone: 'error', text: describeRoleError(result.error) });
          }
        }}
      >
        <input
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setMessage(null);
          }}
          placeholder={formatParentCode('XXXXXXXX')}
          aria-label="Код от ребёнка"
          autoComplete="off"
          className="h-10 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line-2 bg-raised px-3 font-mono text-sm uppercase tracking-widest text-ink-900 outline-none focus:border-brand"
        />
        <button
          type="submit"
          disabled={busy || clean.length !== 8}
          className="h-10 shrink-0 rounded-[var(--radius-control)] bg-brand px-4 text-sm font-semibold text-on-brand disabled:opacity-50"
        >
          {busy ? '…' : 'Связать'}
        </button>
      </form>
      {message && <p className={`mt-2 text-xs ${message.tone === 'error' ? 'text-hot' : 'text-ok'}`}>{message.text}</p>}
    </section>
  );
}

/**
 * Друзья ребёнка — имена и классы, без профилей. Если ребёнок скрыл друзей
 * от родителей (или их нет), база ничего не отдаёт, и строка не появляется.
 */
function ChildFriends({ childId }: { childId: string }) {
  const [friends, setFriends] = useState<Awaited<ReturnType<typeof childFriends>> | null>(null);
  useEffect(() => {
    let cancelled = false;
    childFriends(childId).then((rows) => {
      if (!cancelled) setFriends(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [childId]);
  if (!friends || friends.length === 0) return null;
  return (
    <p className="ml-[44px] mt-1 flex items-center gap-1.5 text-xs text-ink-3">
      <span className="flex -space-x-1.5">
        {friends.slice(0, 3).map((friend) => (
          <Avatar key={friend.id} name={friend.name} colorId={friend.avatar_color} size={18} className="ring-2 ring-[var(--surface)]" />
        ))}
      </span>
      Друзья: {friends.slice(0, 3).map((friend) => friend.name.split(' ')[0]).join(', ')}
      {friends.length > 3 && ` и ещё ${friends.length - 3}`}
    </p>
  );
}

'use client';

/**
 * «Дети» — главный экран родителя: куда собираются дети и что с заявками.
 *
 * Сверху вывод на неделю одной строкой и карточка на каждого ребёнка с
 * ближайшим сроком и кнопкой «Напомнить». Ниже ближайшие даты с выбором
 * ребёнка, справа календарь месяца. Пока заявки нет, дата — это срок, после
 * неё — день самого события. Подробности о ребёнке, друзья и «отвязать» — в
 * окне по его имени (components/family/ChildCard).
 *
 * Родитель ничего не меняет за ребёнка: статусы отмечает сам ученик.
 */

import { useEffect, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { DeadlineCalendar } from '@/components/DeadlineCalendar';
import { DaysChip } from '@/components/EventCard';
import { ChildCard, ChildSheet, StatusLine, firstName } from '@/components/family/ChildCard';
import { AddChildSheet, AddFirstChild, useAddChildLink } from '@/components/family/AddChild';
import { FAMILY_TEXT } from '@/components/family/text';
import { Icon } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { PageHeader } from '@/components/ui/PageHeader';
import { Segmented } from '@/components/ui/Segmented';
import { addDaysIso, almatyDateIso } from '@/lib/date';
import { dateFormat } from '@/lib/dateFormat';
import { byKeyDate, keyDate, type KeyDate, type SchoolEvent } from '@/lib/events';
import { useLang } from '@/lib/i18n';
import Link, { useRouter } from '@/lib/navigation';
import { usePublishedEvents } from '@/lib/supabase/events';
import { useFamily, type ChildSave, type FamilyMember } from '@/lib/supabase/family';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { glue } from '@/lib/typo';

interface Row {
  child: FamilyMember;
  save: ChildSave;
  when: KeyDate;
}

export default function FamilyPage() {
  const { profile, loading } = useSchoolAuth();
  const router = useRouter();
  const t = FAMILY_TEXT[useLang()];
  // Ученику его сторона связи — в настройках: там код для родителя.
  const isStudent = profile?.role === 'student';
  useEffect(() => {
    if (isStudent) router.replace('/settings/family');
  }, [isStudent, router]);

  if (loading || isStudent) return null;
  if (profile?.role !== 'parent') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState as="h1" icon="users" title={t.notParent} description={t.notParentText} action={<ButtonLink href="/events">{t.toEvents}</ButtonLink>} />
      </div>
    );
  }
  return <Family />;
}

function Family() {
  const lang = useLang();
  const t = FAMILY_TEXT[lang];
  const { members, failed, saves, reload, unlink } = useFamily();
  const events = usePublishedEvents() ?? [];
  // null — окно закрыто, строка — открыто (с кодом из ссылки ребёнка).
  const [adding, setAdding] = useState<string | null>(null);
  const [details, setDetails] = useState<{ id: string; open: boolean } | null>(null);
  useAddChildLink(setAdding);

  const today = almatyDateIso();
  const rows: Row[] = (members ?? [])
    .flatMap((child) => (saves.get(child.id) ?? []).map((save) => ({ child, save, when: keyDate(save.event, save.status !== 'saved') })))
    .filter(({ when }) => when.ahead)
    .sort((a, b) => byKeyDate(a.when, b.when));
  const week = rows.filter(({ when }) => when.date <= addDaysIso(today, 6));
  const weekEvents = week.filter(({ when }) => when.kind === 'start').length;
  const urgent = rows.find(({ save }) => save.status === 'saved')?.child.id;

  const date = dateFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' }).format(new Date());
  const summary = rows.length === 0 ? '' : week.length === 0 ? t.weekFree : t.week(week.length - weekEvents, weekEvents);

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:py-8">
      <PageHeader
        title={t.title}
        text={
          <>
            <span className="inline-block first-letter:uppercase">{date}</span>
            {summary && `. ${summary}`}
          </>
        }
        action={members?.length ? { label: t.add, icon: 'userPlus', onClick: () => setAdding('') } : undefined}
      />

      <div className="mt-6">
        {members === null ? (
          failed ? (
            <LoadFailed as="h2" title={t.failed} onRetry={reload} />
          ) : (
            <Loading />
          )
        ) : members.length === 0 ? (
          <AddFirstChild key={adding ?? ''} title={t.first} code={adding ?? ''} onAdded={reload} />
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
            <div className="min-w-0 space-y-10">
              <div className={`grid grid-cols-1 gap-4 ${members.length > 1 ? 'md:grid-cols-2' : ''}`}>
                {members.map((child, index) => (
                  <div key={child.id} className="aj-rise grid min-w-0" style={{ '--i': Math.min(index, 4) } as React.CSSProperties}>
                    <ChildCard
                      child={child}
                      saves={saves.get(child.id) ?? []}
                      events={events}
                      urgent={urgent === child.id}
                      onOpen={() => setDetails({ id: child.id, open: true })}
                    />
                  </div>
                ))}
              </div>
              {rows.length > 0 && <Dates members={members} rows={rows} />}
            </div>
            <Aside rows={rows} many={members.length > 1} />
          </div>
        )}
      </div>

      {members && members.length > 0 && (
        <AddChildSheet
          open={adding !== null}
          code={adding ?? ''}
          onClose={() => setAdding(null)}
          onAdded={() => {
            setAdding(null);
            reload();
          }}
        />
      )}
      <ChildSheet
        child={members?.find((member) => member.id === details?.id) ?? null}
        saves={saves.get(details?.id ?? '') ?? []}
        open={details?.open ?? false}
        onClose={() => setDetails((now) => now && { ...now, open: false })}
        onUnlink={unlink}
      />
    </div>
  );
}

function Loading() {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]" aria-busy>
      <div className="space-y-4">
        <Skeleton className="h-72 !rounded-[28px]" />
        <Skeleton className="h-52 !rounded-[var(--radius-card)]" />
      </div>
      <Skeleton className="hidden h-80 !rounded-[var(--radius-card)] lg:block" />
    </div>
  );
}

/** Сроки и события детей по порядку: эта неделя, следующая, позже. */
function Dates({ members, rows }: { members: FamilyMember[]; rows: Row[] }) {
  const t = FAMILY_TEXT[useLang()];
  const [whose, setWhose] = useState('all');
  // Ребёнка отвязали или его даты прошли, пока был выбран он: показываем всех.
  const active = rows.some(({ child }) => child.id === whose) ? whose : 'all';
  const today = almatyDateIso();
  const [week, next] = [addDaysIso(today, 6), addDaysIso(today, 13)];
  const shown = rows.filter(({ child }) => active === 'all' || child.id === active);
  // В переключателе только те, у кого есть что показать.
  const withRows = members.filter((member) => rows.some(({ child }) => child.id === member.id));
  const bucket = ({ when }: Row) => (when.date <= week ? 0 : when.date <= next ? 1 : 2);
  let index = 0;

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-ink sm:text-[26px]">{t.order}</h2>
        {withRows.length > 1 && (
          <Segmented
            size="sm"
            label={t.whose}
            value={active}
            onChange={setWhose}
            options={[{ value: 'all', label: t.everyone }, ...withRows.map((child) => ({ value: child.id, label: firstName(child.name) }))]}
          />
        )}
      </div>
      <div key={active} className="rounded-[var(--radius-card)] bg-surface px-2 py-3 sm:px-3">
        {t.buckets.map((title, at) => {
          const list = shown.filter((row) => bucket(row) === at);
          if (list.length === 0) return null;
          return (
            <section key={title} className="mt-5 first:mt-0">
              <h3 className="px-3 pb-1 pt-1 text-[14.5px] font-bold text-ink-2">{title}</h3>
              <ul>
                {list.map((row) => (
                  <li key={`${row.child.id}-${row.save.event.id}`} className="aj-rise" style={{ '--i': Math.min(index++, 6) } as React.CSSProperties}>
                    <DateRow {...row} many={members.length > 1} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}

function DateRow({ child, save: { event, status }, when: { kind, date, days }, many }: Row & { many: boolean }) {
  const lang = useLang();
  const t = FAMILY_TEXT[lang];
  const part = (options: Intl.DateTimeFormatOptions) =>
    dateFormat(lang, { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`)).replace('.', '');
  return (
    <Link
      href={`/events/${event.id}`}
      data-press
      className="grid grid-cols-[52px_minmax(0,1fr)_auto] gap-x-3.5 rounded-[18px] px-3 py-2.5 outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand"
    >
      <span className="row-span-2 self-center text-center">
        <span className="block text-[24px] font-extrabold leading-none tracking-[-0.03em] text-ink">{Number(date.slice(8))}</span>
        <span className="mt-1 block text-[12.5px] leading-tight text-ink-3">
          {part({ month: 'short' }).slice(0, 3)}, {part({ weekday: 'short' })}
        </span>
      </span>
      <span className="line-clamp-2 self-end text-[15px] font-bold leading-[1.3] text-ink">{glue(event.title)}</span>
      <DaysChip days={days} lang={lang} calm={kind === 'start'} className="self-start pt-1" />
      <span className="col-span-2 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 self-start text-[13.5px]">
        {many && (
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink-2">
            <Avatar name={child.name} colorId={child.avatarColor} size={20} />
            {firstName(child.name)}
          </span>
        )}
        <StatusLine status={status} days={days} label={kind === 'start' && status === 'applied' ? t.appliedDay : undefined} />
      </span>
    </Link>
  );
}

function Aside({ rows, many }: { rows: Row[]; many: boolean }) {
  const t = FAMILY_TEXT[useLang()];
  // Одно событие у двоих детей: в календаре ближайшая из его дат.
  const byId = new Map<string, Row>();
  for (const row of rows) if (!byId.has(row.save.event.id)) byId.set(row.save.event.id, row);
  const names = (event: SchoolEvent) =>
    rows
      .filter(({ save }) => save.event.id === event.id)
      .map(({ child }) => firstName(child.name))
      .join(', ');
  return (
    <aside className="space-y-5 lg:sticky lg:top-[92px]">
      {rows.length > 0 && <DeadlineCalendar events={[...byId.values()].map(({ save }) => save.event)} dateOf={(event) => byId.get(event.id)?.when ?? keyDate(event)} timeline={false} note={many ? names : undefined} />}
      <section className="px-2">
        <h2 className="text-[15px] font-bold text-ink">{t.see}</h2>
        <ul className="mt-2 space-y-2 text-[14.5px] leading-snug text-ink-2">
          <li className="flex gap-2.5">
            <Icon name="check" size={18} strokeWidth={2.4} className="mt-px shrink-0 text-ok" />
            {t.seeYes}
          </li>
          <li className="flex gap-2.5">
            <Icon name="eyeOff" size={18} className="mt-px shrink-0 text-ink-3" />
            {t.seeNo}
          </li>
        </ul>
      </section>
    </aside>
  );
}

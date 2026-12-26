'use client';

/**
 * Ребёнок одной карточкой: ближайший срок и что с заявкой.
 *
 * Первым стоит срок, по которому заявки ещё нет: ради него родитель и
 * заходит. Главное действие — напомнить в WhatsApp готовым сообщением.
 * Ничего не сохранено — вместо пустоты подборка для класса, её можно
 * отправить ребёнку. За ребёнка родитель ничего не меняет.
 *
 * Имя открывает окно со всем остальным: события по статусам, друзья, доступ.
 */

import { useEffect, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { EventCover } from '@/components/EventCover';
import { EventMini } from '@/components/EventMini';
import { Icon, type IconName } from '@/components/Icon';
import { Button, ButtonLink } from '@/components/ui';
import { confirmAction } from '@/components/ui/Confirm';
import { Sheet } from '@/components/ui/Sheet';
import { toast } from '@/components/ui/Toast';
import { byKeyDate, formatEventDate, isRunning, keyDate, type SchoolEvent } from '@/lib/events';
import { useLang, type Language } from '@/lib/i18n';
import Link, { useLocale } from '@/lib/navigation';
import { SITE_URL } from '@/lib/site';
import type { SaveStatus } from '@/lib/supabase/events';
import type { ChildSave, FamilyMember } from '@/lib/supabase/family';
import { childFriends } from '@/lib/supabase/friends';
import { almatyDateIso } from '@/lib/date';
import { FAMILY_TEXT } from './text';

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
export const whatsapp = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** Как выглядит статус заявки. Срочность красит только то, что ещё не подано. */
export function StatusLine({ status, days, label, className = '' }: { status: SaveStatus; days: number; /** Вместо названия статуса. */ label?: string; className?: string }) {
  const t = FAMILY_TEXT[useLang()];
  const look: Record<SaveStatus, [IconName, string]> = {
    saved: ['clock', days <= 3 ? 'text-hot' : days <= 7 ? 'text-gold-ink' : 'text-ink-2'],
    applied: ['check', 'text-ok'],
    participated: ['trophy', 'text-gold-ink'],
  };
  const [icon, tone] = look[status];
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold ${tone} ${className}`}>
      <Icon name={icon} size={16} strokeWidth={2.4} className="shrink-0" />
      {label ?? t.steps[status]}
    </span>
  );
}

export function ChildCard({
  child,
  saves,
  events,
  urgent,
  onOpen,
}: {
  child: FamilyMember;
  saves: ChildSave[];
  /** Вся афиша: из неё подборка для класса. */
  events: SchoolEvent[];
  /** Самый срочный из всех детей: только его «Напомнить» залито цветом. */
  urgent: boolean;
  onOpen: () => void;
}) {
  const lang = useLang();
  const t = FAMILY_TEXT[lang];
  const locale = useLocale();
  const name = firstName(child.name);
  // Сначала срок, который ещё можно успеть. Заявки поданы — ближайшее из самих событий.
  const open = saves
    .map((save) => ({ save, key: keyDate(save.event, save.status !== 'saved') }))
    .filter(({ save, key }) => key.ahead || isRunning(save.event))
    .sort((a, b) => byKeyDate(a.key, b.key))
    .map(({ save }) => save);
  const focus = open.find((save) => save.status === 'saved') ?? open[0] ?? null;

  return (
    <section className="@container flex min-w-0 flex-col rounded-[28px] bg-surface p-5 sm:p-6">
      <button
        type="button"
        onClick={onOpen}
        aria-label={t.allLabel(child.name)}
        className="group -m-2 mb-3 flex items-center gap-3 rounded-[20px] p-2 text-left outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Avatar name={child.name} colorId={child.avatarColor} size={48} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-extrabold leading-tight tracking-[-0.01em] text-ink">{child.name}</span>
          <span className="mt-0.5 block truncate text-sm text-ink-3">{[child.grade ? t.grade(child.grade) : null, saves.length ? t.events(saves.length) : null].filter(Boolean).join(' · ')}</span>
        </span>
        <Icon name="chevron-right" size={20} className="shrink-0 text-ink-3" />
      </button>

      {focus ? <Focus save={focus} lang={lang} /> : <Picks child={child} events={events} lang={lang} title={saves.length ? t.nothingOpen : t.nothing} />}

      {focus && (
        <div className="mt-auto pt-5">
          {focus.status === 'saved' ? (
            <ButtonLink
              external
              size="lg"
              variant={urgent ? 'primary' : 'soft'}
              className="w-full @lg:w-auto @lg:min-w-56"
              href={whatsapp(t.reminder(name, focus.event.title, formatEventDate(focus.event.registrationDeadline, lang), `${SITE_URL}/${locale}/events/${focus.event.id}`))}
              label={t.remindTo(child.name)}
            >
              <Icon name="whatsapp" size={20} />
              {t.remind}
            </ButtonLink>
          ) : (
            <ButtonLink size="lg" variant="soft" className="w-full @lg:w-auto @lg:min-w-56" href={`/events/${focus.event.id}`}>
              {t.openEvent}
            </ButtonLink>
          )}
        </div>
      )}
    </section>
  );
}

/** Ближайший срок крупно: число дней, картинка, название, статус. Заявка подана — дни до самого события. */
function Focus({ save: { event, status }, lang }: { save: ChildSave; lang: Language }) {
  const t = FAMILY_TEXT[lang];
  const { kind, date, days } = keyDate(event, status !== 'saved');
  const hot = days <= 3 && status === 'saved';
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_112px] gap-x-4 @lg:grid-cols-[minmax(0,1fr)_42%] @lg:gap-x-6">
      <div className="self-end">
        {days === 0 ? (
          <p>
            <span className={`block text-[34px] font-extrabold leading-none tracking-[-0.03em] ${hot ? 'text-hot' : 'text-ink'}`}>{t.today}</span>
            <span className="mt-1.5 block text-[15px] leading-snug text-ink-2">{kind === 'start' ? t.eventDay : t.lastDay}</span>
          </p>
        ) : (
          <p>
            <span className="flex items-baseline gap-2">
              <span className={`text-[64px] font-extrabold leading-[0.8] tracking-[-0.05em] @lg:text-[84px] ${hot ? 'text-hot' : 'text-ink'}`}>{days}</span>
              <span className="text-lg font-extrabold leading-none text-ink @lg:text-xl">{t.days(days)}</span>
            </span>
            <span className="mt-2.5 block text-[15px] leading-tight text-ink-2">{(kind === 'start' ? t.heldOn : t.until)(formatEventDate(date, lang))}</span>
          </p>
        )}
      </div>
      <Link href={`/events/${event.id}`} tabIndex={-1} aria-hidden className="block @lg:row-span-2">
        <EventCover event={event} className="h-[92px] rounded-[18px] @lg:h-full @lg:min-h-[180px] @lg:rounded-[22px]" />
      </Link>
      <div className="col-span-2 mt-4 @lg:col-span-1 @lg:mt-5">
        <Link href={`/events/${event.id}`} className="line-clamp-2 text-[17px] font-bold leading-[1.28] tracking-[-0.01em] text-ink outline-none hover:text-brand-ink rounded-[8px] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface @lg:text-[20px] @lg:font-extrabold">
          {event.title}
        </Link>
        <StatusLine status={status} days={days} className="mt-1.5 text-[15px]" />
      </div>
    </div>
  );
}

/** Сохранять пока нечего или всё закрылось: что открыто для этого класса. */
function Picks({ child, events, lang, title }: { child: FamilyMember; events: SchoolEvent[]; lang: Language; title: string }) {
  const t = FAMILY_TEXT[lang];
  const locale = useLocale();
  const fits = events
    .filter((event) => isRunning(event) && (!child.grade || event.grades.length === 0 || event.grades.includes(child.grade as SchoolEvent['grades'][number])))
    .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline));
  const lines = fits.slice(0, 3).map((event) => `• ${event.title}, ${t.until(formatEventDate(event.registrationDeadline, lang))}`);
  return (
    <>
      <h3 className="text-[19px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{title}</h3>
      {fits.length > 0 && (
        <>
          <p className="mt-1.5 text-pretty text-[15px] leading-snug text-ink-2">{t.picks(child.grade, fits.length)}</p>
          <ul className="-mx-2 mt-3">
            {fits.slice(0, 2).map((event) => (
              <li key={event.id}>
                <EventMini event={event} lang={lang} flat />
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-auto flex flex-wrap gap-2 pt-5">
        {fits.length > 0 && (
          <ButtonLink external size="lg" variant="soft" className="flex-auto whitespace-nowrap" href={whatsapp(t.picksMessage(firstName(child.name), lines.join('\n'), `${SITE_URL}/${locale}/events`))}>
            <Icon name="whatsapp" size={20} />
            {t.sendPicks}
          </ButtonLink>
        )}
        <ButtonLink size="lg" variant="secondary" className="flex-auto whitespace-nowrap" href="/events">
          {t.toEvents}
        </ButtonLink>
      </div>
    </>
  );
}

const ORDER: SaveStatus[] = ['saved', 'applied', 'participated'];

/** Всё о ребёнке: события по статусам, друзья (если ребёнок их показывает), доступ. */
export function ChildSheet({
  child,
  saves,
  open,
  onClose,
  onUnlink,
}: {
  child: FamilyMember | null;
  saves: ChildSave[];
  open: boolean;
  onClose: () => void;
  onUnlink: (id: string) => Promise<boolean>;
}) {
  const lang = useLang();
  const t = FAMILY_TEXT[lang];
  if (!child) return null;

  async function unlink(person: FamilyMember) {
    if (!(await confirmAction({ title: t.unlinkTitle, text: t.unlinkText(person.name), confirm: t.unlink, icon: 'userX' }))) return;
    if (await onUnlink(person.id)) {
      onClose();
      toast(t.unlinked, { icon: 'userX' });
    } else toast.error(t.unlinkFailed);
  }

  const linked = formatEventDate(almatyDateIso(new Date(child.linkedAt)), lang);

  return (
    <Sheet open={open} onClose={onClose} title={child.name} description={[child.grade ? t.grade(child.grade) : null, t.linked(linked)].filter(Boolean).join(' · ')} width={560}>
      {saves.length === 0 ? (
        <p className="text-pretty text-[15px] leading-snug text-ink-2">{t.sheetEmpty}</p>
      ) : (
        <div className="space-y-5">
          {ORDER.map((status) => {
            const list = saves
              .filter((save) => save.status === status)
              // Чего ещё ждать — выше, прошедшее — ниже, последнее первым.
              .sort((a, b) => byKeyDate(keyDate(a.event, status !== 'saved'), keyDate(b.event, status !== 'saved')));
            if (list.length === 0) return null;
            return (
              <section key={status}>
                <h3 className="flex items-baseline gap-2 text-[15px] font-bold text-ink">
                  {t.steps[status]}
                  <span className="font-semibold text-ink-3">{list.length}</span>
                </h3>
                <ul className="-mx-2 mt-1">
                  {list.map((save) => (
                    <li key={save.event.id}>
                      <EventMini event={save.event} lang={lang} status={save.status} flat />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      <Friends childId={child.id} />
      <Button variant="ghost" className="mt-6 w-full !text-hot hover:!bg-hot-soft" onClick={() => void unlink(child)}>
        <Icon name="userX" size={18} />
        {t.unlink}
      </Button>
    </Sheet>
  );
}

/** Имена и классы, без профилей. Скрыл ребёнок друзей или их нет — раздела нет. */
function Friends({ childId }: { childId: string }) {
  const lang = useLang();
  const t = FAMILY_TEXT[lang];
  const [friends, setFriends] = useState<Awaited<ReturnType<typeof childFriends>>>([]);
  useEffect(() => {
    let cancelled = false;
    void childFriends(childId).then((rows) => {
      if (!cancelled) setFriends(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [childId]);
  if (friends.length === 0) return null;
  return (
    <section className="mt-6">
      <h3 className="flex items-baseline gap-2 text-[15px] font-bold text-ink">
        {t.friends}
        <span className="font-semibold text-ink-3">{friends.length}</span>
      </h3>
      <ul className="mt-2.5 flex flex-wrap gap-2">
        {friends.map((friend, index) => (
          <li key={friend.id} className="aj-pop inline-flex min-h-10 max-w-full items-center gap-2 rounded-full bg-surface-2 py-1 pl-1 pr-3.5" style={{ '--i': Math.min(index, 8) } as React.CSSProperties}>
            <Avatar name={friend.name} colorId={friend.avatar_color} size={32} />
            <span className="min-w-0 truncate text-[14.5px] font-semibold text-ink">
              {friend.name}
              {friend.grade && <span className="font-medium text-ink-3">, {t.grade(friend.grade)}</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

'use client';

/**
 * Общие части профиля: своего (/profile) и другого ученика (/u/[id]).
 *
 * Визитка на фоне города, события по статусам, «О себе», интересы и соцсети
 * выглядят одинаково, чьи бы они ни были: ученик видит у друга ровно то,
 * что привык видеть у себя.
 */

import { useState, ViewTransition, type ReactNode } from 'react';
import { Avatar } from '@/components/Avatar';
import { CityBackdrop } from '@/components/city/CityBackdrop';
import { EventCard } from '@/components/EventCard';
import { Icon } from '@/components/Icon';
import { useStore } from '@/components/StoreProvider';
import { Button } from '@/components/ui';
import { Segmented } from '@/components/ui/Segmented';
import { dateFormat } from '@/lib/dateFormat';
import { byKeyDate, keyDate, type SchoolEvent } from '@/lib/events';
import type { Dict, Language } from '@/lib/i18n';
import { interestLabel } from '@/lib/profileFields';
import { platformMeta, socialHandle, type SocialLink } from '@/lib/social';
import type { SaveStatus } from '@/lib/supabase/events';

const TEXT: Dict<{
  since: (month: string) => string;
  about: string;
  teamTime: string;
  interests: string;
  shared: (n: number) => string;
  sharedMark: string;
  socials: string;
  website: string;
  opens: string;
  filter: string;
  all: string;
  steps: Record<SaveStatus, string>;
  showAll: (n: number) => string;
}> = {
  ru: {
    since: (month) => `в AltynJol с ${month}`,
    about: 'О себе',
    teamTime: 'Время на команду',
    interests: 'Интересы',
    shared: (n) => (n === 1 ? 'один общий' : `общих: ${n}`),
    sharedMark: 'общий интерес',
    socials: 'Где найти',
    website: 'Сайт',
    opens: 'откроется в новой вкладке',
    filter: 'Какие события показать',
    all: 'Все',
    steps: { saved: 'В планах', applied: 'Заявка подана', participated: 'Участие' },
    showAll: (n) => `Показать все: ${n}`,
  },
  kk: {
    since: (month) => `AltynJol-да ${month} айынан бері`,
    about: 'Өзі туралы',
    teamTime: 'Командаға уақыты',
    interests: 'Қызығушылықтар',
    shared: (n) => `ортақ: ${n}`,
    sharedMark: 'ортақ қызығушылық',
    socials: 'Қайдан табуға болады',
    website: 'Сайт',
    opens: 'жаңа бетте ашылады',
    filter: 'Қай іс-шаралар көрсетілсін',
    all: 'Барлығы',
    steps: { saved: 'Жоспарда', applied: 'Өтінім берілді', participated: 'Қатысу' },
    showAll: (n) => `Барлығын көрсету: ${n}`,
  },
  en: {
    since: (month) => `on AltynJol since ${month}`,
    about: 'About',
    teamTime: 'Time for a team',
    interests: 'Interests',
    shared: (n) => `${n} shared`,
    sharedMark: 'shared interest',
    socials: 'Where to find',
    website: 'Website',
    opens: 'opens in a new tab',
    filter: 'Which events to show',
    all: 'All',
    steps: { saved: 'Planned', applied: 'Applied', participated: 'Took part' },
    showAll: (n) => `Show all ${n}`,
  },
};

/** «в AltynJol с октября 2026». */
export function memberSince(iso: string, lang: Language): string {
  const month = dateFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Almaty' }).format(new Date(iso));
  // Родительный падеж месяца даёт только формат с числом: число отрезаем.
  const bare = lang === 'kk' ? month.replace(/ ж\. \d+ /, ' жылдың ') : month.replace(/^\d+\s/, '');
  return TEXT[lang].since(bare);
}

/** Общий вид карточки в колонке профиля. */
export function ProfileCard({ title, aside, children, className = '' }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[var(--radius-card)] bg-surface p-5 ${className}`}>
      <div className="flex min-h-7 items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold leading-tight tracking-[-0.01em] text-ink">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Визитка                                                            */
/* ------------------------------------------------------------------ */

/** Кнопки визитки лежат на картинке, поэтому цвета у них свои. */
export const HERO_SOLID = '!bg-white !text-[#0b2733] hover:!bg-white/90 [&_.aj-btn-state]:!text-[#0b2733]';
export const HERO_GLASS = '!bg-white/18 !text-white backdrop-blur-md hover:!bg-white/28 [&_.aj-btn-state]:!text-white';

export function ProfileHero({
  id,
  name,
  colorId,
  photo,
  subtitle,
  corner,
  overAvatar,
  actions,
  children,
}: {
  id: string;
  name: string;
  colorId?: string | null;
  photo?: string | null;
  subtitle: ReactNode;
  /** Правый верхний угол. */
  corner?: ReactNode;
  /** Поверх лица: значок «сменить фото» в своём профиле. */
  overAvatar?: ReactNode;
  /** Действия внизу: на телефоне под большим пальцем. */
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative isolate flex flex-col overflow-hidden rounded-[28px] p-5 text-white sm:p-8">
      <CityBackdrop />
      <div className="flex items-start justify-between gap-4">
        <span className="relative">
          <ViewTransition name={`face-${id}`} share="morph" default="none">
            <Avatar name={name} colorId={colorId} photoUrl={photo} size={88} className="ring-4 ring-white/25" />
          </ViewTransition>
          {overAvatar}
        </span>
        {corner}
      </div>
      <h1 className="mt-5 text-balance text-[34px] leading-[1.04] [overflow-wrap:anywhere] sm:text-[46px]">{name}</h1>
      <p className="mt-2 text-pretty text-[15px] font-medium leading-snug text-white/88">{subtitle}</p>
      {children}
      {actions && <div className="mt-auto flex flex-wrap gap-2 pt-6">{actions}</div>}
    </section>
  );
}

/** Строка на стекле внутри визитки: интерес, цель, общее. */
export function HeroTag({ children }: { children: ReactNode }) {
  return <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-white/18 px-3 text-[13.5px] font-semibold leading-tight text-white backdrop-blur-sm">{children}</span>;
}

/* ------------------------------------------------------------------ */
/*  О человеке                                                         */
/* ------------------------------------------------------------------ */

/** Рассказ о себе и время на команду. Пустой строки «не указано» не бывает: чего нет, того не видно. */
export function AboutCard({ bio, teamTime, title, aside }: { bio?: string | null; teamTime?: string | null; title?: string; aside?: ReactNode }) {
  const t = TEXT[useStore().state.language];
  return (
    <ProfileCard title={title ?? t.about} aside={aside}>
      {bio && <p className="mt-2.5 whitespace-pre-line text-pretty text-[15px] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">{bio}</p>}
      {teamTime && (
        <p className="mt-3.5 flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-surface-2 text-ink">
            <Icon name="clock" size={19} />
          </span>
          <span className="min-w-0 pt-px">
            <span className="block text-[13.5px] leading-snug text-ink-3">{t.teamTime}</span>
            <span className="block text-pretty text-[15px] font-bold leading-snug text-ink [overflow-wrap:anywhere]">{teamTime}</span>
          </span>
        </p>
      )}
    </ProfileCard>
  );
}

/** Интересы, у учителя предметы. Общие с моими отмечены галочкой и стоят первыми. */
export function InterestsCard({ ids, mine = [], title, aside }: { ids: string[]; mine?: string[]; title?: string; aside?: ReactNode }) {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const shared = ids.filter((id) => mine.includes(id));
  return (
    <ProfileCard title={title ?? t.interests} aside={aside ?? (shared.length > 0 && <span className="text-sm font-semibold text-brand-ink">{t.shared(shared.length)}</span>)}>
      <ul className="mt-3.5 flex flex-wrap gap-2">
        {[...shared, ...ids.filter((id) => !shared.includes(id))].map((id) => {
          const common = shared.includes(id);
          return (
            <li
              key={id}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[14.5px] font-semibold ${common ? 'bg-brand-soft text-brand-ink' : 'bg-surface-2 text-ink-2'}`}
            >
              {common && <Icon name="check" size={15} strokeWidth={2.6} aria-label={t.sharedMark} />}
              {interestLabel(id, lang)}
            </li>
          );
        })}
      </ul>
    </ProfileCard>
  );
}

export function SocialsCard({ links, aside, empty }: { links: SocialLink[]; aside?: ReactNode; empty?: string }) {
  const t = TEXT[useStore().state.language];
  return (
    <ProfileCard title={t.socials} aside={aside}>
      {links.length === 0 ? (
        <p className="mt-2 text-pretty text-[15px] leading-snug text-ink-2">{empty}</p>
      ) : (
        <ul className="-mx-2 -mb-2 mt-2">
          {links.map((link) => {
            const meta = platformMeta(link.platform);
            const title = link.platform === 'website' ? t.website : meta.title;
            return (
              <li key={link.platform}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  aria-label={`${title}: ${socialHandle(link)}, ${t.opens}`}
                  data-press
                  className="flex items-center gap-3 rounded-[18px] p-2 outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
                >
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-surface-2 text-ink">
                    <Icon name={meta.icon} size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold leading-snug text-ink">{socialHandle(link)}</span>
                    <span className="block truncate text-[13.5px] text-ink-3">{title}</span>
                  </span>
                  <Icon name="external" size={17} className="mr-1 shrink-0 text-ink-3" />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </ProfileCard>
  );
}

/* ------------------------------------------------------------------ */
/*  События по статусам                                                */
/* ------------------------------------------------------------------ */

const ORDER: SaveStatus[] = ['saved', 'applied', 'participated'];
const FIRST = 6;

export function EventsByStatus({
  items,
  mySaved,
  onToggle,
}: {
  items: { event: SchoolEvent; status: SaveStatus }[];
  /** Мои закладки: на чужой странице «сохранить» тоже моё. */
  mySaved: Set<string> | null;
  onToggle: (id: string) => void;
}) {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const [filter, setFilter] = useState<SaveStatus | 'all'>('all');
  const [everything, setEverything] = useState(false);
  // Пустые статусы не показываем: фильтр, за которым ничего нет, только путает.
  const present = ORDER.filter((status) => items.some((item) => item.status === status));
  const active = filter !== 'all' && present.includes(filter) ? filter : 'all';
  const shown = items.filter((item) => active === 'all' || item.status === active).sort((a, b) => byKeyDate(keyDate(a.event, a.status !== 'saved'), keyDate(b.event, b.status !== 'saved')));

  return (
    <>
      {present.length > 1 && (
        <Segmented
          tabs
          className="mb-3 !bg-surface"
          label={t.filter}
          value={active}
          onChange={(next) => {
            setFilter(next);
            setEverything(false);
          }}
          options={[
            { value: 'all' as const, label: t.all, count: items.length },
            ...present.map((status) => ({ value: status, label: t.steps[status], count: items.filter((item) => item.status === status).length })),
          ]}
        />
      )}
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {(everything ? shown : shown.slice(0, FIRST)).map(({ event, status }, index) => (
          <li key={`${active}-${event.id}`} className="aj-rise min-w-0" style={{ '--i': Math.min(index, 6) } as React.CSSProperties}>
            <EventCard event={event} lang={lang} variant="row" progress={status} saved={mySaved ? mySaved.has(event.id) : null} onToggleSave={() => onToggle(event.id)} />
          </li>
        ))}
      </ul>
      {!everything && shown.length > FIRST && (
        <Button variant="secondary" size="lg" className="mt-3 w-full !bg-surface" onClick={() => setEverything(true)}>
          {t.showAll(shown.length)}
        </Button>
      )}
    </>
  );
}

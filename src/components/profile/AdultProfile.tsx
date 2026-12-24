'use client';

/**
 * Профиль взрослого: родитель, учитель, модератор, админ.
 *
 * Портфолио, цели и «ищу команду» есть только у ученика. Взрослому здесь
 * нужны его школа или дети, предметы, сохранённые события и настройки.
 */

import type { ReactNode } from 'react';
import { Avatar } from '@/components/Avatar';
import { EventMini } from '@/components/EventMini';
import { SectionHead } from '@/components/HomeParts';
import { Icon, type IconName } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { NAV_TEXT } from '@/components/nav';
import { ButtonLink, MoreLink, Skeleton } from '@/components/ui';
import { isRunning } from '@/lib/events';
import { useLang, type Dict } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { pluralEn, pluralRu } from '@/lib/plural';
import { isStaff } from '@/lib/roles';
import { parseSocialLinks } from '@/lib/social';
import { usePublishedEvents, useSavedEvents } from '@/lib/supabase/events';
import { useFamily } from '@/lib/supabase/family';
import { useMySchool } from '@/lib/supabase/schools';
import type { SchoolProfile } from '@/lib/supabase/useSchoolAuth';
import { OwnHero, ProfileShell } from './OwnHero';
import { AboutCard, InterestsCard, ProfileCard, SocialsCard } from './ProfileParts';

const TEXT: Dict<{
  settings: string;
  notifications: string;
  change: string;
  choose: string;
  school: string;
  schoolNone: string;
  schoolConnect: string;
  schoolPending: string;
  students: (n: number) => string;
  subjects: string;
  subjectsEmpty: string;
  children: string;
  childrenEmpty: string;
  childAdd: string;
  grade: (n: number) => string;
  saved: string;
  savedSub: string;
}> = {
  ru: {
    settings: 'Настройки',
    notifications: 'Уведомления',
    change: 'Изменить',
    choose: 'Выбрать',
    school: 'Школа',
    schoolNone: 'Подключите школу, и события можно будет рекомендовать классам, а потом видеть, сколько учеников откликнулось.',
    schoolConnect: 'Подключить школу',
    schoolPending: 'Ждём подтверждения владельца',
    students: (n) => `${n} ${pluralRu(n, 'ученик', 'ученика', 'учеников')}`,
    subjects: 'Ваши предметы',
    subjectsEmpty: 'Отметьте, что вы ведёте: олимпиады по этим предметам встанут первыми на главной.',
    children: 'Дети',
    childrenEmpty: 'Добавьте ребёнка по коду из его профиля, и здесь появятся его события и сроки.',
    childAdd: 'Добавить ребёнка',
    grade: (n) => `${n} класс`,
    saved: 'Сохранено для себя',
    savedSub: 'напомним за неделю и за день',
  },
  kk: {
    settings: 'Баптаулар',
    notifications: 'Хабарландырулар',
    change: 'Өзгерту',
    choose: 'Таңдау',
    school: 'Мектеп',
    schoolNone: 'Мектепті қосыңыз: сонда іс-шараларды сыныптарға ұсынып, қанша оқушы үн қатқанын көресіз.',
    schoolConnect: 'Мектепті қосу',
    schoolPending: 'Мектеп иесінің растауын күтіп тұр',
    students: (n) => `${n} оқушы`,
    subjects: 'Сіздің пәндеріңіз',
    subjectsEmpty: 'Қай пәнді жүргізетініңізді белгілеңіз: солардың олимпиадалары басты бетте бірінші тұрады.',
    children: 'Балалар',
    childrenEmpty: 'Баланы оның профиліндегі код арқылы қосыңыз, сонда іс-шаралары мен мерзімдері осында шығады.',
    childAdd: 'Баланы қосу',
    grade: (n) => `${n}-сынып`,
    saved: 'Өзіңіз үшін сақталған',
    savedSub: 'бір апта және бір күн бұрын еске саламыз',
  },
  en: {
    settings: 'Settings',
    notifications: 'Notifications',
    change: 'Edit',
    choose: 'Choose',
    school: 'School',
    schoolNone: 'Connect a school to recommend events to classes and see how many students respond.',
    schoolConnect: 'Connect a school',
    schoolPending: 'Waiting for the owner to confirm',
    students: (n) => `${n} ${pluralEn(n, 'student', 'students')}`,
    subjects: 'Your subjects',
    subjectsEmpty: 'Mark what you teach: olympiads in these subjects will come first on your home page.',
    children: 'Children',
    childrenEmpty: 'Add your child with the code from their profile to see their events and deadlines here.',
    childAdd: 'Add a child',
    grade: (n) => `Grade ${n}`,
    saved: 'Saved for yourself',
    savedSub: 'we remind you a week and a day before',
  },
};

const ROW =
  'flex min-h-15 items-center gap-3.5 rounded-[18px] p-2 pr-3 outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand';

export function AdultProfile({ profile }: { profile: SchoolProfile }) {
  const lang = useLang();
  const t = TEXT[lang];
  const teacher = profile.role === 'teacher';
  const events = usePublishedEvents();
  const { ids: savedIds } = useSavedEvents();
  const saved = (events ?? [])
    .filter((event) => savedIds?.has(event.id) && isRunning(event))
    .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline));
  const subjects = profile.interests ?? [];
  const socials = parseSocialLinks(profile.social_links);
  const edit = (anchor: string, label = t.change) => (
    <MoreLink href={`/profile/edit#${anchor}`} className="-my-2">
      {label}
    </MoreLink>
  );
  const links: { href: string; icon: IconName; label: string }[] = [
    ...(isStaff(profile.role) ? [{ href: '/admin', icon: 'columns' as const, label: NAV_TEXT[lang].overview }] : []),
    { href: '/settings/notifications', icon: 'bell', label: t.notifications },
    { href: '/settings', icon: 'settings', label: t.settings },
  ];

  return (
    <ProfileShell>
      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <OwnHero profile={profile} />
          {teacher &&
            (subjects.length > 0 ? (
              <InterestsCard title={t.subjects} ids={subjects} aside={edit('interests')} />
            ) : (
              <ProfileCard title={t.subjects} aside={edit('interests', t.choose)}>
                <p className="mt-2 max-w-[60ch] text-pretty text-[15px] leading-snug text-ink-2">{t.subjectsEmpty}</p>
              </ProfileCard>
            ))}
          {saved.length > 0 && (
            <section className="pt-4">
              <SectionHead title={t.saved} sub={t.savedSub} link={saved.length > 4 ? { href: '/events?mine=1', label: saved.length } : undefined} />
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {saved.slice(0, 4).map((event) => (
                  <EventMini key={event.id} event={event} lang={lang} />
                ))}
              </div>
            </section>
          )}
          {/* Раньше взрослым предлагали рассказ о себе и соцсети. Заполненное остаётся на виду, нового не просим. */}
          {profile.bio && <AboutCard bio={profile.bio} aside={edit('basics')} />}
          {socials.length > 0 && <SocialsCard links={socials} aside={edit('contacts')} />}
        </div>

        <div className="space-y-4">
          {profile.role === 'parent' ? <ChildrenCard /> : <SchoolCard teacher={teacher} />}
          <nav aria-label={t.settings} className="rounded-[var(--radius-card)] bg-surface p-3">
            {links.map((link) => (
              <LinkRow key={link.href} href={link.href} icon={link.icon} title={link.label} />
            ))}
          </nav>
        </div>
      </div>
    </ProfileShell>
  );
}

function LinkRow({ href, icon, face, title, text }: { href: string; icon?: IconName; face?: ReactNode; title: string; text?: string | null }) {
  return (
    <Link href={href} data-press className={ROW}>
      {face ?? (
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-surface-2 text-ink">
          <Icon name={icon!} size={20} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[15px] font-bold leading-snug text-ink [overflow-wrap:anywhere]">{title}</span>
        {text && <span className="block text-[13.5px] leading-snug text-ink-3">{text}</span>}
      </span>
      <Icon name="chevron-right" size={18} className="shrink-0 text-ink-3" />
    </Link>
  );
}

function ChildrenCard() {
  const t = TEXT[useLang()];
  const { members } = useFamily();
  return (
    <ProfileCard title={t.children}>
      {members === null ? (
        <Skeleton className="mt-3 h-16 rounded-[18px]" />
      ) : members.length === 0 ? (
        <>
          <p className="mt-2 text-pretty text-[15px] leading-snug text-ink-2">{t.childrenEmpty}</p>
          <ButtonLink href="/family?add=1" variant="soft" className="mt-4">
            <Icon name="key" size={18} />
            {t.childAdd}
          </ButtonLink>
        </>
      ) : (
        <ul className="-mx-2 -mb-2 mt-2">
          {members.map((child) => (
            <li key={child.id}>
              <LinkRow
                href="/family"
                face={<Avatar name={child.name} colorId={child.avatarColor} size={48} />}
                title={child.name}
                text={child.grade ? t.grade(child.grade) : null}
              />
            </li>
          ))}
        </ul>
      )}
    </ProfileCard>
  );
}

/** Учителю без школы предлагаем подключить. Модератору она не нужна, поэтому пустой карточки нет. */
function SchoolCard({ teacher }: { teacher: boolean }) {
  const t = TEXT[useLang()];
  const { school, failed, reload } = useMySchool();
  if (!teacher && !school) return null;
  if (failed) return <LoadFailed onRetry={() => void reload()} />;
  return (
    <ProfileCard title={t.school}>
      {school === undefined ? (
        <Skeleton className="mt-3 h-16 rounded-[18px]" />
      ) : school === null ? (
        <>
          <p className="mt-2 text-pretty text-[15px] leading-snug text-ink-2">{t.schoolNone}</p>
          <ButtonLink href="/school" variant="soft" className="mt-4">
            <Icon name="school" size={18} />
            {t.schoolConnect}
          </ButtonLink>
        </>
      ) : (
        <div className="-mx-2 -mb-2 mt-2">
          <LinkRow
            href="/school"
            icon="school"
            title={school.name}
            text={school.status === 'pending' ? t.schoolPending : [school.city, t.students(school.students)].filter(Boolean).join(' · ')}
          />
        </div>
      )}
    </ProfileCard>
  );
}

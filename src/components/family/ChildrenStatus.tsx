'use client';

/**
 * Страница события глазами родителя: что с этим событием у каждого ребёнка.
 *
 * Свой статус родителю не нужен, заявку подаёт ребёнок. Поэтому вместо шагов
 * «сохранил, подал, участвовал» здесь строка на ребёнка и одно действие:
 * напомнить, если заявки ещё нет, или отправить событие, если ребёнок его
 * не сохранял. Отметить заявку за ребёнка нельзя.
 */

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Button, ButtonLink, Skeleton } from '@/components/ui';
import { daysLeftUntil, formatEventDate, type SchoolEvent } from '@/lib/events';
import { useLang, type Dict } from '@/lib/i18n';
import { fitsGrade } from '@/lib/matching';
import { useLocale } from '@/lib/navigation';
import { SITE_URL } from '@/lib/site';
import { useFamily } from '@/lib/supabase/family';
import { StatusLine, firstName, whatsapp } from './ChildCard';
import { FAMILY_TEXT } from './text';

const TEXT: Dict<{
  title: string;
  notSaved: string;
  notFor: (grade: number) => string;
  send: string;
  sendTo: (name: string) => string;
  message: (name: string, title: string, date: string, url: string) => string;
  none: string;
  failed: string;
  retry: string;
}> = {
  ru: {
    title: 'Что с заявкой',
    notSaved: 'Событие не сохранено',
    notFor: (grade) => `Не для ${grade} класса`,
    send: 'Отправить',
    sendTo: (name) => `Отправить событие в WhatsApp: ${name}`,
    message: (name, title, date, url) => `${name}, посмотри: «${title}», регистрация до ${date}. ${url}`,
    none: 'Свяжите аккаунт с ребёнком, и здесь будет видно, подана ли заявка.',
    failed: 'Статусы детей не загрузились.',
    retry: 'Повторить',
  },
  kk: {
    title: 'Өтінім берілді ме',
    notSaved: 'Іс-шара сақталмаған',
    notFor: (grade) => `${grade}-сыныпқа арналмаған`,
    send: 'Жіберу',
    sendTo: (name) => `Іс-шараны WhatsApp-пен жіберу: ${name}`,
    message: (name, title, date, url) => `${name}, қарашы: «${title}», тіркелу мерзімі: ${date}. ${url}`,
    none: 'Аккаунтты баламен байланыстырыңыз, сонда өтінім берілгені осында көрінеді.',
    failed: 'Балалардың мәртебесі жүктелмеді.',
    retry: 'Қайталау',
  },
  en: {
    title: 'Application status',
    notSaved: 'Event not saved',
    notFor: (grade) => `Not for grade ${grade}`,
    send: 'Send',
    sendTo: (name) => `Send the event on WhatsApp: ${name}`,
    message: (name, title, date, url) => `${name}, take a look: “${title}”, register by ${date}. ${url}`,
    none: 'Link your account with your child to see here whether the application is in.',
    failed: 'Your children’s statuses did not load.',
    retry: 'Try again',
  },
};

export function ChildrenStatus({ event, runs, className = '' }: { event: SchoolEvent; runs: boolean; className?: string }) {
  const lang = useLang();
  const t = TEXT[lang];
  const family = FAMILY_TEXT[lang];
  const locale = useLocale();
  const { members, failed, saves, reload } = useFamily();
  const url = `${SITE_URL}/${locale}/events/${event.id}`;
  const date = formatEventDate(event.registrationDeadline, lang);

  if (failed) {
    return (
      <p role="alert" className={`flex items-center justify-between gap-3 text-[15px] leading-snug text-ink-2 ${className}`}>
        {t.failed}
        <Button variant="secondary" size="sm" onClick={reload} className="tap shrink-0">
          {t.retry}
        </Button>
      </p>
    );
  }
  if (!members) return <Skeleton className={`h-[76px] rounded-[18px] ${className}`} />;
  if (members.length === 0) {
    return (
      <div className={className}>
        <p className="text-pretty text-[15px] leading-snug text-ink-2">{t.none}</p>
        <ButtonLink href="/family?add=1" variant="soft" className="mt-3 w-full">
          <Icon name="userPlus" size={18} />
          {family.add}
        </ButtonLink>
      </div>
    );
  }

  return (
    <section className={className}>
      <h2 className="mb-2 text-[15px] font-bold tracking-normal text-ink">{t.title}</h2>
      <ul>
        {members.map((child) => {
          const status = saves.get(child.id)?.find((save) => save.event.id === event.id)?.status;
          const name = firstName(child.name);
          const wrongGrade = !status && child.grade != null && !fitsGrade(event, child.grade);
          return (
            <li key={child.id} className="flex items-center gap-2.5 py-2 sm:gap-3">
              <Avatar name={child.name} colorId={child.avatarColor} size={42} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px] font-bold leading-tight text-ink">{name}</p>
                {status ? (
                  <StatusLine status={status} days={daysLeftUntil(event.registrationDeadline)} className="mt-0.5 text-[14px]" />
                ) : (
                  <p className="mt-0.5 text-[14px] leading-snug text-ink-3">{wrongGrade ? t.notFor(child.grade!) : t.notSaved}</p>
                )}
              </div>
              {runs && !wrongGrade && (!status || status === 'saved') && (
                <ButtonLink
                  external
                  variant="soft"
                  size="sm"
                  className="tap shrink-0 !px-3"
                  href={whatsapp(status ? family.reminder(name, event.title, date, url) : t.message(name, event.title, date, url))}
                  label={status ? family.remindTo(child.name) : t.sendTo(child.name)}
                >
                  <Icon name="whatsapp" size={17} />
                  {status ? family.remind : t.send}
                </ButtonLink>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

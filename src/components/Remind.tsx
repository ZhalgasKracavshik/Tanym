'use client';

/**
 * «Напомнить о сроке»: у вошедшего одно нажатие, у гостя выбор.
 *
 * Гостя не уводит сразу на вход: событие терялось, а вместе с ним и причина
 * регистрироваться. Он выбирает сам: аккаунт (событие сохранится, как только он
 * войдёт) или запись в календаре телефона, для которой аккаунт не нужен.
 */

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { useStore } from '@/components/StoreProvider';
import { Button, type ButtonVariant } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import { formatEventDate, kkUntil, type SchoolEvent } from '@/lib/events';
import { haptic } from '@/lib/haptics';
import { useLang, type Dict } from '@/lib/i18n';
import Link, { useLocale } from '@/lib/navigation';
import { useSavedEvents } from '@/lib/supabase/events';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { glue } from '@/lib/typo';

export type Remindable = Pick<SchoolEvent, 'id' | 'title' | 'registrationDeadline'>;

const TEXT: Dict<{
  remind: string;
  reminded: string;
  title: string;
  until: (date: string) => string;
  account: string;
  accountText: string;
  calendar: string;
  calendarText: string;
  have: string;
  login: string;
}> = {
  ru: {
    remind: 'Напомнить',
    reminded: 'Напомним',
    title: 'Как напомнить?',
    until: (date) => `Заявки до ${date}`,
    account: 'Создать аккаунт',
    accountText: 'Событие сохранится, напомним за неделю и за день',
    calendar: 'Добавить в календарь',
    calendarText: 'Без регистрации, напомнит телефон',
    have: 'Уже есть аккаунт?',
    login: 'Войти',
  },
  kk: {
    remind: 'Еске салу',
    reminded: 'Еске саламыз',
    title: 'Қалай еске салайық?',
    until: (date) => `Өтінім ${kkUntil(date)}`,
    account: 'Аккаунт ашу',
    accountText: 'Іс-шара сақталады, бір апта және бір күн бұрын еске саламыз',
    calendar: 'Күнтізбеге қосу',
    calendarText: 'Тіркелусіз, телефон еске салады',
    have: 'Аккаунт бар ма?',
    login: 'Кіру',
  },
  en: {
    remind: 'Remind me',
    reminded: 'Reminder set',
    title: 'How should we remind you?',
    until: (date) => `Apply by ${date}`,
    account: 'Create an account',
    accountText: 'We keep the event and remind you a week and a day before',
    calendar: 'Add to calendar',
    calendarText: 'No sign-up, your phone reminds you',
    have: 'Already have an account?',
    login: 'Log in',
  },
};

/** Две дороги к напоминанию для того, кто ещё не вошёл. */
function GuestReminder({ event, open, onClose }: { event: Remindable; open: boolean; onClose: () => void }) {
  const lang = useLang();
  const locale = useLocale();
  const { keepEvent } = useStore();
  const t = TEXT[lang];
  const next = `?next=${encodeURIComponent(`/events/${event.id}`)}`;
  const keep = () => keepEvent(event.id);
  const row =
    'flex items-center gap-3.5 rounded-[20px] p-3.5 text-left outline-none [--press:.98] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t.title}
      description={
        <>
          <span className="line-clamp-2 font-semibold text-ink">{glue(event.title)}</span>
          {t.until(formatEventDate(event.registrationDeadline, lang))}
        </>
      }
      width={420}
    >
      <div className="flex flex-col gap-2.5">
        <Link href={`/register${next}`} onClick={keep} data-press className={`${row} bg-marker text-on-marker hover:bg-brand-strong`}>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/20">
            <Icon name="bell" size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-bold">{t.account}</span>
            <span className="mt-0.5 block text-[13.5px] leading-snug opacity-90">{t.accountText}</span>
          </span>
          <Icon name="chevron-right" size={20} className="shrink-0" />
        </Link>
        <a href={`/api/events/${event.id}/calendar?lang=${locale}`} onClick={onClose} data-press className={`${row} bg-surface-2 text-ink hover:bg-line`}>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-surface text-brand-ink">
            <Icon name="calendarPlus" size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-bold">{t.calendar}</span>
            <span className="mt-0.5 block text-[13.5px] leading-snug text-ink-2">{t.calendarText}</span>
          </span>
          <Icon name="chevron-right" size={20} className="shrink-0 text-ink-3" />
        </a>
        <p className="mt-1 text-center text-[15px] text-ink-2">
          {t.have}{' '}
          <Link
            href={`/login${next}`}
            onClick={keep}
            className="inline-flex min-h-11 items-center rounded-lg px-1 font-bold text-brand-ink outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {t.login}
          </Link>
        </p>
      </div>
    </Sheet>
  );
}

/** Гость ли это: нажатие должно открыть выбор, а не менять «Мои события». */
export function useGuest() {
  const { loading, isSignedIn } = useSchoolAuth();
  return !loading && !isSignedIn;
}

/** Окно выбора для гостя: `ask` вешают на кнопку, `sheet` ставят рядом с ней. */
export function useGuestReminder(event: Remindable) {
  // null — ещё не открывали: в афише таких кнопок десятки, окна им заранее не нужны.
  const [open, setOpen] = useState<boolean | null>(null);
  return {
    ask: () => {
      haptic();
      setOpen(true);
    },
    sheet: open !== null && <GuestReminder event={event} open={open} onClose={() => setOpen(false)} />,
  };
}

export function RemindButton({ event, variant = 'primary', className = '' }: { event: Remindable; variant?: ButtonVariant; className?: string }) {
  const t = TEXT[useLang()];
  const guest = useGuest();
  const { ids, toggle } = useSavedEvents();
  const { ask, sheet } = useGuestReminder(event);
  const saved = Boolean(ids?.has(event.id));
  return (
    <>
      <Button
        variant={saved ? 'secondary' : variant}
        aria-pressed={guest ? undefined : saved}
        aria-haspopup={guest ? 'dialog' : undefined}
        disabled={!guest && ids === null}
        onClick={guest ? ask : () => void toggle(event.id)}
        className={`disabled:!opacity-100 ${className}`}
      >
        <Icon key={saved ? 'on' : 'off'} name={saved ? 'check' : 'bell'} size={18} className={saved ? 'aj-draw text-ok' : ''} />
        {saved ? t.reminded : t.remind}
      </Button>
      {guest && sheet}
    </>
  );
}

'use client';

/**
 * Финал первого входа: три ближайших события под ответы, и сохранить можно
 * сразу здесь. У учителя (с учебным модулем) вместо событий код класса.
 */

import { useEffect, useRef, type CSSProperties, type RefObject } from 'react';
import { CityArt } from '@/components/city/CityArt';
import { EventCard } from '@/components/EventCard';
import { Icon } from '@/components/Icon';
import { NAV_TEXT } from '@/components/nav';
import { useStore } from '@/components/StoreProvider';
import { SuccessCheckMark } from '@/components/SuccessCheckMark';
import { Alert, ButtonLink } from '@/components/ui';
import { ActionBar } from '@/components/ui/ActionBar';
import { CopyButton } from '@/components/ui/CopyButton';
import { celebrate } from '@/lib/celebrate';
import type { SchoolEvent } from '@/lib/events';
import { rankEvents } from '@/lib/matching';
import { LEARNING_ENABLED } from '@/lib/pilot';
import { useSavedEvents } from '@/lib/supabase/events';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { TEXT } from './text';

export function DoneScreen({
  heading,
  leaving,
  events,
  matched,
  teacher,
}: {
  heading: RefObject<HTMLHeadingElement | null>;
  leaving: boolean;
  events: SchoolEvent[];
  matched: SchoolEvent[];
  teacher: { code: string | null; className: string; error: string | null } | null;
}) {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const { profile } = useSchoolAuth();
  const { ids, toggle } = useSavedEvents();
  const mark = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    void celebrate(mark.current);
  }, []);

  // В имени после входа через Google может стоять почта: по ней не здороваемся.
  const name = profile?.name && !profile.name.includes('@') && profile.name !== 'Без имени' ? profile.name.split(' ')[0] : '';
  // Подходящих может быть одно или два: добираем до трёх остальными для этого класса.
  const picks = rankEvents(events, profile?.grade, profile?.interests ?? []).slice(0, 3);
  const lead = leaving ? t.doneRedirect : teacher ? t.doneTeacher : !picks.length ? t.doneEmpty : matched.length ? t.doneStudent : t.doneClosest;

  return (
    <div className="mx-auto flex w-full max-w-[600px] flex-1 flex-col px-4 pb-32 pt-3 sm:px-8 lg:justify-center lg:pb-10">
      <CityArt shot="wide" className="h-32 w-full rounded-[24px] sm:h-44 lg:hidden" />
      {/* Галочка в кружке цвета фона «вырезана» из нижнего края картинки. */}
      <span ref={mark} className="aj-pop relative grid h-[76px] w-[76px] place-items-center self-start rounded-full bg-bg max-lg:-mt-10 max-lg:ml-4 lg:-ml-1.5">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-ok text-surface">
          <SuccessCheckMark size={34} />
        </span>
      </span>
      <h1 ref={heading} tabIndex={-1} className="mt-3 text-balance text-[36px] leading-[1.05] text-ink outline-none sm:text-[44px]">
        {t.doneTitle(teacher ? '' : name)}
      </h1>
      <p role="status" className="mt-2.5 max-w-[52ch] text-pretty text-[16px] leading-relaxed text-ink-2">
        {lead}
      </p>

      {!leaving && teacher?.code && (
        <div className="aj-rise mt-6 rounded-[var(--radius-card)] bg-surface p-5">
          <p className="text-sm font-semibold text-ink-3">{t.studentCode}</p>
          <p className="mt-1 text-[40px] font-extrabold leading-tight tracking-[0.16em] text-ink">{teacher.code}</p>
          <div className="mt-4 flex flex-wrap gap-2 max-sm:*:grow">
            <CopyButton value={teacher.code} label={t.copy} />
            <ButtonLink external variant="soft" href={`https://wa.me/?text=${encodeURIComponent(t.shareText(teacher.className, teacher.code))}`}>
              <Icon name="whatsapp" size={18} />
              {t.share}
            </ButtonLink>
          </div>
        </div>
      )}
      {teacher?.error && (
        <div className="mt-4">
          <Alert>{teacher.error}</Alert>
        </div>
      )}

      {!leaving && !teacher && picks.length > 0 && (
        <ul className="mt-6 space-y-2.5">
          {picks.map((event, order) => (
            <li key={event.id} className="aj-rise" style={{ '--i': order + 2 } as CSSProperties}>
              <EventCard event={event} lang={lang} variant="row" saved={ids ? ids.has(event.id) : false} onToggleSave={() => void toggle(event.id)} />
            </li>
          ))}
        </ul>
      )}

      {!leaving && (
        <ActionBar wide="row">
          <ButtonLink href="/dashboard" size="lg" variant="secondary" className="shrink-0 max-lg:!px-5 lg:order-2 lg:!bg-surface">
            {profile?.role === 'teacher' ? NAV_TEXT[lang].home : t.toHome}
          </ButtonLink>
          <ButtonLink href={teacher && LEARNING_ENABLED ? '/teacher' : '/events'} size="lg" className="min-w-0 max-lg:flex-1 max-lg:!px-4">
            {teacher && LEARNING_ENABLED ? t.toTeacher : t.toEvents}
          </ButtonLink>
        </ActionBar>
      )}
    </div>
  );
}

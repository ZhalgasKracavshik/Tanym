'use client';

/**
 * Достижения ученика: новая заявка и ответы на прежние.
 *
 * Две вкладки вместо длинной страницы: кто пришёл добавить, видит форму,
 * кто пришёл за ответом, видит ответ. Вкладка лежит в адресе, поэтому
 * город ведёт сразу на нужную, а обновление страницы её не сбрасывает.
 */

import { useEffect, useRef, useState } from 'react';
import { CityArt } from '@/components/city/CityArt';
import { Icon, type IconName } from '@/components/Icon';
import { SuccessCheck } from '@/components/motion';
import { BackLink, Badge, Button, ButtonLink, EmptyState } from '@/components/ui';
import { ActionBar } from '@/components/ui/ActionBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Segmented } from '@/components/ui/Segmented';
import { celebrate } from '@/lib/celebrate';
import { CITY_CATEGORIES } from '@/lib/city';
import { buildingShot } from '@/lib/cityShot';
import { dateFormat } from '@/lib/dateFormat';
import { useRouter } from '@/lib/navigation';
import { LEVEL_TITLES, PLACE_TITLES, type AchievementLevel, type AchievementPlace, type AchievementStatus } from '@/lib/portfolio';
import { smooth } from '@/lib/scroll';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import type { Language } from '@/lib/types';
import { useHashTarget } from '@/lib/useHashTarget';
import { copy } from '../copy';
import { labels } from './labels';
import { SubmissionForm } from './SubmissionForm';

export type Category = (typeof CITY_CATEGORIES)[number];
export type View = 'form' | 'history';

/** Что уже известно о достижении, если пришли со страницы события. */
export type FromEvent = { id: string; title: string; category: Category; date: string; organizer: string };

export type Submission = {
  id: string;
  title: string;
  category: string;
  happened_on: string;
  created_at: string;
  status: AchievementStatus;
  points: number;
  review_note: string | null;
  level: AchievementLevel;
  place: AchievementPlace;
  description: string;
  organizer: string | null;
  proof_url: string | null;
};

const STATUS: Record<AchievementStatus, { tone: 'success' | 'accent' | 'danger'; icon: IconName }> = {
  approved: { tone: 'success', icon: 'check' },
  pending: { tone: 'accent', icon: 'clock' },
  rejected: { tone: 'danger', icon: 'alert' },
};

export default function Submissions({
  owner,
  language,
  rows,
  today,
  from,
  fix,
  district,
  start,
}: {
  owner: string;
  language: Language;
  rows: Submission[];
  today: string;
  from?: FromEvent;
  /** Отклонённая заявка, которую пришли исправить. */
  fix?: Submission;
  district?: Category;
  start: View;
}) {
  const t = labels[language];
  const { profile, loading } = useSchoolAuth();
  const router = useRouter();
  const [view, setView] = useState<View>(start);
  const [fixing, setFixing] = useState<Submission | null>(fix ?? null);
  const [sent, setSent] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  // Событие подставляется один раз: следующее достижение уже про другое.
  const [source, setSource] = useState(from);
  const top = useRef<HTMLDivElement>(null);

  // Вышли из аккаунта в другой вкладке: сервер решит, куда вести.
  const gone = !loading && (profile?.id !== owner || profile.role !== 'student');
  useEffect(() => {
    if (gone) router.refresh();
  }, [gone, router]);

  // Вернулись на страницу: ответ администратора мог уже прийти.
  const waiting = rows.some((row) => row.status === 'pending');
  useEffect(() => {
    if (!waiting) return;
    const back = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [waiting, router]);

  // Из профиля ведут прямо на нужную запись: #entry-….
  useHashTarget(view === 'history' && !gone);

  function open(next: View) {
    setView(next);
    if (next === 'history') setFixing(null);
    setSent(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('fix');
    if (next === 'history') url.searchParams.set('view', 'history');
    else url.searchParams.delete('view');
    window.history.replaceState(null, '', url);
  }

  /** Отправлено: адрес больше не ведёт к событию и к заявке, которую исправляли. */
  function forgetSource() {
    setSource(undefined);
    const url = new URL(window.location.href);
    url.searchParams.delete('event');
    url.searchParams.delete('fix');
    window.history.replaceState(null, '', url);
  }

  /** Форма с начала: новая или с данными отклонённой заявки. */
  function compose(row: Submission | null) {
    setFixing(row);
    setRound(round + 1);
    open('form');
    top.current?.scrollIntoView({ block: 'start', behavior: smooth() });
  }

  if (gone) return null;

  return (
    <div ref={top} className="mx-auto max-w-[1180px] scroll-mt-20 px-4 pb-5 pt-2 sm:px-6 lg:pb-8 lg:pt-5">
      <BackLink href="/city">{copy[language].title}</BackLink>
      <PageHeader title={fixing ? t.resubmit : t.heading} text={fixing ? t.resubmitText : view === 'history' ? t.historyIntro : source ? t.fromEvent : t.intro} className="aj-rise mt-3" />

      <Segmented
        tabs
        label={t.heading}
        value={view}
        onChange={open}
        className="mt-6 sm:w-[440px]"
        fill
        options={[
          { value: 'form', label: t.form },
          { value: 'history', label: t.history, count: rows.length || undefined },
        ]}
      />

      <div key={view} role="tabpanel" aria-label={view === 'form' ? t.form : t.history} className="aj-rise mt-5">
        {view === 'history' ? (
          <History language={language} rows={rows} onFix={compose} onNew={() => compose(null)} />
        ) : sent !== null ? (
          <Sent language={language} site={sent} onMore={() => compose(null)} onHistory={() => open('history')} />
        ) : (
          <SubmissionForm
            key={`${fixing?.id ?? 'new'}-${round}`}
            owner={owner}
            language={language}
            today={today}
            district={district}
            from={source}
            fixing={fixing}
            onHistory={() => open('history')}
            onCancel={() => open('history')}
            onSent={(site) => {
              setFixing(null);
              setSent(site);
              forgetSource();
              router.refresh();
              window.scrollTo({ top: 0, behavior: smooth() });
            }}
          />
        )}
      </div>

      {view === 'history' && rows.length > 0 && (
        <ActionBar>
          <Button size="lg" className="w-full" onClick={() => compose(null)}>
            <Icon name="plus" size={20} strokeWidth={2.2} />
            {t.add}
          </Button>
        </ActionBar>
      )}
    </div>
  );
}

function Sent({ language, site, onMore, onHistory }: { language: Language; site: number; onMore: () => void; onHistory: () => void }) {
  const t = labels[language];
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    void celebrate(mark.current);
  }, []);
  return (
    <section role="status" className="mx-auto max-w-[620px] overflow-hidden rounded-[28px] bg-surface text-center">
      <CityArt shot={buildingShot(site)} className="aspect-[16/8]" />
      <div className="px-5 pb-7 sm:px-9 sm:pb-9">
        <span ref={mark} className="aj-pop relative -mt-9 inline-grid h-[72px] w-[72px] place-items-center rounded-full bg-ok text-surface ring-8 ring-surface">
          <SuccessCheck size={34} />
        </span>
        <h2 className="mt-4 text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{t.success}</h2>
        <p className="mx-auto mt-2 max-w-[46ch] text-pretty text-[15px] leading-relaxed text-ink-2">{t.sent}</p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Button size="lg" onClick={onMore}>
            <Icon name="plus" size={20} strokeWidth={2.2} />
            {t.more}
          </Button>
          <Button size="lg" variant="secondary" onClick={onHistory}>
            {t.history}
          </Button>
        </div>
      </div>
    </section>
  );
}

function History({ language, rows, onFix, onNew }: { language: Language; rows: Submission[]; onFix: (row: Submission) => void; onNew: () => void }) {
  const t = labels[language];
  const city = copy[language];
  const dates = dateFormat(language, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

  if (!rows.length) {
    return (
      <EmptyState
        icon="trophy"
        title={t.emptyTitle}
        description={t.emptyText}
        action={
          <Button size="lg" onClick={onNew}>
            <Icon name="plus" size={20} strokeWidth={2.2} />
            {t.add}
          </Button>
        }
      />
    );
  }

  return (
    <>
      <ul className="grid items-start gap-3 lg:grid-cols-2">
        {rows.map((row, i) => {
          const site = CITY_CATEGORIES.findIndex((item) => item === row.category);
          const status = STATUS[row.status];
          return (
            <li key={row.id} id={`entry-${row.id}`} style={{ '--i': Math.min(i, 8) } as React.CSSProperties} className="aj-rise scroll-mt-24 rounded-[24px] bg-surface p-4 sm:p-5">
              <div className="flex gap-4">
                <CityArt shot={buildingShot(Math.max(site, 0))} sizes="96px" className="h-[84px] w-[84px] shrink-0 rounded-[18px]" />
                <div className="min-w-0 flex-1">
                  <Badge tone={status.tone}>
                    <Icon name={status.icon} size={14} strokeWidth={2.2} />
                    {t[row.status]}
                  </Badge>
                  <h2 className="mt-2 text-[17px] font-bold leading-snug text-ink [overflow-wrap:anywhere]">{row.title}</h2>
                  <p className="mt-1 text-sm leading-snug text-ink-3">
                    {`${LEVEL_TITLES[row.level][language]}, ${PLACE_TITLES[row.place][language].toLowerCase()}`}
                    <br />
                    <time dateTime={row.happened_on}>{dates.format(new Date(row.happened_on))}</time>
                  </p>
                  {row.status === 'approved' && (
                    <p className="mt-2.5 inline-flex min-h-8 items-center rounded-full bg-gold-soft px-3 text-sm font-bold text-gold-ink">
                      {`+${city.points(row.points)}${site >= 0 ? `, ${city.sites[site]}` : ''}`}
                    </p>
                  )}
                </div>
              </div>
              {row.review_note && (
                <div className="mt-4 rounded-[18px] bg-surface-2 px-4 py-3 text-[15px] leading-snug text-ink">
                  <p className="text-sm font-semibold text-ink-3">{t.note}</p>
                  <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{row.review_note}</p>
                </div>
              )}
              {row.status === 'rejected' && (
                <Button variant="secondary" className="mt-4 w-full sm:w-auto" onClick={() => onFix(row)}>
                  <Icon name="pencil" size={18} />
                  {t.fix}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-6 hidden gap-2.5 lg:flex">
        <Button size="lg" onClick={onNew}>
          <Icon name="plus" size={20} strokeWidth={2.2} />
          {t.add}
        </Button>
        <ButtonLink size="lg" variant="secondary" href="/city" className="!bg-surface hover:!bg-line">
          {t.toCity}
        </ButtonLink>
      </div>
    </>
  );
}

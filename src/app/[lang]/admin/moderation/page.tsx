'use client';

/**
 * Модерация: все заявки одной очередью, от самой давней.
 *
 * Широкий экран: слева очередь, справа заявка целиком, кнопки решения
 * всегда видны внизу карточки. Телефон: очередь, а заявка открывается
 * шторкой. После решения сразу открывается следующая: пачку заявок
 * разбирают, не возвращаясь к списку.
 *
 * Открытая заявка и фильтр лежат в адресе, отметки проверки в памяти
 * вкладки: можно открыть страницу события, вернуться и продолжить.
 */

import { AnimatePresence, motion } from 'framer-motion';
import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { queueChanged } from '@/components/nav';
import { Icon } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { useStore } from '@/components/StoreProvider';
import { Button, ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { confirmAction } from '@/components/ui/Confirm';
import { Segmented } from '@/components/ui/Segmented';
import { Sheet } from '@/components/ui/Sheet';
import { revealFirstError } from '@/components/ui/fields';
import { toast } from '@/components/ui/Toast';
import { daysLeftUntil } from '@/lib/events';
import type { Language } from '@/lib/i18n';
import { useSearchParams } from '@/lib/navigation';
import { achievementPoints } from '@/lib/portfolio';
import { isStaff } from '@/lib/roles';
import { createClient } from '@/lib/supabase/client';
import { eventsChanged } from '@/lib/supabase/events';
import { useSchoolAuth, type SchoolProfile } from '@/lib/supabase/useSchoolAuth';
import { useMedia } from '@/lib/useMedia';
import { AdminShell, agoText, setAddress } from '../parts';
import { DeclineSheet } from './DeclineSheet';
import { AchievementDetails, EventDetails, ItemCover, ListingDetails, MaterialDetails } from './Details';
import { decide, KINDS, loadAchievement, loadQueue, proofUrl, type Item, type Kind, type Queue } from './queue';
import { CHECKS, TEXT, type Check } from './text';

/** Осталось столько дней записи или меньше: в списке видно, что с заявкой стоит поспешить. */
const CLOSING_DAYS = 3;

type Mark = Check | 'verified';
type Marks = Record<string, Mark[]>;
let savedMarks: Marks = {};
function saveMarks(next: Marks): Marks {
  savedMarks = next;
  return next;
}

export default function ModerationPage() {
  return (
    <Suspense fallback={null}>
      <Moderation />
    </Suspense>
  );
}

function Moderation() {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const { profile } = useSchoolAuth();
  const admin = profile?.role === 'admin';
  const allowed = isStaff(profile?.role);
  const [queue, setQueue] = useState<Queue | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(
    (): Promise<Queue | null> =>
      loadQueue(admin).then(
        (fresh) => {
          setQueue(fresh);
          setFailed(false);
          return fresh;
        },
        (error) => {
          console.error('moderation queue:', error);
          setFailed(true);
          return null;
        },
      ),
    [admin],
  );

  useEffect(() => {
    if (!allowed) return;
    void load();
    // Вернулись на вкладку: пока её не было, заявки могли разобрать или прислать новые.
    const back = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [allowed, load]);

  async function refresh() {
    const known = new Set(queue?.items.map((item) => item.id));
    const fresh = await load();
    if (!fresh) toast.error(t.refreshFailed);
    else toast.info(t.fresh(fresh.items.filter((item) => !known.has(item.id)).length));
    queueChanged();
  }

  const count = queue?.items.length ?? 0;
  return (
    <AdminShell
      title={t.title}
      text={queue === null ? '\u00a0' : count > 0 ? t.waiting(count, agoText(queue.items[0].createdAt, lang)) : undefined}
      action={{ label: t.refresh, icon: 'refresh', onClick: () => void refresh() }}
    >
      {(person) =>
        queue === null ? (
          failed ? (
            <LoadFailed onRetry={() => void load()} />
          ) : (
            <Loading />
          )
        ) : count === 0 ? (
          <Cleared today={queue.today} lang={lang} />
        ) : (
          <Board queue={queue} setQueue={setQueue} reload={load} profile={person} lang={lang} />
        )
      }
    </AdminShell>
  );
}

const GRID = 'grid items-start gap-5 lg:grid-cols-[minmax(0,350px)_minmax(0,1fr)]';

function Loading() {
  return (
    <div className={GRID}>
      <div className="space-y-1.5 rounded-[28px] bg-surface p-2.5">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex items-center gap-3.5 p-2">
            <Skeleton className="h-14 w-[76px] shrink-0 !rounded-[14px]" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-3.5 w-1/2" />
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-[28px] bg-surface p-6 max-lg:hidden">
        <Skeleton className="aspect-[16/8] w-full !rounded-[22px]" />
        <Skeleton className="mt-5 h-7 w-2/3" />
        <Skeleton className="mt-3 h-4 w-1/3" />
        <Skeleton className="mt-6 h-40 w-full !rounded-[22px]" />
      </div>
    </div>
  );
}

function Cleared({ today, lang }: { today: Queue['today']; lang: Language }) {
  const t = TEXT[lang];
  const done = today.approved + today.rejected > 0;
  return (
    <EmptyState
      icon="check"
      title={t.empty}
      description={done ? `${t.today(today.approved, today.rejected)} ${t.emptyText}` : t.emptyText}
      action={
        <ButtonLink href="/admin/content" size="lg" variant="soft">
          {t.toContent}
        </ButtonLink>
      }
    />
  );
}

/** Заявка ученика догружается, когда её открыли. undefined: ещё идёт, null: уже рассмотрена. */
function useAchievement(id: string | null) {
  type Loaded = Awaited<ReturnType<typeof loadAchievement>> | 'failed';
  const [state, setState] = useState<{ id: string; data: Loaded } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    loadAchievement(id).then(
      (data) => {
        if (!cancelled) setState({ id, data });
      },
      (error) => {
        console.error('achievement:', error);
        if (!cancelled) setState({ id, data: 'failed' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);
  return {
    data: state && state.id === id ? state.data : undefined,
    retry: () => {
      setState(null);
      setAttempt((n) => n + 1);
    },
  };
}

function Board({
  queue,
  setQueue,
  reload,
  profile,
  lang,
}: {
  queue: Queue;
  setQueue: (next: Queue) => void;
  reload: () => Promise<Queue | null>;
  profile: SchoolProfile;
  lang: Language;
}) {
  const t = TEXT[lang];
  const search = useSearchParams();
  const wide = useMedia('(min-width: 1024px)');
  const bodyRef = useRef<HTMLDivElement>(null);

  const kinds = KINDS.filter((kind) => queue.items.some((item) => item.kind === kind));
  const type: Kind | 'all' = kinds.find((kind) => kind === search.get('type')) ?? 'all';
  const shown = type === 'all' ? queue.items : queue.items.filter((item) => item.kind === type);
  const opened = shown.find((item) => item.id === search.get('item')) ?? null;

  // Пока шторка уезжает, в ней остаётся закрытая заявка.
  const [last, setLast] = useState(opened);
  if (opened && opened !== last) setLast(opened);
  const current = opened ?? (wide ? shown[0] : last);

  const [marks, setMarks] = useState(savedMarks);
  const [missingKey, setMissingKey] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const [busy, setBusy] = useState<'approved' | 'rejected' | null>(null);
  const achievement = useAchievement(current?.kind === 'achievement' ? current.id : null);

  const currentKey = current?.key;
  const currentRef = useRef(currentKey);
  useEffect(() => {
    if (currentRef.current === currentKey) return;
    currentRef.current = currentKey;
    // Другая заявка читается с начала, где бы ни остановились на прежней.
    const body = bodyRef.current;
    if (!body) return;
    const sheet = body.closest('.aj-sheet-body');
    if (sheet) sheet.scrollTop = 0;
    else if (body.getBoundingClientRect().top < 0) body.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [currentKey]);

  const go = (item: string | null) => setAddress({ item });

  function mark(item: Item, name: Mark, on: boolean) {
    const before = marks[item.key] ?? [];
    setMarks(saveMarks({ ...marks, [item.key]: on ? [...before, name] : before.filter((entry) => entry !== name) }));
  }

  async function submit(item: Item, decision: 'approved' | 'rejected', reason?: string) {
    setBusy(decision);
    const outcome = await decide(item, decision, { reviewerId: profile.id, reason, verified: (marks[item.key] ?? []).includes('verified') });
    setBusy(null);
    if (outcome === 'failed') {
      toast.error(t.failed, { duration: 8000 });
      return;
    }
    setDeclining(false);
    queueChanged();
    if (item.kind === 'event') eventsChanged();
    if (outcome === 'gone') {
      const fresh = await reload();
      const same = fresh?.items.find((entry) => entry.kind === item.kind && entry.id === item.id);
      if (fresh && !same) toast.info(t.gone.reviewed, { duration: 7000 });
      else if (same?.kind === 'event' && item.kind === 'event' && same.row.updated_at !== item.row.updated_at) toast.info(t.gone.changed, { duration: 7000 });
      // Заявка на месте и не менялась: базу не устроил вход, а не версия.
      else toast.error(t.failed, { duration: 8000 });
      return;
    }
    toast((decision === 'approved' ? t.approved : t.rejected)[item.kind]);
    // Пока решение записывалось, могли открыть другую заявку: тогда остаёмся на ней.
    if (currentRef.current === item.key) {
      const index = shown.indexOf(item);
      go((shown[index + 1] ?? shown[index - 1])?.id ?? null);
    }
    setQueue({
      ...queue,
      items: queue.items.filter((entry) => entry !== item),
      today: item.kind === 'event' ? { ...queue.today, [decision]: queue.today[decision] + 1 } : queue.today,
    });
  }

  async function decline(item: Item) {
    if (item.kind === 'event' || item.kind === 'achievement') {
      setDeclining(true);
      return;
    }
    if (await confirmAction({ title: t.declineTitle[item.kind], text: t.declineText[item.kind], confirm: t.decline, icon: 'ban' })) {
      await submit(item, 'rejected');
    }
  }

  const loaded = achievement.data && achievement.data !== 'failed' ? achievement.data : null;
  const done = CHECKS.filter((check) => current && (marks[current.key] ?? []).includes(check));
  const left = current?.kind === 'event' ? CHECKS.length - done.length : 0;
  const proven = loaded !== null && Boolean(loaded.row.proof_path || proofUrl(loaded.row.proof_url));

  async function approve(item: Item) {
    if (left > 0) {
      setMissingKey(item.key);
      if (bodyRef.current) revealFirstError(bodyRef.current);
      return;
    }
    if (item.kind === 'achievement') {
      if (!loaded) return;
      const points = t.points(achievementPoints(loaded.row.level, loaded.row.place));
      if (!(await confirmAction({ title: t.confirmTitle, text: t.confirmText(points), confirm: t.confirm, tone: 'primary', icon: 'medal' }))) return;
    }
    await submit(item, 'approved');
  }

  function details(item: Item): ReactNode {
    const author = item.authorId ? queue.authors[item.authorId] : undefined;
    if (item.kind === 'event') {
      return <EventDetails row={item.row} author={author} lang={lang} marks={done} missing={missingKey === item.key} onMark={(check, on) => mark(item, check, on)} />;
    }
    if (item.kind === 'listing') {
      const verified = (marks[item.key] ?? []).includes('verified');
      return <ListingDetails item={item} author={author} lang={lang} verified={verified} onVerified={(on) => mark(item, 'verified', on)} />;
    }
    if (item.kind === 'material') {
      const path = item.row.file_path;
      const fileUrl = path ? createClient().storage.from('archive-materials').getPublicUrl(path).data.publicUrl : null;
      return <MaterialDetails row={item.row} author={author} lang={lang} fileUrl={fileUrl} onExtracted={() => void reload()} />;
    }
    if (achievement.data === 'failed') return <LoadFailed onRetry={achievement.retry} />;
    if (achievement.data === null) {
      return (
        <EmptyState
          icon="check"
          title={t.achievementGone}
          action={
            <Button variant="soft" size="lg" onClick={() => void reload()}>
              {t.refresh}
            </Button>
          }
        />
      );
    }
    if (!loaded) {
      return (
        <div aria-hidden>
          <Skeleton className="aspect-[16/8] w-full !rounded-[22px]" />
          <Skeleton className="mt-5 h-7 w-2/3" />
          <Skeleton className="mt-6 h-32 w-full !rounded-[22px]" />
        </div>
      );
    }
    return <AchievementDetails row={loaded.row} student={loaded.student} lang={lang} />;
  }

  const waiting = current?.kind === 'achievement' && !loaded;
  const body = current && (
    <div key={current.key} ref={bodyRef} className="aj-slide scroll-mt-[92px]">
      {details(current)}
    </div>
  );
  const buttons = current && (
    <>
      <Button size="lg" variant="secondary" className="max-lg:flex-1 max-lg:!px-3" disabled={busy !== null || waiting} onClick={() => void decline(current)}>
        {t.decline}
      </Button>
      <Button
        size="lg"
        variant={left > 0 ? 'soft' : 'primary'}
        className="whitespace-nowrap max-lg:flex-[1.35] max-lg:!px-3 lg:min-w-[210px]"
        loading={busy === 'approved'}
        disabled={busy !== null || waiting || (current.kind === 'achievement' && !proven)}
        onClick={() => void approve(current)}
      >
        {left > 0 ? t.left(left) : t.approve}
      </Button>
    </>
  );
  const position = current ? t.position(Math.max(1, shown.indexOf(current) + 1), Math.max(1, shown.length)) : '';
  const today = queue.today.approved + queue.today.rejected > 0;

  return (
    <>
      {kinds.length > 1 && (
        <Segmented
          tabs
          label={t.filter}
          value={type}
          onChange={(value) => setAddress({ type: value === 'all' ? null : value, item: null })}
          options={[
            { value: 'all' as const, label: t.all, count: queue.items.length },
            ...kinds.map((kind) => ({ value: kind, label: t.kinds[kind], count: queue.items.filter((item) => item.kind === kind).length })),
          ]}
          className="mb-4 !bg-surface lg:mb-5"
        />
      )}

      <div className={GRID}>
        <div className="min-w-0 lg:sticky lg:top-[92px]">
          <ul className="rounded-[28px] bg-surface p-2 lg:max-h-[calc(100dvh-220px)] lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">
            <AnimatePresence initial={false}>
              {shown.map((item) => (
                <motion.li key={`${item.kind}-${item.id}`} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }} className="overflow-clip">
                  <QueueRow item={item} lang={lang} selected={wide && item === current} marked={item.kind === 'event' ? (marks[item.key] ?? []).length : 0} onOpen={() => go(item.id)} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {today && <p className="mt-3 px-4 text-[14px] leading-snug text-ink-3">{t.today(queue.today.approved, queue.today.rejected)}</p>}
        </div>

        {wide && current && (
          <section aria-label={position} className="min-w-0 rounded-[28px] bg-surface">
            <div className="p-6">{body}</div>
            <div className="sticky bottom-0 z-10 flex items-center gap-2.5 rounded-b-[28px] bg-surface px-6 py-4 shadow-[0_-1px_0_var(--line)]">
              <p className="mr-auto min-w-0 pr-4 text-[15px] leading-snug text-ink-3">{position}</p>
              {buttons}
            </div>
          </section>
        )}
      </div>

      {!wide && current && (
        <Sheet open={opened !== null} onClose={() => go(null)} title={position} width={640} footer={<div className="flex gap-2.5">{buttons}</div>}>
          {body}
        </Sheet>
      )}

      {current && (
        <DeclineSheet
          itemKey={current.key}
          kind={current.kind === 'achievement' ? 'achievement' : 'event'}
          open={declining}
          busy={busy === 'rejected'}
          lang={lang}
          onClose={() => setDeclining(false)}
          onDecline={(reason) => void submit(current, 'rejected', reason)}
        />
      )}
    </>
  );
}

function QueueRow({ item, lang, selected, marked, onOpen }: { item: Item; lang: Language; selected: boolean; marked: number; onOpen: () => void }) {
  const t = TEXT[lang];
  const days = item.kind === 'event' ? daysLeftUntil(item.row.registration_deadline) : null;
  return (
    <button
      type="button"
      aria-current={selected ? 'true' : undefined}
      onClick={onOpen}
      className={`flex w-full items-center gap-3.5 rounded-[20px] p-2 pr-3 text-left outline-none [--press:.985] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${
        selected ? 'bg-brand-soft' : 'hover:bg-surface-2'
      }`}
    >
      <ItemCover item={item} lang={lang} className="h-14 w-[76px] shrink-0 rounded-[14px]" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[15px] font-bold leading-snug text-ink [overflow-wrap:anywhere]">{item.title}</span>
        <span className={`mt-0.5 block text-[14px] leading-snug ${selected ? 'text-ink-2' : 'text-ink-3'}`}>{t.sent(t.one[item.kind], agoText(item.createdAt, lang))}</span>
        {days !== null && days <= CLOSING_DAYS && <span className={`block text-[14px] font-semibold leading-snug ${days < 0 ? 'text-hot' : 'text-gold-ink'}`}>{t.closing(days)}</span>}
      </span>
      {marked > 0 && (
        <span className="shrink-0 text-[14px] font-bold text-brand-ink">
          {marked}/{CHECKS.length}
        </span>
      )}
      <Icon name="chevron-right" size={18} className="shrink-0 text-ink-3 lg:hidden" />
    </button>
  );
}

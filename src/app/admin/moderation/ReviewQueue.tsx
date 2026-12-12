'use client';

/**
 * Очередь модерации в три колонки: список заявок, карточка выбранной и проверка.
 *
 * Одобрить событие можно, только отметив все четыре пункта проверки: срок
 * совпадает с источником, ссылка ведёт к организатору, нет оплаты вперёд,
 * текст и обложка без нарушений. Это не формальность — одобренное событие
 * может стать «ближайшим дедлайном» у сотен учеников.
 *
 * Отказ — с причиной из готовых вариантов (и своим текстом при желании):
 * автор увидит её на странице «Опубликовать» и сможет исправить.
 *
 * Решение пишется только по той версии события, которую модератор видел
 * (updated_at): автор может править событие, пока оно на проверке, и без
 * этого одобрялась бы уже подменённая ссылка (pilot_event_review_integrity).
 */

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { rowToEvent, type PublishedEventRow } from '@/lib/supabase/events';
import { EVENT_KIND, formatEventDate, gradesLabel } from '@/lib/events';
import { almatyDateIso } from '@/lib/date';
import { normalizeSocialUrl, shortenUrl } from '@/lib/social';
import { EventCover } from '@/components/EventCover';
import { Icon, type IconName } from '@/components/Icon';
import { Skeleton } from '@/components/ui';

type Kind = 'event' | 'listing' | 'material';

interface Item {
  kind: Kind;
  id: string;
  title: string;
  meta: string;
  createdAt: string;
  authorId: string | null;
  event?: PublishedEventRow & { updated_at: string; source_url?: string | null };
  material?: { taskCount: number; hasFile: boolean; extraction: string | null };
}

const KIND: Record<Kind, { label: string; icon: IconName }> = {
  event: { label: 'Событие', icon: 'calendar' },
  listing: { label: 'Объявление', icon: 'backpack' },
  material: { label: 'Материал', icon: 'folder' },
};

const CHECKS = [
  'Срок регистрации совпадает с источником',
  'Ссылка открывается и ведёт к организатору',
  'Нет оплаты вперёд и подозрительных контактов',
  'Текст и обложка без нарушений',
];

const REASONS = ['Срок не подтверждён', 'Нет источника', 'Нарушены правила', 'Дубликат', 'Платное, не указано'];

function when(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'сегодня';
  if (days === 1) return 'вчера';
  return `${days} дн. назад`;
}

export function ReviewQueue({ reviewerId }: { reviewerId: string }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [stats, setStats] = useState({ approved: 0, rejected: 0 });
  const [authors, setAuthors] = useState<Record<string, string>>({});
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<Kind | 'all'>('all');

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    const today = `${almatyDateIso()}T00:00:00+05:00`;
    Promise.all([
      supabase.from('published_events').select('*').eq('status', 'pending').order('created_at'),
      supabase.from('published_listings').select('id, title, author_name, category, created_at, admin_id').eq('status', 'pending'),
      supabase.from('archive_materials').select('id, title, subject, category, created_at, teacher_id, tasks, file_path, extraction_status').eq('status', 'pending'),
      supabase.from('published_events').select('id', { count: 'exact', head: true }).eq('status', 'approved').gte('reviewed_at', today),
      supabase.from('published_events').select('id', { count: 'exact', head: true }).eq('status', 'rejected').gte('reviewed_at', today),
    ]).then(async ([events, listings, materials, approved, rejected]) => {
      if (cancelled) return;
      type Ev = PublishedEventRow & { updated_at: string; admin_id: string | null };
      type Li = { id: string; title: string; author_name: string | null; category: string | null; created_at: string; admin_id: string | null };
      type Ma = {
        id: string;
        title: string;
        subject: string | null;
        category: string | null;
        created_at: string;
        teacher_id: string | null;
        tasks: unknown;
        file_path: string | null;
        extraction_status: string | null;
      };
      const list: Item[] = [
        ...((events.data ?? []) as Ev[]).map((row) => ({
          kind: 'event' as const,
          id: row.id,
          title: row.title,
          meta: row.organizer,
          createdAt: row.created_at ?? '',
          authorId: row.admin_id,
          event: row,
        })),
        ...((listings.data ?? []) as Li[]).map((row) => ({
          kind: 'listing' as const,
          id: row.id,
          title: row.title,
          meta: [row.author_name, row.category].filter(Boolean).join(' · '),
          createdAt: row.created_at,
          authorId: row.admin_id,
        })),
        ...((materials.data ?? []) as Ma[]).map((row) => ({
          kind: 'material' as const,
          id: row.id,
          title: row.title,
          meta: [row.subject, row.category].filter(Boolean).join(' · '),
          createdAt: row.created_at,
          authorId: row.teacher_id,
          material: {
            taskCount: Array.isArray(row.tasks) ? row.tasks.length : 0,
            hasFile: Boolean(row.file_path),
            extraction: row.extraction_status,
          },
        })),
      ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      setItems(list);
      setStats({ approved: approved.count ?? 0, rejected: rejected.count ?? 0 });

      const ids = [...new Set(list.map((item) => item.authorId).filter(Boolean) as string[])];
      if (ids.length) {
        const { data } = await supabase.from('profiles').select('id, name, role').in('id', ids);
        if (!cancelled)
          setAuthors(Object.fromEntries(((data ?? []) as { id: string; name: string }[]).map((row) => [row.id, row.name])));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const shown = useMemo(() => (items ?? []).filter((item) => kindFilter === 'all' || item.kind === kindFilter), [items, kindFilter]);
  const selected = shown.find((item) => `${item.kind}-${item.id}` === selectedId) ?? shown[0] ?? null;

  const statCards: [string, number | string, string][] = [
    ['На проверке', items?.length ?? '–', 'text-gold-ink'],
    ['Одобрено сегодня', stats.approved, 'text-ok'],
    ['Отклонено сегодня', stats.rejected, 'text-hot'],
  ];

  return (
    <div>
      <div className="grid grid-cols-3 gap-2.5">
        {statCards.map(([label, value, tone]) => (
          <div key={label} className="rounded-[var(--radius-card)] border border-line bg-surface p-3 sm:p-4">
            <p className="text-xs text-ink-3">{label}</p>
            <p className={`font-display mt-1 text-2xl font-semibold tabular-nums ${tone}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {(['all', 'event', 'listing', 'material'] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => setKindFilter(kind)}
            className={`h-8 rounded-full px-3 text-xs font-semibold ${
              kindFilter === kind ? 'bg-ink-900 text-bg' : 'bg-surface text-ink-2 ring-1 ring-inset ring-line'
            }`}
          >
            {kind === 'all' ? 'Все типы' : KIND[kind].label}
          </button>
        ))}
      </div>

      {items === null ? (
        <Skeleton className="mt-4 h-72 w-full" />
      ) : shown.length === 0 ? (
        <div className="mt-4 rounded-[var(--radius-card)] border border-dashed border-line-2 p-8 text-center">
          <Icon name="check" size={28} className="mx-auto text-ok" />
          <p className="mt-2 font-semibold text-ink-900">Очередь пуста</p>
          <p className="text-sm text-ink-3">Новые заявки появятся здесь — и счётчиком в меню.</p>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)_300px] lg:items-start">
          <ul className="space-y-2">
            {shown.map((item) => {
              const key = `${item.kind}-${item.id}`;
              const active = selected && `${selected.kind}-${selected.id}` === key;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(key)}
                    className={`flex w-full items-start gap-2.5 rounded-[var(--radius-card)] border p-2.5 text-left transition-colors ${
                      active ? 'border-brand bg-brand-soft/60' : 'border-line bg-surface hover:border-line-2'
                    }`}
                  >
                    {item.event ? (
                      <EventCover type={item.event.type} photo={rowToEvent(item.event).coverUrls?.[0]} iconSize={16} className="h-10 w-10 shrink-0 rounded-lg" />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-ink-2">
                        <Icon name={KIND[item.kind].icon} size={17} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.06em] text-ink-3">
                        {KIND[item.kind].label}
                        <span className="font-normal normal-case tracking-normal">{when(item.createdAt)}</span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-sm font-semibold leading-snug text-ink-900">{item.title}</span>
                      <span className="block truncate text-xs text-ink-3">{(item.authorId && authors[item.authorId]) || item.meta}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {selected && (
            <ReviewDetail
              key={`${selected.kind}-${selected.id}`}
              item={selected}
              author={selected.authorId ? authors[selected.authorId] : undefined}
              reviewerId={reviewerId}
              onDone={() => {
                setSelectedId(null);
                setRefreshKey((value) => value + 1);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

function ReviewDetail({ item, author, reviewerId, onDone }: { item: Item; author?: string; reviewerId: string; onDone: () => void }) {
  const [checks, setChecks] = useState<boolean[]>(CHECKS.map(() => false));
  const [rejecting, setRejecting] = useState(false);
  const [reasons, setReasons] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<false | 'error' | 'changed'>(false);
  const event = item.event ? rowToEvent(item.event) : null;
  const registration = event?.registrationUrl ? normalizeSocialUrl(event.registrationUrl) : null;
  const source = item.event?.source_url ? normalizeSocialUrl(item.event.source_url) : null;
  const href = item.kind === 'event' ? `/events/${item.id}` : item.kind === 'listing' ? `/marketplace/${item.id}` : `/archive/community/${item.id}`;
  const allChecked = item.kind !== 'event' || checks.every(Boolean);

  async function decide(decision: 'approved' | 'rejected') {
    setBusy(true);
    setFailed(false);
    const supabase = createClient();
    let ok = true;
    if (item.kind === 'event') {
      const reason = [...reasons, note.trim()].filter(Boolean).join('. ').slice(0, 500);
      const { data, error } = await supabase
        .from('published_events')
        .update({
          status: decision,
          reviewed_by: reviewerId,
          reviewed_at: new Date().toISOString(),
          rejection_reason: decision === 'rejected' ? reason || null : null,
          ...(decision === 'approved' ? { verified_at: almatyDateIso() } : {}),
        })
        .eq('id', item.id)
        .eq('updated_at', item.event!.updated_at)
        .select('id');
      if (error) ok = false;
      else if (!data || data.length === 0) {
        setBusy(false);
        setFailed('changed');
        return;
      }
    } else {
      const table = item.kind === 'listing' ? 'published_listings' : 'archive_materials';
      // Отказ RLS приходит без ошибки и с нулём строк — это тоже неудача.
      const { data, error } = await supabase.from(table).update({ status: decision }).eq('id', item.id).select('id');
      if (error || !data?.length) ok = false;
    }
    setBusy(false);
    if (!ok) setFailed('error');
    else onDone();
  }

  return (
    <>
      <section className="min-w-0 overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
        {event && <EventCover type={event.type} photo={event.coverUrls?.[0]} iconSize={48} className="aspect-[16/8] w-full" />}
        <div className="p-4">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-ink-3">
            {[KIND[item.kind].label, event ? EVENT_KIND[event.type].ru : null, event ? (event.online ? 'онлайн' : event.location) : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <h2 className="mt-1 text-xl font-bold leading-snug text-ink-900">{item.title}</h2>
          <p className="mt-1 text-sm text-ink-3">
            {event
              ? [event.organizer, gradesLabel(event.grades, 'кл'), event.free ? 'бесплатно' : 'платно'].filter(Boolean).join(' · ')
              : item.meta}
          </p>
          {event && (
            <>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-gold-soft p-3 text-gold-ink">
                  <p className="text-[11px]">Регистрация до — сверь с источником</p>
                  <p className="mt-0.5 font-bold">{formatEventDate(event.registrationDeadline, 'ru')}</p>
                </div>
                <div className="rounded-xl bg-surface-2 p-3">
                  <p className="text-[11px] text-ink-3">Проведение</p>
                  <p className="mt-0.5 font-bold text-ink-900">{formatEventDate(event.startsAt, 'ru')}</p>
                </div>
              </div>
              <ul className="mt-3 space-y-1.5 text-sm">
                {[
                  [registration, 'ссылка на регистрацию'],
                  [source, 'источник'],
                ].map(([url, label]) => (
                  <li key={label} className="flex items-center gap-1.5">
                    <Icon name="link" size={14} className="text-ink-3" />
                    {url ? (
                      <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-brand-ink hover:underline">
                        {shortenUrl(url)}
                      </a>
                    ) : (
                      <span className="font-semibold text-hot">нет</span>
                    )}
                    <span className="text-ink-3">— {label}</span>
                  </li>
                ))}
              </ul>
              {event.description && <p className="mt-3 line-clamp-6 whitespace-pre-line text-sm text-ink-2">{event.description}</p>}
            </>
          )}
          {item.material && <MaterialInfo id={item.id} info={item.material} />}
          <Link href={href} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
            Открыть целиком
            <Icon name="arrow-right" size={14} />
          </Link>
        </div>
      </section>

      <div className="space-y-4">
        <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <h3 className="text-[15px] font-semibold text-ink-900">Проверка</h3>
          {item.kind === 'event' && (
            <ul className="mt-2.5 space-y-2">
              {CHECKS.map((label, index) => (
                <li key={label}>
                  <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-2">
                    <input
                      type="checkbox"
                      checked={checks[index]}
                      onChange={() => setChecks((list) => list.map((value, i) => (i === index ? !value : value)))}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--ok)]"
                    />
                    {label}
                  </label>
                </li>
              ))}
            </ul>
          )}

          {rejecting ? (
            <div className="mt-3">
              <p className="text-xs font-semibold text-ink-900">Причина (автор увидит её и сможет исправить)</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {REASONS.map((reason) => {
                  const on = reasons.includes(reason);
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setReasons((list) => (on ? list.filter((r) => r !== reason) : [...list, reason]))}
                      className={`h-8 rounded-full border px-2.5 text-xs font-semibold ${
                        on ? 'border-hot bg-hot-soft text-hot' : 'border-line-2 text-ink-2'
                      }`}
                    >
                      {reason}
                    </button>
                  );
                })}
              </div>
              {item.kind === 'event' && (
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={2}
                  maxLength={400}
                  placeholder="Своими словами (необязательно)"
                  className="mt-2 w-full rounded-[10px] border border-line-2 bg-raised px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand"
                />
              )}
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => setRejecting(false)} className="h-10 rounded-[var(--radius-control)] bg-surface-2 px-3 text-sm font-semibold text-ink-900">
                  Назад
                </button>
                <button
                  type="button"
                  disabled={busy || (item.kind === 'event' && reasons.length === 0 && !note.trim())}
                  onClick={() => void decide('rejected')}
                  className="h-10 flex-1 rounded-[var(--radius-control)] bg-hot text-sm font-semibold text-bg disabled:opacity-50"
                >
                  Отклонить с причиной
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  disabled={busy || !allChecked}
                  onClick={() => void decide('approved')}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-ok text-sm font-semibold text-bg disabled:opacity-45"
                >
                  <Icon name="check" size={16} />
                  Одобрить
                </button>
                {item.kind !== 'listing' && (
                  <button
                    type="button"
                    onClick={() => setRejecting(true)}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-hot-soft text-sm font-semibold text-hot"
                  >
                    <Icon name="close" size={15} />
                    Отклонить
                  </button>
                )}
              </div>
              {item.kind === 'event' && <p className="mt-2 text-xs text-ink-3">Одобрить можно, когда отмечены все пункты проверки.</p>}
            </>
          )}
          {failed && (
            <p className="mt-2 text-xs font-semibold text-hot">
              {failed === 'changed'
                ? 'Автор изменил событие, пока оно было в очереди. Откройте и проверьте заново.'
                : 'Не сохранилось. Проверьте связь и попробуйте ещё раз.'}
              {failed === 'changed' && (
                <button type="button" onClick={onDone} className="ml-1 underline">
                  Обновить
                </button>
              )}
            </p>
          )}
        </section>

        {author && (
          <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-3">Автор</h3>
            <p className="mt-1 font-semibold text-ink-900">{author}</p>
          </section>
        )}
      </div>
    </>
  );
}

const EXTRACTION_LABEL: Record<string, string> = {
  pending: 'файл разбирается',
  done: 'задания найдены в файле',
  empty: 'в файле не нашлось заданий с коротким ответом',
  failed: 'разобрать файл не получилось',
  unavailable: 'разбор файла выключен',
};

/** Сколько заданий у материала и откуда они; «Разобрать заново» — если файл есть. */
function MaterialInfo({ id, info }: { id: string; info: { taskCount: number; hasFile: boolean; extraction: string | null } }) {
  const [state, setState] = useState(info);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">
      <p className="text-ink-900">
        Заданий для наставника: <span className="font-semibold">{state.taskCount}</span>
        {state.extraction && <span className="text-ink-3"> · {EXTRACTION_LABEL[state.extraction] ?? state.extraction}</span>}
      </p>
      {state.hasFile && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            // Обрыв сети — тоже ответ: иначе кнопка крутилась бы вечно.
            const res = await fetch('/api/archive/extract', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ materialId: id }),
            }).catch(() => null);
            const data = res ? ((await res.json().catch(() => null)) as { status?: string; total?: number } | null) : null;
            setBusy(false);
            setState((current) => ({
              ...current,
              extraction: data?.status ?? 'failed',
              taskCount: data?.total ?? current.taskCount,
            }));
          }}
          className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg bg-raised px-3 text-xs font-semibold text-ink-900 ring-1 ring-inset ring-line disabled:opacity-60"
        >
          <Icon name="sparkles" size={13} />
          {busy ? 'Разбираем файл…' : 'Разобрать файл заново'}
        </button>
      )}
    </div>
  );
}

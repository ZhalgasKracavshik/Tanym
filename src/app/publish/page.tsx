'use client';

/**
 * «Опубликовать» — одна точка входа для всего, что пользователь предлагает.
 *
 * Раньше событие публиковали из афиши, объявление — из «Возможностей»,
 * материал — из архива, и о том, что стало с отправленным, можно было
 * узнать только найдя его снова. Здесь — выбор, что публиковать, и
 * «Мои публикации» со статусом: на проверке, в афише или отклонено с
 * причиной и кнопкой «Исправить».
 */

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { canPropose, isStaff } from '@/lib/roles';
import { Icon, type IconName } from '@/components/Icon';
import { EmptyState, Skeleton } from '@/components/ui';

type Kind = 'event' | 'listing' | 'material';
type Status = 'pending' | 'approved' | 'rejected';

interface Mine {
  id: string;
  kind: Kind;
  title: string;
  status: Status;
  createdAt: string;
  reason?: string | null;
}

const KIND_LABEL: Record<Kind, string> = { event: 'Событие', listing: 'Объявление', material: 'Материал' };
const STATUS: Record<Status, { label: string; icon: IconName; cls: string }> = {
  pending: { label: 'На проверке', icon: 'clock', cls: 'bg-gold-soft text-gold-ink' },
  approved: { label: 'Опубликовано', icon: 'check', cls: 'bg-ok-soft text-ok' },
  rejected: { label: 'Отклонено', icon: 'close', cls: 'bg-hot-soft text-hot' },
};

const hrefOf = (item: Mine) =>
  item.kind === 'event' ? `/events/${item.id}` : item.kind === 'listing' ? `/marketplace/${item.id}` : `/archive/community/${item.id}`;

export default function PublishPage() {
  const { profile, loading } = useSchoolAuth();
  const [mine, setMine] = useState<Mine[] | null>(null);
  const userId = profile?.id ?? null;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const supabase = createClient();
    Promise.all([
      supabase.from('published_events').select('id, title, status, created_at, rejection_reason').eq('admin_id', userId),
      supabase.from('published_listings').select('id, title, status, created_at').eq('admin_id', userId),
      supabase.from('archive_materials').select('id, title, status, created_at').eq('teacher_id', userId),
    ]).then(([events, listings, materials]) => {
      if (cancelled) return;
      type Row = { id: string; title: string; status: Status; created_at: string; rejection_reason?: string | null };
      const map = (rows: unknown, kind: Kind) =>
        ((rows ?? []) as Row[]).map((row) => ({
          id: row.id,
          kind,
          title: row.title,
          status: row.status,
          createdAt: row.created_at,
          reason: row.rejection_reason,
        }));
      setMine(
        [...map(events.data, 'event'), ...map(listings.data, 'listing'), ...map(materials.data, 'material')].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt),
        ),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (loading) return null;
  const role = profile?.role;
  if (!canPropose(role)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState icon="send" title="Публиковать могут ученики, учителя и модераторы" description="Родителям доступна афиша и страница «Дети»." />
      </div>
    );
  }
  const teacherOrStaff = role === 'teacher' || isStaff(role);

  const tiles: { href: string; title: string; text: string; icon: IconName; locked?: string }[] = [
    { href: '/events/new', title: 'Событие', text: 'Олимпиада, конкурс, школьное событие или курс. Появится в афише.', icon: 'calendar' },
    { href: '/marketplace/new', title: 'Объявление', text: 'Кружок, курс, услуга ученика — в разделе «Возможности».', icon: 'backpack' },
    {
      href: '/archive/community/new',
      title: 'Материал в архив',
      text: 'Задания с разбором и PDF. Только для учителей.',
      icon: 'folder',
      locked: teacherOrStaff ? undefined : 'учителям',
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 lg:py-8">
      <p className="text-sm text-ink-3">
        {isStaff(role) ? 'Твои публикации выходят сразу.' : 'Всё, что ты предлагаешь, проверяет модератор — обычно за 1–2 дня.'}
      </p>
      <h1 className="mt-0.5 text-[28px] font-bold tracking-[-0.02em] text-ink-900 sm:text-[32px]">Опубликовать</h1>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {tiles.map((tile) =>
          tile.locked ? (
            <div key={tile.href} className="rounded-[var(--radius-card)] border-2 border-edge bg-surface p-4 opacity-60">
              <div className="flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-2 text-ink-2">
                  <Icon name={tile.icon} size={19} />
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-3">
                  <Icon name="lock" size={11} />
                  {tile.locked}
                </span>
              </div>
              <p className="mt-3 font-semibold text-ink-900">{tile.title}</p>
              <p className="mt-0.5 text-sm text-ink-3">{tile.text}</p>
            </div>
          ) : (
            <Link
              key={tile.href}
              href={tile.href}
              className="group rounded-[var(--radius-card)] border-2 border-edge bg-surface p-4 outline-none transition-colors hover:border-brand hover:bg-brand-soft/40 focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
                <Icon name={tile.icon} size={19} />
              </span>
              <p className="mt-3 flex items-center gap-1 font-semibold text-ink-900">
                {tile.title}
                <Icon name="arrow-right" size={15} className="transition-transform group-hover:translate-x-0.5" />
              </p>
              <p className="mt-0.5 text-sm text-ink-3">{tile.text}</p>
            </Link>
          ),
        )}
      </div>

      <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-5">
        <section>
          <h2 className="mb-3 flex items-baseline gap-2 text-lg font-semibold text-ink-900">
            Мои публикации
            {mine && <span className="text-sm font-normal text-ink-3">{mine.length}</span>}
          </h2>
          {mine === null ? (
            <Skeleton className="h-32 w-full" />
          ) : mine.length === 0 ? (
            <p className="rounded-[var(--radius-card)] border border-dashed border-line-2 p-5 text-sm text-ink-3">
              Пока ничего не отправлено. Знаешь олимпиаду, которой нет в афише? Начни с «Событие».
            </p>
          ) : (
            <ul className="space-y-2">
              {mine.map((item) => {
                const status = STATUS[item.status] ?? STATUS.pending;
                return (
                  <li key={`${item.kind}-${item.id}`} className="rounded-[var(--radius-card)] border-2 border-edge bg-surface p-3.5">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <Link href={hrefOf(item)} className="block truncate font-semibold text-ink-900 hover:underline">
                          {item.title}
                        </Link>
                        <p className="text-xs text-ink-3">
                          {KIND_LABEL[item.kind]} ·{' '}
                          {new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' }).format(new Date(item.createdAt))}
                        </p>
                      </div>
                      <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${status.cls}`}>
                        <Icon name={status.icon} size={12} />
                        {status.label}
                      </span>
                    </div>
                    {item.status === 'rejected' && (
                      <div className="mt-2.5 rounded-xl bg-hot-soft p-3 text-sm text-hot">
                        {item.reason && (
                          <p>
                            <span className="font-semibold">Причина:</span> {item.reason}
                          </p>
                        )}
                        {item.kind === 'event' && (
                          <Link
                            href={hrefOf(item)}
                            className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-hot px-3 text-xs font-semibold text-bg"
                          >
                            <Icon name="pencil" size={13} />
                            Исправить и отправить снова
                          </Link>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="mt-6 rounded-[var(--radius-card)] border-2 border-edge bg-surface p-4 lg:mt-11">
          <h2 className="text-[15px] font-semibold text-ink-900">Как проходит проверка</h2>
          <ol className="mt-3 space-y-3">
            {[
              ['Ты отправляешь', 'Публикацию видишь только ты.'],
              ['Модератор сверяет срок', 'Открывает ссылку и источник. Обычно 1–2 дня.'],
              ['Появляется в афише', 'Если что-то не так — напишем причину, и ты сможешь исправить.'],
            ].map(([title, text], index) => (
              <li key={title} className="flex gap-3">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    index === 0 ? 'bg-gold text-[#2a1e04]' : 'bg-surface-2 text-ink-2'
                  }`}
                >
                  {index + 1}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink-900">{title}</span>
                  <span className="block text-xs text-ink-3">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}

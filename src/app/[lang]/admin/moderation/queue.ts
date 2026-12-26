'use client';

/**
 * Очередь модерации: что ждёт решения и как решение записывается.
 *
 * Все виды заявок лежат в одном списке, от самой давней. Достижения видит
 * только администратор, и до открытия заявки загружаются лишь название и
 * направление: имя ученика и подтверждение нужны только тому, кто проверяет.
 */

import type { IconName } from '@/components/Icon';
import type { ArchiveCategory, ArchiveTaskKind } from '@/lib/archive';
import { almatyDateIso } from '@/lib/date';
import type { AchievementLevel, AchievementPlace } from '@/lib/portfolio';
import type { SchoolRole } from '@/lib/roles';
import { safeExternalUrl } from '@/lib/safeUrl';
import { createClient } from '@/lib/supabase/client';
import type { PublishedEventRow } from '@/lib/supabase/events';
import type { ListingRow } from '@/lib/supabase/listings';

export const KINDS = ['event', 'listing', 'material', 'achievement'] as const;
export type Kind = (typeof KINDS)[number];

export const TABLE: Record<Kind, string> = {
  event: 'published_events',
  listing: 'published_listings',
  material: 'archive_materials',
  achievement: 'portfolio_achievements',
};

export const KIND_ICON: Record<Kind, IconName> = {
  event: 'calendar',
  listing: 'backpack',
  material: 'folder',
  achievement: 'medal',
};

/** Виды заявок, которые разбирает эта роль. */
export const kindsFor = (admin: boolean): Kind[] => KINDS.filter((kind) => admin || kind !== 'achievement');

export type EventRow = PublishedEventRow & { status: string; updated_at: string; admin_id: string | null };

export interface MaterialRow {
  id: string;
  teacher_id: string | null;
  title: string;
  category: ArchiveCategory | null;
  subject: string | null;
  source: string | null;
  description: string | null;
  year: number | null;
  grades: number[] | null;
  tasks: { id: string; kind?: ArchiveTaskKind; prompt: string; answer?: string; unit?: string }[] | null;
  file_path: string | null;
  extraction_status: string | null;
  created_at: string;
}

export interface AchievementRow {
  id: string;
  student_id: string;
  title: string;
  category: string;
  level: AchievementLevel;
  place: AchievementPlace;
  happened_on: string;
  description: string;
  organizer: string | null;
  proof_url: string | null;
  proof_path: string | null;
  created_at: string;
}

interface Common {
  /** Вид, номер и версия: изменилась заявка, и отметки проверки начинаются заново. */
  key: string;
  id: string;
  title: string;
  createdAt: string;
  authorId: string | null;
}

export type Item = Common &
  (
    | { kind: 'event'; row: EventRow }
    | { kind: 'listing'; row: ListingRow }
    | { kind: 'material'; row: MaterialRow }
    | { kind: 'achievement'; row: Pick<AchievementRow, 'id' | 'title' | 'category' | 'created_at'> }
  );

export interface Author {
  name: string;
  role: string;
}

export interface Queue {
  items: Item[];
  authors: Record<string, Author>;
  /** Решения по событиям за сегодня. */
  today: { approved: number; rejected: number };
}

export async function loadQueue(admin: boolean): Promise<Queue> {
  const db = createClient();
  const midnight = `${almatyDateIso()}T00:00:00+05:00`;
  const reviewedToday = (status: string) =>
    db.from('published_events').select('id', { count: 'exact', head: true }).eq('status', status).gte('reviewed_at', midnight);

  const [events, listings, materials, achievements, approved, rejected] = await Promise.all([
    db.from('published_events').select('*').eq('status', 'pending'),
    db.from('published_listings').select('*').eq('status', 'pending'),
    db
      .from('archive_materials')
      .select('id, teacher_id, title, category, subject, source, description, year, grades, tasks, file_path, extraction_status, created_at')
      .eq('status', 'pending'),
    admin ? db.from('portfolio_achievements').select('id, title, category, created_at').eq('status', 'pending') : null,
    reviewedToday('approved'),
    reviewedToday('rejected'),
  ]);
  const error = events.error ?? listings.error ?? materials.error ?? achievements?.error;
  if (error) throw new Error(error.message);

  const items: Item[] = [
    ...((events.data ?? []) as EventRow[]).map((row) => ({
      kind: 'event' as const,
      key: `event-${row.id}-${row.updated_at}`,
      id: row.id,
      title: row.title,
      createdAt: row.created_at ?? '',
      authorId: row.admin_id,
      row,
    })),
    ...((listings.data ?? []) as (ListingRow & { created_at: string })[]).map((row) => ({
      kind: 'listing' as const,
      key: `listing-${row.id}`,
      id: row.id,
      title: row.title,
      createdAt: row.created_at,
      authorId: row.admin_id,
      row,
    })),
    ...((materials.data ?? []) as MaterialRow[]).map((row) => ({
      kind: 'material' as const,
      key: `material-${row.id}`,
      id: row.id,
      title: row.title,
      createdAt: row.created_at,
      authorId: row.teacher_id,
      row,
    })),
    ...((achievements?.data ?? []) as AchievementRow[]).map((row) => ({
      kind: 'achievement' as const,
      key: `achievement-${row.id}`,
      id: row.id,
      title: row.title,
      createdAt: row.created_at,
      authorId: null,
      row,
    })),
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  // Без имён очередь всё равно работает, поэтому их сбой её не роняет.
  const ids = [...new Set(items.map((item) => item.authorId).filter((id) => id !== null))];
  const people = ids.length ? await db.from('profiles').select('id, name, role').in('id', ids) : null;
  const authors = Object.fromEntries(((people?.data ?? []) as (Author & { id: string })[]).map(({ id, name, role }) => [id, { name, role }]));

  return { items, authors, today: { approved: approved.count ?? 0, rejected: rejected.count ?? 0 } };
}

/** Заявка ученика целиком и его имя: запрашиваются, только когда её открыли. */
export async function loadAchievement(id: string): Promise<{ row: AchievementRow; student: string } | null> {
  const db = createClient();
  const { data, error } = await db
    .from('portfolio_achievements')
    .select('id, student_id, title, category, level, place, happened_on, description, organizer, proof_url, proof_path, created_at')
    .eq('id', id)
    .eq('status', 'pending')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as AchievementRow;
  const person = await db.from('profiles').select('name').eq('id', row.student_id).maybeSingle();
  return { row, student: (person.data as { name: string } | null)?.name ?? '' };
}

/** Ссылка на протокол или страницу итогов: только https и без логина внутри. */
export function proofUrl(raw: string | null): URL | null {
  const href = safeExternalUrl(raw);
  if (!href) return null;
  const url = new URL(href);
  return url.protocol === 'https:' && !url.username && !url.password ? url : null;
}

/** ok: записано; gone: заявку изменили или уже рассмотрели; failed: база отказала. */
export type Outcome = 'ok' | 'gone' | 'failed';

export async function decide(
  item: Item,
  decision: 'approved' | 'rejected',
  { reviewer, reason = '', verified = false }: { reviewer: { id: string; role: SchoolRole }; reason?: string; verified?: boolean },
): Promise<Outcome> {
  const db = createClient();
  const approve = decision === 'approved';
  const note = approve ? null : reason.trim() || null;

  const { data, error } = await (item.kind === 'event'
    ? /*
        Решение относится к той версии, которую видел модератор: автор может
        править событие, пока оно на проверке, и без updated_at одобрялась
        бы уже подменённая ссылка (pilot_event_review_integrity).
      */
      db
        .from('published_events')
        .update({
          status: decision,
          reviewed_by: reviewer.id,
          reviewed_at: new Date().toISOString(),
          rejection_reason: note,
          // Дату сверки база принимает только от администратора: с ней одобрение модератора отклонялось целиком.
          ...(approve && reviewer.role === 'admin' ? { verified_at: almatyDateIso() } : {}),
        })
        .eq('id', item.id)
        .eq('updated_at', item.row.updated_at)
        .select('id')
    : item.kind === 'achievement'
      ? // Баллы и автора решения ставит база. Условие pending не даёт второму решению перезаписать первое.
        db.from('portfolio_achievements').update({ status: decision, review_note: note }).eq('id', item.id).eq('status', 'pending').select('id')
      : item.kind === 'material'
        ? db.from('archive_materials').update({ status: decision }).eq('id', item.id).eq('status', 'pending').select('id')
        : approve
          ? db.from('published_listings').update({ status: 'approved', verified }).eq('id', item.id).eq('status', 'pending').select('id')
          : // Статуса «отклонено» у объявлений нет: отказ удаляет заявку.
            db.from('published_listings').delete().eq('id', item.id).eq('status', 'pending').select('id'));

  if (error) {
    console.error('moderation:', error.message);
    return 'failed';
  }
  return data?.length ? 'ok' : 'gone';
}

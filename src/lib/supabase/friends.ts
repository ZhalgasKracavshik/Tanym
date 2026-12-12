'use client';

/**
 * Друзья — клиентская часть.
 *
 * Все чтения и изменения идут через функции базы (миграция …_friends.sql):
 * чужие строки profiles ученику не видны, и что показать о другом ученике,
 * решает база, а не этот файл. Не-другу — имя, класс, аватар и интересы;
 * другу — ещё «О себе», соцсети и (если не закрыты) сохранённые события.
 */

import { useCallback, useEffect, useState } from 'react';
import { createClient } from './client';
import { useSchoolAuth } from './useSchoolAuth';

export type Relation = 'none' | 'outgoing' | 'incoming' | 'friends';

export interface StudentBrief {
  id: string;
  name: string;
  grade: number | null;
  avatar_color: string | null;
  avatar_photo_path: string | null;
  interests: string[];
  relation: Relation;
  /** Число общих интересов (только в поиске). */
  shared?: number;
  /** Когда стали друзьями или когда отправлена заявка (только в my_friends). */
  since?: string;
}

export interface StudentCard extends Omit<StudentBrief, 'shared' | 'since'> {
  cover_style: string | null;
  member_since: string;
  friends_since: string | null;
  bio: string | null;
  social_links: unknown;
  events_visible: boolean;
}

export function describeFriendError(message: string | undefined): string {
  if (!message) return 'Не получилось. Проверь связь и попробуй ещё раз.';
  if (message.includes('rate_limited')) return 'Слишком много заявок за сутки. Попробуй завтра.';
  if (message.includes('not_found')) return 'Ученик не найден или скрыт из поиска.';
  if (message.includes('not_student')) return 'Друзья доступны только ученикам.';
  return 'Не получилось. Проверь связь и попробуй ещё раз.';
}

/** Мои друзья и заявки. reload — после любого действия. */
export function useMyFriends() {
  const { profile } = useSchoolAuth();
  const userId = profile?.role === 'student' ? profile.id : null;
  const [list, setList] = useState<StudentBrief[] | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    createClient()
      .rpc('my_friends')
      .then(({ data }) => {
        if (!cancelled) setList((data ?? []) as StudentBrief[]);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, tick]);

  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { list: userId ? list : [], reload };
}

/** Число входящих заявок — для бейджа в меню. */
export function useIncomingRequests(): number {
  const { profile } = useSchoolAuth();
  const userId = profile?.role === 'student' ? profile.id : null;
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    createClient()
      .from('friendships')
      .select('id', { count: 'exact', head: true })
      .eq('addressee_id', userId)
      .eq('status', 'pending')
      .then(({ count: value }) => {
        if (!cancelled) setCount(value ?? 0);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return userId ? count : 0;
}

export async function searchStudents(q: string, grade: number | null): Promise<StudentBrief[]> {
  const { data } = await createClient().rpc('search_students', { q, only_grade: grade });
  return (data ?? []) as StudentBrief[];
}

export async function friendRequest(target: string, code?: string): Promise<{ ok: true; relation: Relation } | { ok: false; error: string }> {
  const { data, error } = await createClient().rpc('friend_request', { target, code: code ?? null });
  if (error) return { ok: false, error: describeFriendError(error.message) };
  return { ok: true, relation: data as Relation };
}

export async function friendRespond(other: string, accept: boolean): Promise<boolean> {
  const { error } = await createClient().rpc('friend_respond', { other, accept });
  return !error;
}

export async function friendRemove(other: string): Promise<boolean> {
  const { error } = await createClient().rpc('friend_remove', { other });
  return !error;
}

export async function loadStudentCard(target: string, code?: string | null): Promise<StudentCard | null> {
  const { data } = await createClient().rpc('student_card', { target, code: code ?? null });
  const row = (data as StudentCard[] | null)?.[0];
  return row ?? null;
}

export async function studentByCode(code: string): Promise<string | null> {
  const { data } = await createClient().rpc('student_by_code', { code });
  return (data as string | null) ?? null;
}

export async function mutualFriends(target: string): Promise<{ id: string; name: string; avatar_color: string | null; avatar_photo_path: string | null }[]> {
  const { data } = await createClient().rpc('mutual_friends', { target });
  return (data ?? []) as { id: string; name: string; avatar_color: string | null; avatar_photo_path: string | null }[];
}

export async function childFriends(child: string): Promise<{ id: string; name: string; grade: number | null; avatar_color: string | null }[]> {
  const { data } = await createClient().rpc('child_friends', { child });
  return (data ?? []) as { id: string; name: string; grade: number | null; avatar_color: string | null }[];
}

/**
 * Сохранённые события друзей: event_id → кто из друзей их сохранил.
 * RLS отдаёт строки event_saves только тех друзей, кто не закрыл события.
 */
export function useFriendsSaves(friendIds: string[]) {
  const [map, setMap] = useState<Map<string, { userId: string; status: string }[]>>(new Map());
  const key = friendIds.slice().sort().join(',');

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    createClient()
      .from('event_saves')
      .select('event_id, user_id, status')
      .in('user_id', key.split(','))
      .then(({ data }) => {
        if (cancelled) return;
        const next = new Map<string, { userId: string; status: string }[]>();
        for (const row of (data ?? []) as { event_id: string; user_id: string; status: string | null }[]) {
          next.set(row.event_id, [...(next.get(row.event_id) ?? []), { userId: row.user_id, status: row.status ?? 'saved' }]);
        }
        setMap(next);
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return key ? map : new Map<string, { userId: string; status: string }[]>();
}

/** Адрес ссылки-приглашения. */
export function inviteUrl(origin: string, code: string): string {
  return `${origin}/friends/add/${code}`;
}

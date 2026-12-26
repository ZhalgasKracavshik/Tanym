'use client';

/**
 * Друзья — клиентская часть.
 *
 * Все чтения и изменения идут через функции базы (миграция …_friends.sql):
 * чужие строки profiles ученику не видны, и что показать о другом ученике,
 * решает база, а не этот файл. Не-другу — имя, класс, аватар и интересы;
 * другу — ещё «О себе», время на команду, соцсети и (если не закрыты)
 * сохранённые события.
 *
 * Любое действие с заявкой меняет сразу несколько мест: список, число в меню,
 * карточку ученика. Поэтому после него растёт общий счётчик изменений, и все
 * открытые списки перечитываются сами.
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { isUuid } from '@/lib/uuid';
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
  member_since: string;
  friends_since: string | null;
  bio: string | null;
  social_links: unknown;
  events_visible: boolean;
  /** Когда есть время на команду. Поля нет, пока база без миграции …_student_card_team_time.sql. */
  availability?: string | null;
}

export type MutualFriend = Pick<StudentBrief, 'id' | 'name' | 'avatar_color' | 'avatar_photo_path'>;

/** Почему не вышло. Слова подбирает интерфейс на своём языке. */
export type FriendError = 'rate' | 'missing' | 'role' | 'failed';
export type FriendResult = { relation: Relation } | { error: FriendError };

/* --- Общий счётчик изменений ---------------------------------------------- */

let revision = 0;
const listeners = new Set<() => void>();

function changed() {
  revision += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Растёт после каждого действия с дружбой: зависимость для перечитывания. */
export function useFriendsRevision(): number {
  return useSyncExternalStore(subscribe, () => revision, () => 0);
}

/* --- Чтение ---------------------------------------------------------------- */

/** Мои друзья и заявки в обе стороны. list === null — ещё грузим или нет связи. */
export function useMyFriends() {
  const { profile } = useSchoolAuth();
  const userId = profile?.role === 'student' ? profile.id : null;
  const version = useFriendsRevision();
  const [loaded, setLoaded] = useState<{ userId: string; list: StudentBrief[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    createClient()
      .rpc('my_friends')
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) console.error('my_friends:', error.message);
        else setLoaded({ userId, list: (data ?? []) as StudentBrief[] });
        setFailed(Boolean(error));
      });
    return () => {
      cancelled = true;
    };
  }, [userId, version, attempt]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((value) => value + 1);
  }, []);

  const list = loaded && loaded.userId === userId ? loaded.list : null;
  // Сбой обновления не прячет уже показанный список.
  return { list, failed: failed && !list, retry };
}

/*
  Число заявок показывают шапка и меню «Ещё», и обе стоят на странице сразу.
  Запрос у них общий: пока ответ свежий, второй раз базу не спрашиваем.
*/
let incoming: { key: string; at: number; count: PromiseLike<number | null> } | null = null;

function incomingCount(userId: string, version: number): PromiseLike<number | null> {
  const key = `${userId}:${version}`;
  if (incoming?.key !== key || Date.now() - incoming.at > 5_000) {
    const count = createClient()
      .from('friendships')
      .select('id', { count: 'exact', head: true })
      .eq('addressee_id', userId)
      .eq('status', 'pending')
      .then(({ count: value, error }) => (error ? null : (value ?? 0)));
    incoming = { key, at: Date.now(), count };
  }
  return incoming.count;
}

/** Число входящих заявок — для бейджа в меню. */
export function useIncomingRequests(): number {
  const { profile } = useSchoolAuth();
  const userId = profile?.role === 'student' ? profile.id : null;
  const version = useFriendsRevision();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void incomingCount(userId, version).then((value) => {
      if (!cancelled && value !== null) setCount(value);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, version]);

  return userId ? count : 0;
}

/** Поиск по имени; с пустой строкой — «Можешь знать». null — не загрузилось. */
export async function searchStudents(q: string, grade: number | null): Promise<StudentBrief[] | null> {
  const { data, error } = await createClient().rpc('search_students', { q, only_grade: grade });
  if (error) {
    console.error('search_students:', error.message);
    return null;
  }
  return (data ?? []) as StudentBrief[];
}

/** Карточка ученика: null — скрыта или такой нет, 'failed' — нет связи. */
export async function loadStudentCard(target: string, code?: string | null): Promise<StudentCard | null | 'failed'> {
  if (!isUuid(target)) return null;
  const { data, error } = await createClient().rpc('student_card', { target, code: code ?? null });
  if (error) {
    console.error('student_card:', error.message);
    return 'failed';
  }
  return (data as StudentCard[] | null)?.[0] ?? null;
}

export async function studentByCode(code: string): Promise<string | null | 'failed'> {
  const { data, error } = await createClient().rpc('student_by_code', { code });
  if (error) {
    console.error('student_by_code:', error.message);
    return 'failed';
  }
  return (data as string | null) ?? null;
}

export async function mutualFriends(target: string): Promise<MutualFriend[]> {
  if (!isUuid(target)) return [];
  const { data } = await createClient().rpc('mutual_friends', { target });
  return (data ?? []) as MutualFriend[];
}

export async function childFriends(child: string): Promise<{ id: string; name: string; grade: number | null; avatar_color: string | null }[]> {
  const { data } = await createClient().rpc('child_friends', { child });
  return (data ?? []) as { id: string; name: string; grade: number | null; avatar_color: string | null }[];
}

/* --- Действия --------------------------------------------------------------- */

function refusal(message: string): FriendError {
  if (message.includes('rate_limited')) return 'rate';
  if (message.includes('not_found')) return 'missing';
  if (message.includes('not_student')) return 'role';
  console.error('friends:', message);
  return 'failed';
}

async function act(name: string, args: Record<string, unknown>, fallback: Relation): Promise<FriendResult> {
  const { data, error } = await createClient().rpc(name, args);
  if (error) return { error: refusal(error.message) };
  changed();
  return { relation: (data as Relation | null) ?? fallback };
}

/** Заявка в друзья. Если встречная уже есть, база сразу делает вас друзьями. */
export function friendRequest(target: string, code?: string | null): Promise<FriendResult> {
  return act('friend_request', { target, code: code ?? null }, 'outgoing');
}

export function friendRespond(other: string, accept: boolean): Promise<FriendResult> {
  return act('friend_respond', { other, accept }, accept ? 'friends' : 'none');
}

/** Отменить свою заявку или убрать из друзей. */
export function friendRemove(other: string): Promise<FriendResult> {
  return act('friend_remove', { other }, 'none');
}

/* --- События друзей ---------------------------------------------------------- */

const NO_SAVES = new Map<string, { userId: string; status: string }[]>();

/**
 * Сохранённые события друзей: event_id → кто из друзей их сохранил.
 * RLS отдаёт строки event_saves только тех друзей, кто не закрыл события.
 */
export function useFriendsSaves(friendIds: string[]) {
  const [map, setMap] = useState(NO_SAVES);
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

  return key ? map : NO_SAVES;
}

/** Адрес ссылки-приглашения. */
export function inviteUrl(origin: string, code: string): string {
  return `${origin}/friends/add/${code}`;
}

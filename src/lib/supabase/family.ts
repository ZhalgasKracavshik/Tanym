'use client';

/**
 * Связь «родитель — ребёнок» (миграция roles_like_ulagat).
 *
 * Ученик создаёт одноразовый код (create_parent_invite, сутки), родитель
 * вводит его при регистрации или на своей странице (redeem_parent_invite).
 * Дальше родитель видит сохранённые ребёнком события и их статусы, ничего
 * не меняя: политика на event_saves даёт ему только чтение.
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { createClient } from './client';
import { useSchoolAuth } from './useSchoolAuth';
import { rowToEvent, type PublishedEventRow, type SaveStatus } from './events';
import type { SchoolEvent } from '@/lib/events';

export interface FamilyMember {
  id: string;
  name: string;
  grade: number | null;
  avatarColor: string | null;
  linkedAt: string;
}

export interface ChildSave {
  event: SchoolEvent;
  status: SaveStatus;
}

interface BondRow {
  parent_id: string;
  child_id: string;
  created_at: string;
}

/** Отлучились дольше — список перечитываем. */
const STALE_MS = 30_000;

/** Связанные аккаунты: для родителя — дети, для ученика — родители. */
export function useFamily(enabled = true) {
  const { profile } = useSchoolAuth();
  const userId = (enabled && profile?.id) || null;
  const isParent = profile?.role === 'parent';
  const [members, setMembers] = useState<FamilyMember[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [saves, setSaves] = useState<Map<string, ChildSave[]>>(new Map());
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    let cancelled = false;

    async function load() {
      const { data: bonds, error } = await supabase.from('family_bonds').select('parent_id, child_id, created_at');
      if (cancelled) return;
      if (error) {
        console.error('family_bonds:', error.message);
        setFailed(true);
        return;
      }
      setFailed(false);
      const rows = (bonds ?? []) as BondRow[];
      const otherIds = rows.map((row) => (isParent ? row.child_id : row.parent_id));
      if (otherIds.length === 0) {
        setMembers([]);
        setSaves(new Map());
        return;
      }

      const [{ data: people, error: peopleError }, savesResult] = await Promise.all([
        supabase.from('profiles').select('id, name, grade, avatar_color').in('id', otherIds),
        isParent
          ? supabase
              .from('event_saves')
              .select('user_id, status, event:published_events(*)')
              .in('user_id', otherIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (cancelled) return;
      if (peopleError || savesResult.error) {
        console.error('family:', (peopleError ?? savesResult.error)?.message);
        setFailed(true);
        return;
      }

      const byId = new Map(
        ((people ?? []) as { id: string; name: string; grade: number | null; avatar_color: string | null }[]).map(
          (person) => [person.id, person],
        ),
      );
      setMembers(
        rows
          .map((row) => {
            const id = isParent ? row.child_id : row.parent_id;
            const person = byId.get(id);
            return person
              ? { id, name: person.name, grade: person.grade, avatarColor: person.avatar_color, linkedAt: row.created_at }
              : null;
          })
          .filter((member): member is FamilyMember => member !== null),
      );

      const grouped = new Map<string, ChildSave[]>();
      for (const row of (savesResult.data ?? []) as {
        user_id: string;
        status?: SaveStatus;
        event: PublishedEventRow | PublishedEventRow[] | null;
      }[]) {
        // Связь «многие к одному» PostgREST отдаёт объектом, но тип у клиента — массив.
        const eventRow = Array.isArray(row.event) ? row.event[0] : row.event;
        if (!eventRow) continue;
        const list = grouped.get(row.user_id) ?? [];
        list.push({ event: rowToEvent(eventRow), status: row.status ?? 'saved' });
        grouped.set(row.user_id, list);
      }
      for (const list of grouped.values()) {
        list.sort((a, b) => a.event.registrationDeadline.localeCompare(b.event.registrationDeadline));
      }
      setSaves(grouped);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [userId, isParent, version]);

  const reload = useCallback(() => {
    setFailed(false);
    setVersion((value) => value + 1);
  }, []);

  // Вернулись на вкладку: за это время ребёнок мог отметить заявку, а родитель ввести код.
  useEffect(() => {
    let leftAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') leftAt = Date.now();
      else if (leftAt && Date.now() - leftAt > STALE_MS) setVersion((value) => value + 1);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  /** Разорвать связь. Может любая из сторон. */
  const unlink = useCallback(
    async (otherId: string) => {
      if (!userId) return false;
      const supabase = createClient();
      const query = supabase.from('family_bonds').delete();
      const { error } = isParent
        ? await query.eq('parent_id', userId).eq('child_id', otherId)
        : await query.eq('child_id', userId).eq('parent_id', otherId);
      if (!error) reload();
      return !error;
    },
    [userId, isParent, reload],
  );

  const list = userId ? members : null;
  // Сбой обновления не прячет уже показанный список.
  return { members: list, failed: failed && !list, saves, reload, unlink };
}

export interface ParentInvite {
  code: string;
  expiresAt: string;
}

/** Столько код живёт в базе (create_parent_invite). */
const INVITE_LIFE_MS = 24 * 60 * 60 * 1000;
const INVITE_PREFIX = 'altynjol:parent-code:';
const invites = new Map<string, ParentInvite>();
const inviteListeners = new Set<() => void>();

function subscribeInvites(listener: () => void) {
  inviteListeners.add(listener);
  return () => inviteListeners.delete(listener);
}

/** Код, который ещё действует. Один и тот же объект, пока код не сменился. */
function keptInvite(userId: string): ParentInvite | null {
  let kept = invites.get(userId);
  if (!kept) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(INVITE_PREFIX + userId) ?? 'null') as Partial<ParentInvite> | null;
      if (!saved?.code || !saved.expiresAt) return null;
      kept = { code: saved.code, expiresAt: saved.expiresAt };
      invites.set(userId, kept);
    } catch {
      return null;
    }
  }
  return Date.parse(kept.expiresAt) > Date.now() ? kept : null;
}

/**
 * Код для родителя, созданный в этой вкладке.
 *
 * База показывает код один раз, а новый гасит прежний. Поэтому ученик,
 * который вернулся из WhatsApp, должен увидеть отправленный код, а не
 * кнопку «Создать». Код пропадает сам, когда истёк или когда по нему
 * уже привязался родитель.
 */
export function useParentInvite(parents: FamilyMember[] | null) {
  const { profile } = useSchoolAuth();
  const userId = profile?.id ?? null;
  const kept = useSyncExternalStore(
    subscribeInvites,
    () => (userId ? keptInvite(userId) : null),
    () => null,
  );
  const created = kept ? Date.parse(kept.expiresAt) - INVITE_LIFE_MS : 0;
  const used = parents?.some((parent) => Date.parse(parent.linkedAt) > created);

  /** Новый код. Прежний неиспользованный при этом гаснет. */
  const create = useCallback(async (): Promise<boolean> => {
    if (!userId) return false;
    const { data, error } = await createClient().rpc('create_parent_invite').single();
    if (error || !data) {
      console.error('create_parent_invite:', error?.message);
      return false;
    }
    const row = data as { code: string; expires_at: string };
    const next: ParentInvite = { code: row.code, expiresAt: row.expires_at };
    invites.set(userId, next);
    try {
      sessionStorage.setItem(INVITE_PREFIX + userId, JSON.stringify(next));
    } catch {
      // Хранилище закрыто: код доживёт до перезагрузки страницы.
    }
    inviteListeners.forEach((listener) => listener());
    return true;
  }, [userId]);

  return { invite: used ? null : kept, create };
}

/** Родитель добавляет ещё одного ребёнка по коду. Возвращает имя ребёнка или код ошибки. */
export async function redeemParentInvite(code: string): Promise<{ ok: true; childName: string } | { ok: false; error: string }> {
  const { data, error } = await createClient().rpc('redeem_parent_invite', { p_code: code });
  if (error) {
    const known = ['invite_invalid', 'invite_own', 'parents_only'].find((key) => error.message.includes(key));
    if (!known) console.error('redeem_parent_invite:', error.message);
    return { ok: false, error: known ?? 'link_failed' };
  }
  return { ok: true, childName: (data as string | null) ?? '' };
}

/** Код показываем парами по четыре: «7FAF FC61» легче продиктовать. */
export function formatParentCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
}

'use client';

/**
 * Сохранение профиля через PATCH /api/profile.
 *
 * «Сохранено» показывается только после успешного ответа: раньше плашка
 * рисовалась до запроса, и протухшая сессия молча теряла правку.
 * После ответа профиль перечитывается тихо (refresh(true)), без скелетона.
 *
 * background: true — не ждать этого перечитывания. Вызывающий сам кладёт
 * новые поля в профиль (patchProfile) и сразу идёт дальше, а сверка с базой
 * догоняет в фоне. Так «Сохранить» стоит один запрос, а не два подряд.
 *
 * useProfileSwitch — тумблер, который сохраняется сразу: меняется на экране
 * по касанию, а при отказе возвращается и говорит почему.
 */

import { useRef, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import type { Dict } from '@/lib/i18n';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { toast } from '@/components/ui/Toast';

const TEXT: Dict<{ session: string; phone: string; name: string; busy: string; other: string }> = {
  ru: {
    session: 'Вход устарел. Войдите заново, изменения пока не сохранены.',
    phone: 'Проверьте номер телефона, изменения пока не сохранены.',
    name: 'Укажите настоящие имя и фамилию.',
    busy: 'Слишком много попыток подряд. Подождите минуту.',
    other: 'Не получилось сохранить. Проверьте связь и попробуйте ещё раз.',
  },
  kk: {
    session: 'Кіру мерзімі өтті. Қайта кіріңіз, өзгерістер әзірге сақталмады.',
    phone: 'Телефон нөмірін тексеріңіз, өзгерістер әзірге сақталмады.',
    name: 'Шын аты-жөніңізді жазыңыз.',
    busy: 'Тым көп әрекет жасалды. Бір минут күтіңіз.',
    other: 'Сақтау мүмкін болмады. Байланысты тексеріп, қайталап көріңіз.',
  },
  en: {
    session: 'Your session has expired. Sign in again, the changes are not saved yet.',
    phone: 'Check the phone number, the changes are not saved yet.',
    name: 'Enter your real first and last name.',
    busy: 'Too many attempts in a row. Wait a minute.',
    other: 'Could not save. Check your connection and try again.',
  },
};

export function useProfileSave() {
  const { refresh } = useSchoolAuth();
  const t = TEXT[useStore().state.language];
  const [busy, setBusy] = useState(false);

  async function send(remote: Record<string, unknown>): Promise<string | null> {
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(remote),
      });
      if (!res.ok) {
        const code = ((await res.json().catch(() => null)) as { error?: string } | null)?.error;
        if (res.status === 429) return t.busy;
        return code === 'not_authenticated' ? t.session : code === 'invalid_phone' ? t.phone : code === 'invalid_name' ? t.name : t.other;
      }
    } catch {
      return t.other;
    }
    return null;
  }

  /** null — сохранено, иначе текст отказа, который можно сразу показать. */
  async function save(remote: Record<string, unknown>, options: { background?: boolean } = {}): Promise<string | null> {
    setBusy(true);
    const problem = await send(remote);
    if (!problem) {
      const reread = refresh(true);
      if (!options.background) await reread;
    }
    setBusy(false);
    return problem;
  }

  return { save, send, busy };
}

const SWITCHES = {
  notifyLearning: 'notify_learning',
  notifyDigest: 'notify_digest',
  discoverable: 'discoverable',
  friendsSeeEvents: 'friends_see_events',
  friendsVisibleToParents: 'friends_visible_to_parents',
} as const;

export function useProfileSwitch(field: keyof typeof SWITCHES): [boolean, (next: boolean) => void] {
  const { profile, patchProfile } = useSchoolAuth();
  const { send } = useProfileSave();
  // Быстрые переключения туда-обратно уходят по очереди: в базе остаётся последнее.
  const line = useRef<Promise<void>>(Promise.resolve());
  const column = SWITCHES[field];

  function change(next: boolean) {
    patchProfile({ [column]: next });
    line.current = line.current.then(async () => {
      const problem = await send({ [field]: next });
      if (!problem) return;
      patchProfile({ [column]: !next });
      toast.error(problem);
    });
  }

  return [profile?.[column] !== false, change];
}

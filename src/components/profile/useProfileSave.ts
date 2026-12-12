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
 */

import { useState } from 'react';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

export function describeSaveError(code: string | undefined, message?: string): string {
  if (code === 'not_authenticated') return 'Сессия истекла — войдите заново, изменения не сохранены.';
  if (code === 'invalid_phone') return 'Проверьте номер телефона: изменения не сохранены.';
  if (code === 'invalid_name') return message ?? 'Укажите настоящие имя и фамилию.';
  return 'Не удалось сохранить. Проверьте связь и попробуйте ещё раз.';
}

export function useProfileSave() {
  const { refresh } = useSchoolAuth();
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState(0);
  const [busy, setBusy] = useState(false);

  async function save(remote: Record<string, unknown>, options: { background?: boolean } = {}): Promise<boolean> {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(remote),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(describeSaveError(data?.error, data?.message));
        return false;
      }
      if (options.background) void refresh(true);
      else await refresh(true);
      setSavedAt(Date.now());
      return true;
    } catch {
      setError(describeSaveError(undefined));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { save, error, setError, savedAt, busy };
}

'use client';

/**
 * Сохранение профиля через PATCH /api/profile.
 *
 * «Сохранено» показывается только после успешного ответа: раньше плашка
 * рисовалась до запроса, и протухшая сессия молча теряла правку.
 * После ответа профиль перечитывается тихо (refresh(true)), без скелетона.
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

  async function save(remote: Record<string, unknown>): Promise<boolean> {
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
      await refresh(true);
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

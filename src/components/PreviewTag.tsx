'use client';

/**
 * Пометки превью. Ветку на Vercel легко принять за рабочий сайт и наоборот,
 * поэтому у логотипа стоит слово «превью», а на входе сказано, почему Google
 * может увести на рабочий адрес. По рабочему адресу ничего этого нет.
 *
 * Видят их только свои, поэтому текст на одном языке.
 */

import { useSyncExternalStore } from 'react';

const never = () => () => {};
const isPreview = () => /-git-.+\.vercel\.app$/.test(window.location.hostname);
const usePreview = () => useSyncExternalStore(never, isPreview, () => false);

export function PreviewTag() {
  return usePreview() && <span className="absolute left-px top-full mt-[3px] font-sans text-[11px] font-bold leading-none tracking-normal opacity-75">превью</span>;
}

export function PreviewLoginNote() {
  return (
    usePreview() && (
      <p className="mt-4 text-pretty text-sm leading-snug text-ink-2">
        Это превью новой версии. Если после входа через Google открылся старый сайт, адрес превью ещё не добавлен в Supabase (Authentication, URL Configuration). Вход по почте и паролю работает и без этого.
      </p>
    )
  );
}

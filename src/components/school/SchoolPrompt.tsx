'use client';

/**
 * Строка о школе на «Моём пути».
 *
 * Два случая:
 * - человек пришёл по ссылке школы до регистрации (код ждёт в браузере) —
 *   предлагаем закончить присоединение: это и есть «ввести код», только
 *   вводить ничего не нужно;
 * - ученик не в школе — тихая строка «Учитель дал код?», которую можно
 *   скрыть. Без школы всё работает, поэтому это не баннер.
 */

import Link from '@/lib/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { fetchSchoolPreview, useMySchool } from '@/lib/supabase/schools';
import { readPendingSchoolCode, writePendingSchoolCode } from '@/lib/schools';
import { Icon } from '@/components/Icon';

const HIDE_KEY = 'altynjol.schoolPromptHidden';

const noSubscribe = () => () => {};

function readHidden(): boolean {
  try {
    return window.localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
}

export function SchoolPrompt() {
  const { profile } = useSchoolAuth();
  const { school } = useMySchool();
  const [pending, setPending] = useState<{ code: string; name: string; teacher: boolean } | null>(null);
  const storedHidden = useSyncExternalStore(noSubscribe, readHidden, () => true);
  const [hiddenNow, setHidden] = useState(false);
  const hidden = storedHidden || hiddenNow;
  const student = profile?.role === 'student';

  useEffect(() => {
    if (school === undefined) return;
    const code = readPendingSchoolCode();
    if (!code) return;
    // Уже в школе — код больше не нужен.
    if (school) {
      writePendingSchoolCode(null);
      return;
    }
    let cancelled = false;
    fetchSchoolPreview(code).then((preview) => {
      if (cancelled) return;
      if (preview) setPending({ code, name: preview.name, teacher: preview.kind === 'teacher' });
      else writePendingSchoolCode(null);
    });
    return () => {
      cancelled = true;
    };
  }, [school]);

  if (!profile || profile.role === 'parent' || school === undefined || school) return null;

  if (pending) {
    return (
      <Link
        href={`/s/${pending.code}`}
        className="mt-4 flex items-center gap-3 rounded-[var(--radius-card)] border border-brand-200 bg-brand-soft p-4 transition-colors hover:border-brand"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand text-on-brand">
          <Icon name="school" size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-ink-900">{pending.teacher ? 'Осталось подтвердить, что вы учитель' : 'Осталось выбрать класс'}</span>
          <span className="block truncate text-sm text-ink-2">Вы пришли по {pending.teacher ? 'учительской ' : ''}ссылке школы «{pending.name}»</span>
        </span>
        <Icon name="chevron-right" size={18} className="text-ink-3" />
      </Link>
    );
  }

  if (!student || hidden) return null;

  return (
    <div className="mt-4 flex items-center gap-2 text-sm text-ink-3">
      <Icon name="school" size={15} className="shrink-0" />
      <span className="min-w-0 flex-1">
        Учитель дал ссылку или код школы?{' '}
        <Link href="/settings/school" className="font-semibold text-brand-ink hover:underline">
          Ввести
        </Link>
      </span>
      <button
        type="button"
        aria-label="Скрыть"
        onClick={() => {
          setHidden(true);
          try {
            window.localStorage.setItem(HIDE_KEY, '1');
          } catch {
            // без хранилища просто скроем до перезагрузки
          }
        }}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-3 hover:bg-surface-2"
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}

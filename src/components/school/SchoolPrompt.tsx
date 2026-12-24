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
import { fetchSchoolPreview, useMySchool, type MySchool } from '@/lib/supabase/schools';
import { readPendingSchoolCode, writePendingSchoolCode } from '@/lib/schools';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/ui';
import { useLang, type Dict } from '@/lib/i18n';

const HIDE_KEY = 'altynjol.schoolPromptHidden';

const TEXT: Dict<{
  confirmTeacher: string;
  pickClass: string;
  came: (name: string, teacher: boolean) => string;
  ask: string;
  enter: string;
  hide: string;
}> = {
  ru: {
    confirmTeacher: 'Осталось подтвердить, что вы учитель',
    pickClass: 'Осталось выбрать класс',
    came: (name, teacher) => `Вы пришли по ${teacher ? 'учительской ' : ''}ссылке школы «${name}»`,
    ask: 'Учитель дал ссылку или код школы?',
    enter: 'Ввести код',
    hide: 'Скрыть',
  },
  kk: {
    confirmTeacher: 'Мұғалім екеніңізді растау қалды',
    pickClass: 'Сыныпты таңдау қалды',
    came: (name, teacher) => `Сіз «${name}» мектебінің ${teacher ? 'мұғалімдерге арналған ' : ''}сілтемесімен кірдіңіз`,
    ask: 'Мұғалім мектеп сілтемесін не кодын берді ме?',
    enter: 'Кодты енгізу',
    hide: 'Жасыру',
  },
  en: {
    confirmTeacher: 'One step left: confirm you are a teacher',
    pickClass: 'One step left: pick your class',
    came: (name, teacher) => `You came by the ${teacher ? 'teacher ' : ''}link of “${name}”`,
    ask: 'Did a teacher give you a school link or code?',
    enter: 'Enter the code',
    hide: 'Hide',
  },
};

const noSubscribe = () => () => {};

function readHidden(): boolean {
  try {
    return window.localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * onSettled: стало известно, нужна ли строка. Страница ждёт этого, чтобы не
 * подпрыгнуть. true: человек пришёл по ссылке школы и ещё не закончил.
 */
export function SchoolPrompt({ onSettled, school: known }: { onSettled?: (invited: boolean) => void; /** Страница уже спросила о школе. */ school?: MySchool | null }) {
  const t = TEXT[useLang()];
  const { profile } = useSchoolAuth();
  const { school: asked, failed } = useMySchool(known === undefined);
  const school = known === undefined ? asked : known;
  const [pending, setPending] = useState<{ code: string; name: string; teacher: boolean } | null>(null);
  const storedHidden = useSyncExternalStore(noSubscribe, readHidden, () => true);
  const [hiddenNow, setHidden] = useState(false);
  const hidden = storedHidden || hiddenNow;
  const student = profile?.role === 'student';

  useEffect(() => {
    if (school === undefined && !failed) return;
    const code = readPendingSchoolCode();
    // Уже в школе — код больше не нужен.
    if (code && school) writePendingSchoolCode(null);
    if (!code || school !== null) {
      onSettled?.(false);
      return;
    }
    let cancelled = false;
    fetchSchoolPreview(code).then((preview) => {
      if (cancelled) return;
      // Нет связи — код ещё пригодится, стираем только неверный.
      if (preview === null) writePendingSchoolCode(null);
      else if (preview !== 'failed') setPending({ code, name: preview.name, teacher: preview.kind === 'teacher' });
      onSettled?.(Boolean(preview && preview !== 'failed'));
    });
    return () => {
      cancelled = true;
    };
  }, [school, failed, onSettled]);

  if (!profile || profile.role === 'parent' || school === undefined || school) return null;

  if (pending) {
    return (
      <Link
        href={`/s/${pending.code}`}
        className="aj-card aj-rise mt-5 flex items-center gap-3.5 rounded-[var(--radius-card)] bg-brand-soft p-4 outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-brand text-on-brand">
          <Icon name="school" size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-bold text-ink">{pending.teacher ? t.confirmTeacher : t.pickClass}</span>
          <span className="line-clamp-2 text-[14px] leading-snug text-ink-2">{t.came(pending.name, pending.teacher)}</span>
        </span>
        <Icon name="chevron-right" size={20} className="shrink-0 text-ink-3" />
      </Link>
    );
  }

  if (!student || hidden) return null;

  return (
    <div className="mt-3 flex items-center gap-2 text-[15px] text-ink-3">
      <p className="min-w-0 flex-1 leading-snug">
        {t.ask}{' '}
        <Link href="/school" className="tap inline-block font-semibold text-brand-ink hover:underline">
          {t.enter}
        </Link>
      </p>
      <IconButton
        icon="close"
        label={t.hide}
        iconSize={18}
        data-tip-align="end"
        onClick={() => {
          setHidden(true);
          try {
            window.localStorage.setItem(HIDE_KEY, '1');
          } catch {
            // без хранилища просто скроем до перезагрузки
          }
        }}
      />
    </div>
  );
}

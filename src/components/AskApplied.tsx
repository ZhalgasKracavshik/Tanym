'use client';

/**
 * «Заявка подана?», когда ученик вернулся с сайта организатора.
 *
 * Регистрация идёт на чужом сайте, и узнать о ней можно только от самого
 * ученика. Раньше он должен был вспомнить и нажать «Уже подано»: забывал, и
 * напоминания шли по заявке, которая давно отправлена, а «Мой путь» пустовал.
 * Теперь вопрос приходит сам, по одному на каждый уход к организатору.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { CityArt, type CityShot } from '@/components/city/CityArt';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import { toast } from '@/components/ui/Toast';
import { celebrate } from '@/lib/celebrate';
import { eventShot } from '@/lib/cityShot';
import type { SchoolEvent } from '@/lib/events';
import { haptic } from '@/lib/haptics';
import { useLang, type Dict } from '@/lib/i18n';
import { useSavedEvents } from '@/lib/supabase/events';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { glue } from '@/lib/typo';

const TEXT: Dict<{ title: string; text: string; yes: string; notYet: string; remind: string; done: string; undo: string }> = {
  ru: {
    title: 'Заявка подана?',
    text: 'Отметим это в твоём пути и выключим напоминания о сроке.',
    yes: 'Да, подана',
    notYet: 'Ещё нет',
    remind: 'Ещё нет, напомнить',
    done: 'Отметили: заявка подана',
    undo: 'Отменить',
  },
  kk: {
    title: 'Өтінім жіберілді ме?',
    text: 'Мұны жолыңда белгілеп, мерзім туралы еске салғыштарды өшіреміз.',
    yes: 'Иә, жіберілді',
    notYet: 'Әлі жоқ',
    remind: 'Әлі жоқ, еске салу',
    done: 'Белгіледік: өтінім жіберілді',
    undo: 'Болдырмау',
  },
  en: {
    title: 'Did you apply?',
    text: 'We will mark it on your path and stop the reminders for this deadline.',
    yes: 'Yes, I did',
    notYet: 'Not yet',
    remind: 'Not yet, remind me',
    done: 'Marked as applied',
    undo: 'Undo',
  },
};

const KEY = 'aj-left-to-apply';
/** Вернулся раньше — только заглянул: заявку за это время не подают. */
const AWAY_MS = 10_000;
/** Вкладку часто закрывают вместе с сайтом организатора, поэтому спросить можно и на следующий день. */
const KEEP_MS = 3 * 86_400_000;

interface Left {
  userId: string;
  id: string;
  title: string;
  shot: CityShot;
  at: number;
}

function readLeft(): Left | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<Left> | null;
    if (!saved || typeof saved.id !== 'string' || typeof saved.title !== 'string' || typeof saved.at !== 'number') return null;
    return saved as Left;
  } catch {
    return null;
  }
}

function writeLeft(left: Left | null) {
  try {
    if (left) window.localStorage.setItem(KEY, JSON.stringify(left));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Хранилище закрыто: вопроса не будет, отметить заявку можно самому.
  }
}

/** Для кнопки, которая ведёт на сайт организатора: запоминает, куда ушёл ученик. */
export function useLeaveToApply() {
  const { profile } = useSchoolAuth();
  const userId = profile?.role === 'student' ? profile.id : null;
  return useCallback(
    (event: SchoolEvent) => {
      if (userId) writeLeft({ userId, id: event.id, title: event.title, shot: eventShot(event), at: Date.now() });
    },
    [userId],
  );
}

export function AskApplied() {
  const t = TEXT[useLang()];
  const { profile } = useSchoolAuth();
  const { ids, statuses, toggle, setStatus } = useSavedEvents();
  const [left, setLeft] = useState<Left | null>(null);
  const [open, setOpen] = useState(false);
  const userId = profile?.role === 'student' && ids ? profile.id : null;
  // «Отменить» в уведомлении нажимают, когда событие уже в списке: нужна свежая функция.
  const latest = useRef(setStatus);
  useEffect(() => {
    latest.current = setStatus;
  });

  useEffect(() => {
    if (!userId) return;
    let timer = 0;
    const look = () => {
      window.clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      // Полсекунды, чтобы человек сначала узнал страницу, на которую вернулся.
      timer = window.setTimeout(() => {
        const found = readLeft();
        if (!found) return;
        const away = Date.now() - found.at;
        if (away < AWAY_MS) return;
        writeLeft(null);
        const answered = (statuses?.get(found.id) ?? 'saved') !== 'saved';
        if (found.userId !== userId || away > KEEP_MS || answered) return;
        setLeft(found);
        setOpen(true);
      }, 500);
    };
    look();
    document.addEventListener('visibilitychange', look);
    window.addEventListener('focus', look);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('focus', look);
    };
  }, [userId, statuses]);

  if (!left) return null;
  const saved = ids?.has(left.id) ?? false;
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onClose={close} title={t.title} width={420}>
      <div className="flex items-center gap-4">
        <CityArt shot={left.shot} sizes="80px" className="h-20 w-20 shrink-0 rounded-[20px]" />
        <p className="line-clamp-3 min-w-0 text-[17px] font-bold leading-snug text-ink">{glue(left.title)}</p>
      </div>
      <p className="mt-4 text-[15px] leading-relaxed text-ink-2">{t.text}</p>
      <div className="mt-5 flex flex-col gap-2.5">
        <Button
          size="lg"
          onClick={() => {
            close();
            haptic();
            void setStatus(left.id, 'applied');
            // Салют рисуется под окном: ждём, пока оно уедет.
            window.setTimeout(() => void celebrate(), 260);
            toast(t.done, { action: { label: t.undo, onClick: () => void latest.current(left.id, 'saved') } });
          }}
        >
          <Icon name="check" size={19} />
          {t.yes}
        </Button>
        <Button
          size="lg"
          variant="secondary"
          onClick={() => {
            close();
            if (!saved) void toggle(left.id);
          }}
        >
          {saved ? t.notYet : t.remind}
        </Button>
      </div>
    </Sheet>
  );
}

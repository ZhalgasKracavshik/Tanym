'use client';

/**
 * Вопрос перед необратимым действием вместо системного окна браузера.
 *
 * `if (!(await confirmAction({ title: 'Удалить событие?', confirm: 'Удалить' }))) return;`
 *
 * Показывает ConfirmHost, он один на всё приложение (layout.tsx).
 */

import { useState, useSyncExternalStore } from 'react';
import { useStore } from '@/components/StoreProvider';
import { Icon, type IconName } from '@/components/Icon';
import type { Dict } from '@/lib/i18n';
import { Sheet } from './Sheet';
import { Button } from './index';

interface ConfirmOptions {
  title: string;
  /** Что именно: название записи из списка, где похожих много. */
  subject?: string;
  text?: string;
  /** Подпись действия: глагол, а не «Да». */
  confirm: string;
  cancel?: string;
  tone?: 'danger' | 'primary';
  icon?: IconName;
}

type Request = ConfirmOptions & { id: number; resolve: (ok: boolean) => void };

const CANCEL: Dict<string> = { ru: 'Отмена', kk: 'Бас тарту', en: 'Cancel' };

let current: Request | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function publish(next: Request | null) {
  current = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  // Второй вопрос поверх первого не бывает: прежний считается отменённым.
  current?.resolve(false);
  return new Promise((resolve) => publish({ ...options, id: nextId++, resolve }));
}

export function ConfirmHost() {
  const { state } = useStore();
  const request = useSyncExternalStore(subscribe, () => current, () => null);
  // Текст вопроса остаётся на месте, пока окно уезжает.
  const [shown, setShown] = useState<Request | null>(null);
  if (request && request !== shown) setShown(request);
  if (!shown) return null;

  const answer = (ok: boolean) => {
    request?.resolve(ok);
    publish(null);
  };
  const danger = (shown.tone ?? 'danger') === 'danger';

  return (
    <Sheet open={request !== null} onClose={() => answer(false)} title={shown.title} hideHeader role="alertdialog" width={420}>
      <div className="flex flex-col items-center pb-1 pt-4 text-center sm:pt-8">
        <span key={shown.id} className={`aj-pop grid h-16 w-16 place-items-center rounded-[22px] ${danger ? 'bg-hot-soft text-hot' : 'bg-brand-soft text-brand-ink'}`}>
          <Icon name={shown.icon ?? (danger ? 'trash' : 'info')} size={28} />
        </span>
        <p aria-hidden className="mt-5 text-balance text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
          {shown.title}
        </p>
        {shown.subject && <p className="mt-2 text-balance text-[15.5px] font-bold leading-snug text-ink [overflow-wrap:anywhere]">{shown.subject}</p>}
        {shown.text && <p className="mt-2 max-w-[34ch] text-pretty text-[15px] leading-relaxed text-ink-2">{shown.text}</p>}
        <div className="mt-7 flex w-full flex-col gap-2.5 sm:flex-row-reverse">
          <Button size="lg" variant={danger ? 'danger' : 'primary'} className="w-full sm:flex-1" onClick={() => answer(true)}>
            {shown.confirm}
          </Button>
          <Button size="lg" variant="secondary" className="w-full sm:flex-1" data-autofocus onClick={() => answer(false)}>
            {shown.cancel ?? CANCEL[state.language]}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

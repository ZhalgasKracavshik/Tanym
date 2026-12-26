'use client';

/** Полоска над формой: в ней лежит то, что человек не дописал в прошлый раз. */

import type { Dict } from '@/lib/i18n';
import { Icon } from './Icon';
import { useStore } from './StoreProvider';

const TEXT: Dict<{ kept: string; restart: string }> = {
  ru: { kept: 'Здесь ваш черновик', restart: 'Начать заново' },
  kk: { kept: 'Мұнда жобаңыз сақталған', restart: 'Басынан бастау' },
  en: { kept: 'Your draft is here', restart: 'Start over' },
};

export function DraftNote({ onReset, text, action }: { onReset: () => void; text?: string; action?: string }) {
  const { state } = useStore();
  const t = TEXT[state.language];
  return (
    <div className="aj-rise flex min-h-[52px] items-center gap-3 rounded-[18px] bg-brand-soft pl-4 pr-1.5 text-[15px] font-semibold text-brand-ink">
      <Icon name="pencil" size={18} />
      <span className="min-w-0 flex-1">{text ?? t.kept}</span>
      <button type="button" onClick={onReset} className="min-h-11 rounded-full px-3 font-bold underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand">
        {action ?? t.restart}
      </button>
    </div>
  );
}

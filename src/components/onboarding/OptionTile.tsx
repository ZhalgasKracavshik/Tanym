'use client';

import { Icon, type IconName } from '@/components/Icon';
import { haptic } from '@/lib/haptics';

export const TILE = 'relative outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

/** Крупный вариант ответа: значок, название и строка пояснения. */
export function OptionTile({ icon, title, text, active, onClick }: { icon: IconName; title: string; text: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => {
        haptic();
        onClick();
      }}
      className={`flex items-start gap-3.5 rounded-[18px] p-3.5 text-left [--press:.97] ${TILE} ${active ? 'bg-marker text-on-marker' : 'bg-surface text-ink hover:bg-brand-soft'}`}
    >
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[14px] ${active ? 'bg-white/15' : 'bg-surface-2'}`}>
        <Icon name={active ? 'check' : icon} size={20} strokeWidth={active ? 2.6 : undefined} className={active ? 'aj-draw' : ''} />
      </span>
      <span className="flex min-h-10 min-w-0 flex-col justify-center">
        <span className="text-[15px] font-bold leading-snug">{title}</span>
        <span className={`mt-0.5 text-[13px] leading-snug ${active ? '' : 'text-ink-3'}`}>{text}</span>
      </span>
    </button>
  );
}

'use client';

/**
 * Кнопка «светлая ↔ тёмная» — одна на виду в каждой шапке.
 *
 * Идея с 21st.dev (sun/moon toggle с круговым раскрытием): солнце и луна
 * лежат друг на друге и меняются поворотом, а новая тема расходится кругом
 * от места нажатия через View Transitions API. Где API нет или включено
 * «уменьшить движение» — тема просто меняется сразу.
 *
 * «Как в системе» остаётся в меню профиля и в настройках; эта кнопка
 * всегда ставит явную тему, противоположную той, что сейчас на экране.
 */

import type { MouseEvent } from 'react';
import { useStore } from './StoreProvider';
import { useResolvedTheme } from './Switches';
import type { Dict } from '@/lib/i18n';

const TEXT: Dict<{ toLight: string; toDark: string }> = {
  ru: { toLight: 'Включить светлую тему', toDark: 'Включить тёмную тему' },
  kk: { toLight: 'Ашық тақырыпқа ауысу', toDark: 'Қараңғы тақырыпқа ауысу' },
  en: { toLight: 'Switch to light theme', toDark: 'Switch to dark theme' },
};

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { ready: Promise<void> };
};

export function ThemeToggle({ className = '', size = 44 }: { className?: string; size?: number }) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const [resolved, setTheme] = useResolvedTheme();
  const next = resolved === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? t.toLight : t.toDark;

  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    const doc = document as ViewTransitionDocument;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!doc.startViewTransition || reduce) {
      setTheme(next);
      return;
    }

    // Клавиатура даёт clientX/Y = 0 — тогда круг идёт из центра кнопки.
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX || rect.left + rect.width / 2;
    const y = event.clientY || rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    const transition = doc.startViewTransition(() => setTheme(next));
    transition.ready
      .then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' },
        );
      })
      .catch(() => {});
  };

  const icon = Math.round(size * 0.5);
  const drawing = {
    viewBox: '0 0 24 24',
    width: icon,
    height: icon,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    className: 'aj-tt-icon absolute',
  } as const;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      data-tip={label}
      data-tip-align="end"
      data-theme-toggle
      style={{ width: size, height: size }}
      className={`relative shrink-0 rounded-full bg-surface-2 text-ink outline-none [--press:.88] hover:bg-line focus-visible:ring-2 focus-visible:ring-brand ${className}`}
    >
      <span className="absolute inset-0 grid place-items-center overflow-hidden rounded-full">
        {/* Солнце: видно в светлой теме. */}
        <svg {...drawing} data-on={resolved === 'light'}>
          <circle cx="12" cy="12" r="4" fill="#ffc23d" stroke="#e98a00" />
          <path
            stroke="#e98a00"
            d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
          />
        </svg>
        {/* Луна: видна в тёмной теме. */}
        <svg {...drawing} data-on={resolved === 'dark'}>
          <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" fill="currentColor" fillOpacity={0.15} />
          <path d="M17 3.5v2M16 4.5h2" strokeWidth={1.6} />
        </svg>
      </span>
    </button>
  );
}

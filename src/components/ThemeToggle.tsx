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

import { useSyncExternalStore, type MouseEvent } from 'react';
import { useStore } from './StoreProvider';
import { useThemeChoice } from './Switches';
import type { Dict } from '@/lib/i18n';

const TEXT: Dict<{ toLight: string; toDark: string }> = {
  ru: { toLight: 'Включить светлую тему', toDark: 'Включить тёмную тему' },
  kk: { toLight: 'Ашық тақырыпқа ауысу', toDark: 'Қараңғы тақырыпқа ауысу' },
  en: { toLight: 'Switch to light theme', toDark: 'Switch to dark theme' },
};

const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribeSystem(listener: () => void) {
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

/** Какая тема реально на экране: «как в системе» раскрывается через медиазапрос. */
function useResolvedTheme(): ['light' | 'dark', (next: 'light' | 'dark') => void] {
  const [choice, setChoice] = useThemeChoice();
  const systemDark = useSyncExternalStore(
    subscribeSystem,
    () => window.matchMedia(DARK_QUERY).matches,
    () => true,
  );
  const resolved = choice === 'system' ? (systemDark ? 'dark' : 'light') : choice;
  return [resolved, setChoice];
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { ready: Promise<void> };
};

export function ThemeToggle({ className = '', size = 36 }: { className?: string; size?: number }) {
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

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      data-theme-toggle
      style={{ width: size, height: size }}
      className={`aj-theme-toggle relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-2 text-ink outline-none transition-colors duration-150 hover:bg-line-2 focus-visible:ring-2 focus-visible:ring-accent ${className}`}
    >
      {/* Солнце: видно в светлой теме. */}
      <svg
        viewBox="0 0 24 24"
        width={icon}
        height={icon}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        data-on={resolved === 'light'}
        className="aj-tt-icon absolute"
      >
        <circle cx="12" cy="12" r="4" fill="#ffb020" stroke="#ff7a1a" />
        <path
          stroke="#ff7a1a"
          d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
        />
      </svg>
      {/* Луна: видна в тёмной теме. */}
      <svg
        viewBox="0 0 24 24"
        width={icon}
        height={icon}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        data-on={resolved === 'dark'}
        className="aj-tt-icon absolute"
      >
        <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" fill="currentColor" fillOpacity={0.15} />
        <path d="M17 3.5v2M16 4.5h2" strokeWidth={1.6} />
      </svg>
    </button>
  );
}

/** Для экранов без шапки (вход, регистрация, онбординг): кнопка в правом верхнем углу. */
export function FloatingThemeToggle() {
  return (
    <div className="fixed right-4 top-4 z-50 sm:right-6 sm:top-6">
      <ThemeToggle size={40} />
    </div>
  );
}

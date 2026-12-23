'use client';

/**
 * Сегментные переключатели языка и темы.
 *
 * Живут в двух местах — внизу бокового меню и в шторке «Ещё» на телефоне,
 * а тема ещё и в настройках, — поэтому вынесены сюда, чтобы выглядеть
 * везде одинаково.
 */

import { useSyncExternalStore } from 'react';
import { useStore } from './StoreProvider';
import { LANGUAGES } from '@/lib/i18n-shared';
import { applyTheme, readThemeCookie, type ThemeChoice } from '@/lib/theme';
import type { Dict } from '@/lib/i18n';
import { Icon, type IconName } from './Icon';

const TEXT: Dict<{ language: string; theme: string; themes: Record<ThemeChoice, string> }> = {
  ru: { language: 'Язык интерфейса', theme: 'Тема', themes: { light: 'Светлая', dark: 'Тёмная', system: 'Как в системе' } },
  kk: { language: 'Интерфейс тілі', theme: 'Тақырып', themes: { light: 'Ашық', dark: 'Қараңғы', system: 'Жүйедегідей' } },
  en: { language: 'Interface language', theme: 'Theme', themes: { light: 'Light', dark: 'Dark', system: 'System' } },
};

const segment =
  'flex-1 rounded-[9px] px-2 py-1.5 text-xs font-semibold outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-brand-500';
const on = 'bg-raised text-ink-900 shadow-[var(--shadow-1)]';
const off = 'text-ink-500 hover:text-ink-800';

export function LanguageSwitch({ className = '' }: { className?: string }) {
  const { state, setLanguage } = useStore();
  const t = TEXT[state.language];
  return (
    <div className={`flex rounded-xl bg-surface-2 p-0.5 ${className}`} role="group" aria-label={t.language}>
      {LANGUAGES.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => setLanguage(item.id)}
          title={item.title}
          aria-pressed={state.language === item.id}
          className={`${segment} ${state.language === item.id ? on : off}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

/* Тема живёт в cookie, вне React; два переключателя на экране узнают о смене через этот список. */
const themeListeners = new Set<() => void>();
function subscribeTheme(listener: () => void) {
  themeListeners.add(listener);
  return () => themeListeners.delete(listener);
}

/** Текущая тема и смена. Сервер всегда видит «как в системе», браузер — cookie. */
export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const theme = useSyncExternalStore(subscribeTheme, readThemeCookie, () => 'system' as ThemeChoice);
  const set = (choice: ThemeChoice) => {
    applyTheme(choice);
    themeListeners.forEach((listener) => listener());
  };
  return [theme, set];
}

const THEMES: { id: ThemeChoice; icon: IconName }[] = [
  { id: 'light', icon: 'sun' },
  { id: 'dark', icon: 'moon' },
  { id: 'system', icon: 'monitor' },
];

/** Тема. `withLabels` — с подписями (в настройках), иначе только значки. */
export function ThemeSwitch({ withLabels = false, className = '' }: { withLabels?: boolean; className?: string }) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const [theme, setTheme] = useThemeChoice();
  return (
    <div className={`flex rounded-xl bg-surface-2 p-0.5 ${className}`} role="group" aria-label={t.theme}>
      {THEMES.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => setTheme(item.id)}
          title={t.themes[item.id]}
          aria-label={withLabels ? undefined : t.themes[item.id]}
          aria-pressed={theme === item.id}
          className={`${segment} inline-flex items-center justify-center gap-1.5 ${theme === item.id ? on : off}`}
        >
          <Icon name={item.icon} size={15} />
          {withLabels && t.themes[item.id]}
        </button>
      ))}
    </div>
  );
}

const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribeSystem(listener: () => void) {
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

/** Какая тема реально на экране: «как в системе» раскрывается через медиазапрос. */
export function useResolvedTheme(): ['light' | 'dark', (next: ThemeChoice) => void] {
  const [choice, setChoice] = useThemeChoice();
  const systemDark = useSyncExternalStore(
    subscribeSystem,
    () => window.matchMedia(DARK_QUERY).matches,
    () => false,
  );
  return [choice === 'system' ? (systemDark ? 'dark' : 'light') : choice, setChoice];
}

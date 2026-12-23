'use client';

/**
 * Переключатели языка и темы: одни и те же в меню профиля, в шторке «Ещё»,
 * в настройках и на экранах входа.
 */

import { useSyncExternalStore } from 'react';
import { useStore } from './StoreProvider';
import { LANGUAGES } from '@/lib/i18n-shared';
import { applyTheme, readThemeCookie, type ThemeChoice } from '@/lib/theme';
import type { Dict, Language } from '@/lib/i18n';
import type { IconName } from './Icon';
import { Segmented } from './ui/Segmented';

const TEXT: Dict<{ language: string; theme: string; themes: Record<ThemeChoice, string> }> = {
  ru: { language: 'Язык интерфейса', theme: 'Тема', themes: { light: 'Светлая', dark: 'Тёмная', system: 'Как в системе' } },
  kk: { language: 'Интерфейс тілі', theme: 'Тақырып', themes: { light: 'Ашық', dark: 'Қараңғы', system: 'Жүйедегідей' } },
  en: { language: 'Interface language', theme: 'Theme', themes: { light: 'Light', dark: 'Dark', system: 'System' } },
};

interface SwitchProps {
  /** Полные названия вместо сокращений и значков. */
  withLabels?: boolean;
  fill?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export function LanguageSwitch({ withLabels = false, fill, size = 'sm', className }: SwitchProps) {
  const { state, setLanguage } = useStore();
  return (
    <Segmented<Language>
      value={state.language}
      onChange={setLanguage}
      label={TEXT[state.language].language}
      options={LANGUAGES.map((item) => ({ value: item.id, label: withLabels ? item.title : item.label, title: item.title }))}
      tone="soft"
      size={size}
      fill={fill}
      className={className}
    />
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
export function ThemeSwitch({ withLabels = false, fill, size = 'sm', className }: SwitchProps) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const [theme, setTheme] = useThemeChoice();
  return (
    <Segmented<ThemeChoice>
      value={theme}
      onChange={setTheme}
      label={t.theme}
      options={THEMES.map((item) => ({ value: item.id, icon: item.icon, label: withLabels ? t.themes[item.id] : null, title: t.themes[item.id] }))}
      tone="soft"
      size={size}
      fill={fill}
      className={className}
    />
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

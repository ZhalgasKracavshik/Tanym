'use client';

/**
 * Переключатели языка и темы: одни и те же в меню профиля, в шторке «Ещё»,
 * в настройках и на экранах входа.
 */

import { useSyncExternalStore } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useStore } from './StoreProvider';
import { LANGUAGES } from '@/lib/i18n-shared';
import { applyTheme, readThemeCookie, type ThemeChoice } from '@/lib/theme';
import type { Dict, Language } from '@/lib/i18n';
import { Icon, type IconName } from './Icon';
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

/** Язык одной кнопкой: в шапке гостя, где трём кнопкам нет места. */
export function LanguageMenu({ className = '' }: { className?: string }) {
  const { state, setLanguage } = useStore();
  const label = TEXT[state.language].language;
  const current = LANGUAGES.find((item) => item.id === state.language) ?? LANGUAGES[0];
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={`${label}: ${current.title}`}
        className={`grid h-11 min-w-11 shrink-0 place-items-center rounded-full px-2 text-[14px] font-bold text-ink-2 outline-none [--press:.88] hover:bg-surface/60 hover:text-ink focus-visible:ring-2 focus-visible:ring-brand data-[state=open]:bg-surface data-[state=open]:text-ink ${className}`}
      >
        {current.label}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} collisionPadding={12} className="aj-popover z-[70] w-48 origin-top-right rounded-[22px] bg-raised p-1.5">
          <DropdownMenu.RadioGroup value={state.language} onValueChange={(next) => setLanguage(next as Language)} aria-label={label}>
            {LANGUAGES.map((item) => (
              <DropdownMenu.RadioItem
                key={item.id}
                value={item.id}
                lang={item.id}
                className="flex h-12 cursor-pointer select-none items-center justify-between gap-3 rounded-2xl px-3.5 text-[15px] font-semibold text-ink outline-none data-[highlighted]:bg-surface-2"
              >
                {item.title}
                <DropdownMenu.ItemIndicator className="text-brand-ink">
                  <Icon name="check" size={18} />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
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

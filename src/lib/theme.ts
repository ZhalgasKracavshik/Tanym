/**
 * Тема интерфейса: светлая, тёмная или «как в системе» (по умолчанию).
 *
 * Хранится в cookie, чтобы сервер сразу отдал <html data-theme="…"> и
 * страница не мигала светлым при тёмной теме. «Как в системе» — атрибута
 * нет, тогда решает медиазапрос prefers-color-scheme в globals.css.
 */

export type ThemeChoice = 'light' | 'dark' | 'system';

export const THEME_COOKIE = 'aj-theme';

export function parseTheme(value: string | undefined | null): ThemeChoice {
  return value === 'light' || value === 'dark' ? value : 'system';
}

/** Только в браузере: применить тему сразу и запомнить на год. */
export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', choice);
  const maxAge = choice === 'system' ? 0 : 60 * 60 * 24 * 365;
  document.cookie = `${THEME_COOKIE}=${choice}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
}

export function readThemeCookie(): ThemeChoice {
  if (typeof document === 'undefined') return 'system';
  const match = document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=([^;]+)`));
  return parseTheme(match?.[1]);
}

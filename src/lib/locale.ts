/**
 * Язык живёт в адресе: /ru/…, /kz/…, /en/….
 *
 * Раньше язык переключали кнопки RU/KZ/EN и хранили в localStorage. Из-за
 * этого поисковик видел только русскую версию, ссылку на казахскую страницу
 * нельзя было переслать, а сервер не знал языка до гидратации.
 *
 * В адресе казахский — «kz» (так его ищут и узнают), а внутри кода язык
 * по-прежнему 'kk' (ISO 639-1): на нём держатся словари и промпты.
 *
 * Модуль без зависимостей: его импортирует proxy.
 */

import type { Language } from './types';

export const URL_LOCALES = ['ru', 'kz', 'en'] as const;
export type UrlLocale = (typeof URL_LOCALES)[number];

export const DEFAULT_LOCALE: UrlLocale = 'ru';

/** Cookie с последним выбранным языком: по нему решаем, куда вести адрес без префикса. */
export const LOCALE_COOKIE = 'lang';

const TO_LANGUAGE: Record<UrlLocale, Language> = { ru: 'ru', kz: 'kk', en: 'en' };
const TO_URL: Record<Language, UrlLocale> = { ru: 'ru', kk: 'kz', en: 'en' };

export function isUrlLocale(value: unknown): value is UrlLocale {
  return typeof value === 'string' && (URL_LOCALES as readonly string[]).includes(value);
}

export function languageFromLocale(locale: UrlLocale): Language {
  return TO_LANGUAGE[locale];
}

export function localeFromLanguage(language: Language): UrlLocale {
  return TO_URL[language];
}

/** Значение атрибута lang у <html> и hreflang: казахский по стандарту — kk. */
export function htmlLang(locale: UrlLocale): string {
  return TO_LANGUAGE[locale];
}

/** Префикс языка из пути, если он есть. */
export function localeOfPath(pathname: string): UrlLocale | null {
  const first = pathname.split('/')[1];
  return isUrlLocale(first) ? first : null;
}

/** Путь без языка: /kz/events/1 → /events/1, /kz → /. */
export function stripLocale(pathname: string): string {
  const locale = localeOfPath(pathname);
  if (!locale) return pathname;
  const rest = pathname.slice(locale.length + 1);
  return rest === '' ? '/' : rest;
}

/**
 * Внутренний путь с языком: /events → /kz/events.
 * Внешние адреса, якоря и уже размеченные пути не трогаем.
 */
export function withLocale(href: string, locale: UrlLocale): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href;
  if (localeOfPath(href)) return href;
  // Служебные адреса живут вне языка.
  if (href.startsWith('/api/') || href.startsWith('/auth/')) return href;
  if (href === '/') return `/${locale}`;
  if (href.startsWith('/?') || href.startsWith('/#')) return `/${locale}${href.slice(1)}`;
  return `/${locale}${href}`;
}

/** Тот же адрес на другом языке (для переключателя языка). */
export function switchLocale(pathname: string, locale: UrlLocale): string {
  return withLocale(stripLocale(pathname), locale);
}

/**
 * Язык для адреса без префикса: сначала cookie прошлого выбора, затем
 * заголовок браузера, иначе русский — основная аудитория пилота.
 */
export function pickLocale(cookie: string | undefined, acceptLanguage: string | null): UrlLocale {
  if (isUrlLocale(cookie)) return cookie;
  if (acceptLanguage) {
    const tags = acceptLanguage
      .split(',')
      .map((part) => {
        const [tag, q] = part.trim().split(';q=');
        return { tag: tag.toLowerCase(), q: q ? Number(q) : 1 };
      })
      .sort((a, b) => b.q - a.q);
    for (const { tag } of tags) {
      const base = tag.split('-')[0];
      if (base === 'kk' || base === 'kz') return 'kz';
      if (base === 'ru') return 'ru';
      if (base === 'en') return 'en';
    }
  }
  return DEFAULT_LOCALE;
}

/**
 * canonical и hreflang для страницы: canonical — адрес на текущем языке,
 * в languages — тот же путь на всех языках и x-default на русском.
 */
export function localeAlternates(path: string, lang: string | undefined) {
  const current = isUrlLocale(lang) ? lang : DEFAULT_LOCALE;
  const suffix = path === '/' ? '' : path;
  return {
    canonical: `/${current}${suffix}`,
    languages: {
      ...Object.fromEntries(URL_LOCALES.map((locale) => [htmlLang(locale), `/${locale}${suffix}`])),
      'x-default': `/${DEFAULT_LOCALE}${suffix}`,
    },
  };
}

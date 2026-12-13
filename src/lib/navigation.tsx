'use client';

/**
 * Навигация с языком в адресе.
 *
 * Страницы пишут пути как раньше — '/events', '/profile' — а эти обёртки
 * сами дописывают текущий язык. Так код страниц не знает про /ru и /kz,
 * а пункт меню «Афиша» на казахском ведёт на /kz/events.
 *
 * usePathname отсюда возвращает путь БЕЗ языка: сравнения вида
 * pathname === '/events' по всему приложению продолжают работать.
 */

import NextLink from 'next/link';
import {
  usePathname as useNextPathname,
  useRouter as useNextRouter,
  useParams,
} from 'next/navigation';
import { type ComponentProps, forwardRef, useMemo } from 'react';
import {
  DEFAULT_LOCALE,
  isUrlLocale,
  stripLocale,
  switchLocale,
  withLocale,
  type UrlLocale,
} from './locale';

export { useSearchParams, useParams, notFound, redirect } from 'next/navigation';

/** Язык текущей страницы из сегмента [lang]. */
export function useLocale(): UrlLocale {
  const params = useParams<{ lang?: string }>();
  return isUrlLocale(params?.lang) ? params.lang : DEFAULT_LOCALE;
}

/** Путь без префикса языка. */
export function usePathname(): string {
  const pathname = useNextPathname() ?? '/';
  return stripLocale(pathname);
}

/** Тот же адрес на другом языке — для переключателя языка. */
export function useLocaleHref(): (locale: UrlLocale) => string {
  const pathname = useNextPathname() ?? '/';
  return (locale) => switchLocale(pathname, locale);
}

type Href = ComponentProps<typeof NextLink>['href'];

function localize(href: Href, locale: UrlLocale): Href {
  if (typeof href === 'string') return withLocale(href, locale);
  if (href && typeof href === 'object' && typeof href.pathname === 'string') {
    return { ...href, pathname: withLocale(href.pathname, locale) };
  }
  return href;
}

/** next/link, который сам добавляет язык к внутренним путям. */
const Link = forwardRef<HTMLAnchorElement, ComponentProps<typeof NextLink>>(function Link(
  { href, ...rest },
  ref
) {
  const locale = useLocale();
  return <NextLink ref={ref} href={localize(href, locale)} {...rest} />;
});

export default Link;
export { Link };

/** useRouter, у которого push/replace/prefetch понимают пути без языка. */
export function useRouter(): ReturnType<typeof useNextRouter> {
  const router = useNextRouter();
  const locale = useLocale();
  return useMemo(
    () => ({
      ...router,
      push: (href, options) => router.push(withLocale(href, locale), options),
      replace: (href, options) => router.replace(withLocale(href, locale), options),
      prefetch: (href, options) => router.prefetch(withLocale(href, locale), options),
    }),
    [router, locale]
  );
}

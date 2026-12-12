/**
 * Защита записывающих /api/* от CSRF: проверка Origin / Sec-Fetch-Site.
 *
 * Куки сессии Supabase ставятся с SameSite=Lax, это уже отсекает POST с
 * чужого сайта в современных браузерах. Проверка источника — второй слой:
 * не зависит от настроек кук и от старых браузеров.
 *
 * Правила:
 * - Sec-Fetch-Site: cross-site → отказ (браузер сам сообщает, что запрос
 *   пришёл с чужого сайта);
 * - есть Origin → его хост обязан совпасть с хостом запроса или боевым
 *   доменом (NEXT_PUBLIC_SITE_URL);
 * - Origin нет вовсе → пропускаем: так ходят серверные клиенты (Vercel
 *   Cron, curl). Чужих кук у них нет, CSRF им не про что.
 *
 * Модуль без зависимостей: его импортирует proxy.
 */

export function isAllowedOrigin(
  headers: { get(name: string): string | null },
  requestHost: string,
  siteUrl: string | undefined = process.env.NEXT_PUBLIC_SITE_URL,
): boolean {
  const fetchSite = headers.get('sec-fetch-site');
  if (fetchSite === 'cross-site') return false;

  const origin = headers.get('origin');
  if (!origin || origin === 'null') return origin !== 'null';

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }

  const allowed = new Set([requestHost.toLowerCase()]);
  if (siteUrl) {
    try {
      allowed.add(new URL(siteUrl).host.toLowerCase());
    } catch {
      /* неверный адрес сайта в окружении — значит, только хост запроса */
    }
  }
  return allowed.has(originHost);
}

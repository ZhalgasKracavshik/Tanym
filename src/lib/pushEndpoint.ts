/**
 * Адрес доставки уведомления выдаёт браузер, но присылает его клиент, а
 * запрос по нему делает наш сервер. Поэтому принимаются только службы
 * самих браузеров: иначе сервер можно было бы заставить стучаться куда угодно.
 * Тот же список повторяет CHECK в базе (миграция event_plans_and_push).
 */
const HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
];

export function isPushEndpoint(value: string): boolean {
  if (value.length > 1000) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password && HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

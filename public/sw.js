/*
 * Service worker AltynJol: только уведомления на телефон.
 *
 * Страницы он не перехватывает и ничего не кеширует: устаревшая афиша из
 * кеша хуже, чем честное «нет связи». Ставится по кнопке «Уведомления на
 * телефон» (src/lib/push.ts), отправляет их api/cron/push-reminders.
 */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // Не наш формат: покажем общее уведомление, браузер требует показать хоть что-то.
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'AltynJol', {
      body: data.body || '',
      tag: data.tag || 'altynjol',
      icon: '/icon-192.png',
      data: { url: data.url || '/dashboard' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/dashboard', self.location.origin);
  // Открываем только свой сайт, что бы ни пришло в сообщении.
  const url = target.origin === self.location.origin ? target.href : self.location.origin;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => client.url === url);
      return open ? open.focus() : self.clients.openWindow(url);
    }),
  );
});

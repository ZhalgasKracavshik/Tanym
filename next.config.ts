import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const nextConfig: NextConfig = {
  turbopack: {
    /**
     * Явно указываем корень проекта.
     *
     * Иначе Next.js поднимается вверх по дереву папок в поисках package-lock.json
     * и находит чужой файл в домашней директории пользователя — после чего
     * считает корнем проекта его, а не нашу папку.
     */
    root: dirname(fileURLToPath(import.meta.url)),
  },
  // Не сообщаем, на чём собран сайт: лишняя подсказка для сканеров уязвимостей.
  poweredByHeader: false,
  /**
   * Заголовки безопасности на все ответы (перенесено из Ulagat).
   * CSP ставится отдельно в proxy.ts: ей нужен nonce на каждый запрос.
   */
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            // Продукту не нужны камера, микрофон, геолокация и датчики —
            // будущая XSS не должна молча до них дотянуться.
            key: 'Permissions-Policy',
            value:
              'camera=(), microphone=(), geolocation=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), payment=(), browsing-topics=()',
          },
          { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
      {
        // Service worker уведомлений: правка должна доходить сразу, а не через сутки.
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Content-Security-Policy', value: "default-src 'none'" },
        ],
      },
      {
        // 3D-модели города: адрес меняется вместе с содержимым (VERSION в
        // city/models.js), поэтому браузер может держать их год.
        source: '/city/m/(.*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      // Картинки города и звуки меняются редко, а имя у них постоянное: неделю
      // браузер берёт их у себя и не спрашивает сервер. Только файлы: адреса
      // вроде /city/submit отвечают переадресацией, её запоминать нельзя.
      ...['/city/:file([a-z0-9-]+\\.webp)', '/sounds/:file([a-z0-9-]+\\.\\w+)'].map((source) => ({
        source,
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' }],
      })),
    ];
  },
};

export default nextConfig;

import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/** Поисковикам — публичная часть: лендинг, афиша, события. Личные кабинеты и API закрыты. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/'],
      // Язык в адресе: /ru/profile, /kz/profile… — закрываем раздел на любом языке.
      disallow: [
        '/api/',
        '/auth/',
        ...['admin', 'dashboard', 'profile', 'onboarding', 'settings', 'events/new', 'reset-password', 'school', 'mfa'].map(
          (section) => `/*/${section}`
        ),
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}

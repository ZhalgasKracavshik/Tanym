import { MotionRoot } from '@/components/motion';
import type { Metadata, Viewport } from 'next';
import { Golos_Text, Unbounded } from 'next/font/google';
import { cookies } from 'next/headers';
import { Suspense } from 'react';
import { THEME_COOKIE, parseTheme } from '@/lib/theme';
import '../globals.css';
import { notFound } from 'next/navigation';
import { URL_LOCALES, htmlLang, isUrlLocale, languageFromLocale } from '@/lib/locale';
import { StoreProvider } from '@/components/StoreProvider';
import { AppShell } from '@/components/AppShell';
import { RouteProgress } from '@/components/RouteProgress';
import { ProgressSync } from '@/components/ProgressSync';
import { LEARNING_ENABLED } from '@/lib/pilot';
import { SchoolAuthProvider } from '@/lib/supabase/useSchoolAuth';
import { getServerProfile } from '@/lib/supabase/serverProfile';
import { SavedEventsProvider } from '@/lib/supabase/events';
import { SITE_ALIASES, SITE_NAME, SITE_URL } from '@/lib/site';

/**
 * Шрифты направления «Сочный».
 *
 * Golos Text: весь интерфейс и текст. Рисовался от кириллицы, поэтому
 * русский и казахский набор в нём ровный.
 * Unbounded: только крупные заголовки и цифры отсчёта, вес 700–800.
 * Широкий и плотный, держит характер продукта, как фирменный шрифт Wise.
 */
const golos = Golos_Text({
  variable: '--font-golos',
  subsets: ['latin', 'cyrillic'],
  display: 'swap',
});

const unbounded = Unbounded({
  variable: '--font-unbounded',
  subsets: ['latin', 'cyrillic'],
  weight: ['700', '800'],
  display: 'swap',
});


const DESCRIPTION =
  `${SITE_NAME} — афиша олимпиад, конкурсов и курсов для школьников Казахстана с датой, до которой нужно подать заявку. Сохраняй события и получай напоминания о дедлайнах.`;

const BASE_METADATA: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — олимпиады, конкурсы и дедлайны для школьников Казахстана`,
    template: '%s',
  },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    ...SITE_ALIASES,
    'олимпиады для школьников Казахстан',
    'конкурсы для школьников',
    'олимпиада регистрация дедлайн',
    'мектеп оқушыларына олимпиада',
    'афиша олимпиад',
  ],
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: SITE_NAME,
    title: `${SITE_NAME} — не пропусти олимпиаду из-за дедлайна`,
    description: DESCRIPTION,
    locale: 'ru_KZ',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: `${SITE_NAME} — афиша олимпиад и конкурсов` }],
  },
  twitter: { card: 'summary_large_image', images: ['/og.png'] },
  icons: { icon: [{ url: '/favicon.ico' }, { url: '/icon-192.png', type: 'image/png', sizes: '192x192' }], apple: '/apple-icon.png' },
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: 'default' },
  // Код подтверждения из Google Search Console (Настройки → Подтверждение → HTML-тег).
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
};

/** schema.org: имя сайта и его написания — чтобы Google связал все написания названия с этим сайтом. */
const SITE_JSON_LD = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      name: SITE_NAME,
      alternateName: SITE_ALIASES.filter((alias) => alias !== SITE_NAME),
      url: SITE_URL,
      inLanguage: ['ru', 'kk'],
    },
    {
      '@type': 'Organization',
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/icon-512.png`,
      areaServed: 'KZ',
    },
  ],
}).replace(/</g, '\\u003c');

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#e8ebe6' },
    { media: '(prefers-color-scheme: dark)', color: '#0e0f0c' },
  ],
};

/** Адреса всех языков сразу знает только layout: страница уточняет canonical сама. */
export async function generateMetadata({ params }: LayoutProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params;
  const locale = isUrlLocale(lang) ? lang : 'ru';
  return {
    ...BASE_METADATA,
    alternates: {
      canonical: `/${locale}`,
      languages: {
        ...Object.fromEntries(URL_LOCALES.map((item) => [htmlLang(item), `/${item}`])),
        'x-default': '/ru',
      },
    },
    openGraph: { ...BASE_METADATA.openGraph, locale: locale === 'kz' ? 'kk_KZ' : locale === 'en' ? 'en_US' : 'ru_KZ' },
  };
}

export function generateStaticParams() {
  return URL_LOCALES.map((lang) => ({ lang }));
}

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isUrlLocale(lang)) notFound();
  /*
    Профиль читается здесь, на сервере, и уезжает в провайдер пропсами.
    Это единственный способ, чтобы серверная разметка уже знала роль: иначе
    сервер отдаёт меню гостя, браузер его рисует, и гидратация подменяет
    список пунктов на глазах у пользователя.
  */
  const { profile, email, emailConfirmed, schoolClass } = await getServerProfile();
  /*
    Тема из cookie, а не скриптом в <head>: строгая CSP с nonce не пустит
    встроенный скрипт без лишней возни, а атрибут, поставленный сервером,
    не мигает. «Как в системе» — атрибута нет, решает медиазапрос в CSS.
  */
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <html
      lang={htmlLang(lang)}
      className={`${golos.variable} ${unbounded.variable} h-full`}
      data-theme={theme === 'system' ? undefined : theme}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: SITE_JSON_LD }} />
        {/* useSearchParams внутри требует Suspense, иначе страницы перестают пререндериться */}
        <Suspense fallback={null}>
          <RouteProgress />
        </Suspense>
        <StoreProvider language={languageFromLocale(lang)}>
          {/* Один запрос профиля на всё приложение вместо шести — см.
              комментарий в useSchoolAuth.tsx. */}
          <SchoolAuthProvider
            initialProfile={profile}
            initialEmail={email}
            initialEmailConfirmed={emailConfirmed}
            initialSchoolClass={schoolClass}
          >
            {LEARNING_ENABLED && <ProgressSync />}
            <SavedEventsProvider>
              <MotionRoot>
                <AppShell>{children}</AppShell>
              </MotionRoot>
            </SavedEventsProvider>
          </SchoolAuthProvider>
        </StoreProvider>
      </body>
    </html>
  );
}

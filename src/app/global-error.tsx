'use client';

/**
 * Последний рубеж: упал сам корневой layout (например, не загрузился
 * профиль). Провайдеров и стилей приложения здесь нет, поэтому разметка
 * самодостаточная, а язык берётся из адреса.
 */

import { useEffect, useSyncExternalStore } from 'react';
import type { Dict } from '@/lib/i18n';
import { DEFAULT_LOCALE, languageFromLocale, localeOfPath } from '@/lib/locale';

const TEXT: Dict<{ title: string; text: string; retry: string }> = {
  ru: { title: 'Сайт не открылся', text: 'Обновите страницу через минуту. Всё сохранённое на месте.', retry: 'Обновить' },
  kk: { title: 'Сайт ашылмады', text: 'Бір минуттан кейін бетті жаңартыңыз. Сақталғанның бәрі орнында.', retry: 'Жаңарту' },
  en: { title: 'The site did not open', text: 'Refresh the page in a minute. Everything you saved is still there.', retry: 'Refresh' },
};

const never = () => () => {};
const languageNow = () => languageFromLocale(localeOfPath(window.location.pathname) ?? DEFAULT_LOCALE);

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const language = useSyncExternalStore(never, languageNow, () => languageFromLocale(DEFAULT_LOCALE));
  const t = TEXT[language];

  useEffect(() => {
    console.error('[global-error]', error.digest ?? '', error);
  }, [error]);

  return (
    <html lang={language} style={{ colorScheme: 'light dark' }}>
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          padding: 20,
          boxSizing: 'border-box',
          background: 'light-dark(#f1f7f8, #06122a)',
          color: 'light-dark(#0b2733, #eef4ff)',
          fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <main style={{ maxWidth: 420, textAlign: 'center' }}>
          <h1 style={{ fontSize: 32, lineHeight: 1.1, letterSpacing: '-0.02em', margin: '0 0 12px' }}>{t.title}</h1>
          <p style={{ fontSize: 17, lineHeight: 1.5, margin: '0 0 28px', opacity: 0.8 }}>{t.text}</p>
          <button
            type="button"
            // Упал каркас: перерисовать мало, нужен новый ответ сервера.
            onClick={() => window.location.reload()}
            style={{ border: 0, borderRadius: 14, padding: '15px 28px', font: 'inherit', fontWeight: 700, color: '#fff', background: '#04707f', cursor: 'pointer' }}
          >
            {t.retry}
          </button>
        </main>
      </body>
    </html>
  );
}

/**
 * Отказ по правам, а не сбой связи.
 *
 * Совет «проверьте интернет» уводит не туда, когда запись не пустила сама
 * база: интернет в порядке, не хватает прав или истёк вход с кодом.
 */

import type { Dict } from '@/lib/i18n';

export function isRefused(error: { message?: string } | null | undefined): boolean {
  if (!error) return false;
  const { code, statusCode } = error as { code?: unknown; statusCode?: unknown };
  return code === '42501' || String(statusCode ?? '') === '403' || /row-level security/i.test(error.message ?? '');
}

export const NO_RIGHTS: Dict<{ send: string; photo: string }> = {
  ru: {
    send: 'Сайт не принял отправку: для неё не хватает прав. Выйдите и войдите снова. Если не поможет, напишите администратору.',
    photo: 'Сайт не принял фото: для них не хватает прав. Можно отправить без фото.',
  },
  kk: {
    send: 'Сайт қабылдамады: рұқсат жетпейді. Шығып, қайта кіріңіз. Көмектеспесе, әкімшіге жазыңыз.',
    photo: 'Сайт фотоны қабылдамады: рұқсат жетпейді. Фотосыз жіберуге болады.',
  },
  en: {
    send: 'The site did not accept this: your account has no permission. Log out and log in again. If that does not help, write to the administrator.',
    photo: 'The site did not accept the photos: your account has no permission. You can send it without photos.',
  },
};

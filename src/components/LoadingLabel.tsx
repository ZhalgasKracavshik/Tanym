'use client';

import { useLang, type Dict } from '@/lib/i18n';

const TEXT: Dict<string> = { ru: 'Загрузка', kk: 'Жүктелуде', en: 'Loading' };

/** «Загрузка» на языке страницы: сам лоадер серверный и языка не знает. */
export function LoadingLabel() {
  return <>{TEXT[useLang()]}</>;
}

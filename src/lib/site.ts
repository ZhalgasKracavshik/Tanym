/**
 * Адрес и имя сайта для SEO, писем и ссылок «поделиться».
 *
 * NEXT_PUBLIC_SITE_URL задаётся в Vercel. Пока своего домена нет — адрес
 * Vercel. Когда появится домен, достаточно поменять переменную: canonical,
 * sitemap, Open Graph и письма возьмут новый адрес сами.
 */

import { createClient } from '@supabase/supabase-js';

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://tanym-alpha.vercel.app').replace(/\/+$/, '');

export const SITE_NAME = 'AltynJol';

/**
 * Куда писать команде: номер, почта или @имя. Родителю он нужен, чтобы
 * отозвать согласие, учителю, чтобы получить роль. Пока не задан, кнопки
 * «Написать нам» на сайте нет.
 */
export const SUPPORT_CONTACT = (process.env.NEXT_PUBLIC_SUPPORT_CONTACT ?? '').trim();

/**
 * Все написания, которыми название ищут: слитно и раздельно, через J и Zh,
 * кириллицей. Google склеивает их не всегда, поэтому они есть в тексте
 * страниц и в alternateName разметки.
 */
export const SITE_ALIASES = ['AltynJol', 'Altyn Jol', 'Altyn Zhol', 'AltynZhol', 'Алтын жол', 'Алтынжол', 'AltynJol афиша'];

/**
 * Клиент Supabase без кук — для sitemap и метаданных на сервере.
 * Ходит с публичным ключом и видит ровно то же, что гость: одобренные события.
 */
export function publicSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

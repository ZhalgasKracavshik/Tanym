/**
 * Ссылки на соцсети в профиле.
 *
 * Ученики просили возможность оставить рядом с портфолио свои контакты:
 * репетиторство и командные проекты начинаются с того, что человека
 * находят где-то ещё.
 *
 * Здесь же живёт проверка адреса, и это не формальность. Ссылку вводит
 * пользователь, а выводится она в атрибут href, который видят другие —
 * то есть строка вида javascript:... превратилась бы в исполняемый код
 * при клике по чужому профилю. Поэтому разрешены ровно две схемы,
 * http и https, а всё остальное отбрасывается.
 */

import type { IconName } from '@/components/Icon';
import type { Language } from './types';

export type SocialPlatform =
  | 'instagram'
  | 'tiktok'
  | 'whatsapp'
  | 'telegram'
  | 'youtube'
  | 'website';

export interface SocialLink {
  platform: SocialPlatform;
  url: string;
}

export const SOCIAL_PLATFORMS: {
  id: SocialPlatform;
  title: string;
  icon: IconName;
  /** Подсказка в поле ввода: показывает ожидаемый вид адреса. */
  placeholder: string;
}[] = [
  {
    id: 'instagram',
    title: 'Instagram',
    icon: 'instagram',
    placeholder: '@username',
  },
  {
    id: 'tiktok',
    title: 'TikTok',
    icon: 'tiktok',
    placeholder: '@username',
  },
  {
    id: 'whatsapp',
    title: 'WhatsApp',
    icon: 'whatsapp',
    placeholder: '+7 700 123 45 67',
  },
  {
    id: 'telegram',
    title: 'Telegram',
    icon: 'telegram',
    placeholder: '@username',
  },
  {
    id: 'youtube',
    title: 'YouTube',
    icon: 'video',
    placeholder: '@channel',
  },
  {
    id: 'website',
    title: 'Сайт',
    icon: 'globe',
    placeholder: 'example.kz',
  },
];

export function platformMeta(platform: SocialPlatform) {
  return SOCIAL_PLATFORMS.find((item) => item.id === platform) ?? SOCIAL_PLATFORMS[5];
}

const WEBSITE: Record<Language, string> = { ru: 'Сайт', kk: 'Сайт', en: 'Website' };

export function platformTitle(platform: SocialPlatform, lang: Language): string {
  return platform === 'website' ? WEBSITE[lang] : platformMeta(platform).title;
}

/**
 * Свои домены каждой сети. Под значком Instagram с подписью «@aisha» может
 * стоять только ссылка на Instagram: иначе чужой сайт легко выдать за
 * знакомую сеть.
 */
const HOSTS: Partial<Record<SocialPlatform, string[]>> = {
  instagram: ['instagram.com', 'instagr.am'],
  tiktok: ['tiktok.com'],
  whatsapp: ['wa.me', 'whatsapp.com'],
  telegram: ['t.me', 'telegram.me'],
  youtube: ['youtube.com', 'youtu.be'],
};

function ownHost(platform: SocialPlatform, url: string): boolean {
  const hosts = HOSTS[platform];
  if (!hosts) return true;
  const { hostname } = new URL(url);
  return hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

/** Начало адреса, к которому остаётся дописать имя. */
const PREFIXES: Partial<Record<SocialPlatform, string>> = {
  instagram: 'https://instagram.com/',
  tiktok: 'https://tiktok.com/@',
  telegram: 'https://t.me/',
  youtube: 'https://youtube.com/@',
};

/**
 * Что бы человек ни ввёл, имя, номер или ссылку, получается адрес именно
 * этой сети. null: такого адреса у неё не бывает.
 */
export function socialUrl(platform: SocialPlatform, raw: string): string | null {
  const input = raw.trim();
  if (!input) return null;
  if (platform === 'whatsapp' && /^[+\d\s()-]+$/.test(input)) {
    // Казахстанский номер часто пишут с восьмёрки, а wa.me ждёт код страны.
    const digits = input.replace(/\D/g, '').replace(/^8(?=\d{10}$)/, '7');
    return /^\d{10,15}$/.test(digits) ? `https://wa.me/${digits}` : null;
  }
  const prefix = PREFIXES[platform];
  // Точка в имени бывает и у Instagram, и у TikTok, поэтому домен узнаём по списку, а не по точке.
  if (prefix && /^@?[\w.-]{2,40}$/.test(input) && !HOSTS[platform]!.includes(input.toLowerCase())) {
    return prefix + input.replace(/^@/, '');
  }
  const url = normalizeSocialUrl(input);
  if (!url || !ownHost(platform, url)) return null;
  // «instagram.com» без имени ведёт на главную сети, а не к человеку.
  return prefix && new URL(url).pathname === '/' ? null : url;
}

/**
 * Приводит введённый адрес к безопасному виду или возвращает null.
 *
 * Человек чаще всего печатает «instagram.com/name» без схемы — молча
 * отвергать такое было бы придиркой, поэтому https подставляется сам.
 * А вот всё, что после разбора оказалось не http(s), отбрасывается:
 * javascript:, data: и подобные схемы в href недопустимы.
 */
export function normalizeSocialUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  // Адрес без домена («https://») формально разбирается, но ведёт в никуда.
  if (!parsed.hostname.includes('.')) return null;

  return parsed.toString();
}

/** Короткая подпись под иконкой: домен и путь без схемы и лишних хвостов. */
export function shortenUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/\/$/, '');
    return `${parsed.hostname.replace(/^www\./, '')}${path}`;
  } catch {
    return url;
  }
}

/**
 * Список после ввода в поле сети. Пустое поле ничего не меняет, null значит
 * «адрес не разобрать». Одна ссылка на сеть, порядок остальных не прыгает.
 */
export function withSocial(links: SocialLink[], platform: SocialPlatform, raw: string): SocialLink[] | null {
  if (!raw.trim()) return links;
  const url = socialUrl(platform, raw);
  if (!url) return null;
  const known = links.some((link) => link.platform === platform);
  return known ? links.map((link) => (link.platform === platform ? { platform, url } : link)) : [...links, { platform, url }];
}

/**
 * Как человека зовут в этой сети: «@aisha», номер WhatsApp. Имя узнают
 * быстрее, чем адрес; у сайта и необычных ссылок остаётся адрес.
 */
export function socialHandle({ platform, url }: SocialLink): string {
  const short = shortenUrl(url);
  let name = short.split('/').slice(1).join('/');
  try {
    name = decodeURIComponent(name);
  } catch {
    // Битое кодирование в чужой ссылке не должно ронять страницу: остаётся как есть.
  }
  if (platform === 'website' || !name || name.includes('/')) return short;
  if (platform === 'whatsapp') return /^\+?\d{10,15}$/.test(name) ? `+${name.replace(/\D/g, '')}` : short;
  return name.startsWith('@') ? name : `@${name}`;
}

/**
 * Разбирает то, что пришло из базы.
 *
 * Колонка jsonb хранит что угодно, а прочитанное сразу уходит в разметку,
 * поэтому доверять её содержимому нельзя: проверяем и форму, и адрес.
 */
export function parseSocialLinks(value: unknown): SocialLink[] {
  if (!Array.isArray(value)) return [];

  const known = new Set(SOCIAL_PLATFORMS.map((item) => item.id));
  const seen = new Set<SocialPlatform>();

  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const platform = (entry as { platform?: unknown }).platform;
    const url = (entry as { url?: unknown }).url;
    if (typeof platform !== 'string' || typeof url !== 'string') return [];
    if (!known.has(platform as SocialPlatform)) return [];

    const safe = normalizeSocialUrl(url);
    if (!safe) return [];
    // Чужой адрес под значком сети показываем как обычный сайт, с доменом.
    const shown = ownHost(platform as SocialPlatform, safe) ? (platform as SocialPlatform) : 'website';
    if (seen.has(shown)) return [];
    seen.add(shown);
    return [{ platform: shown, url: safe }];
  });
}

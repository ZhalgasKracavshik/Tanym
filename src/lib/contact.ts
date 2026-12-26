/**
 * Контакт из объявления: свободный текст, который написал автор.
 *
 * «8 701 123-45-67, WhatsApp», «@name» или почта. Здесь из текста достаются
 * действия, чтобы на номер можно было нажать, а не переписывать его.
 * Наружу уходят только схемы tel, mailto и https.
 */

import type { IconName } from '@/components/Icon';
import { normalizeSocialUrl } from './social';

export type ContactKind = 'phone' | 'whatsapp' | 'telegram' | 'instagram' | 'email' | 'link';

export interface ContactAction {
  kind: ContactKind;
  href: string;
  icon: IconName;
}

const ICON: Record<ContactKind, IconName> = {
  phone: 'phone',
  whatsapp: 'whatsapp',
  telegram: 'telegram',
  instagram: 'instagram',
  email: 'mail',
  link: 'external',
};

/** Номер в международном виде: казахстанский «8 701…» и «701…» становятся «+7701…». */
function internationalPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (raw.trim().startsWith('+')) return digits.length >= 10 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 11 && /^[78]/.test(digits)) return `+7${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith('7')) return `+7${digits}`;
  return null;
}

function kindOfLink(url: string): ContactKind {
  const host = new URL(url).hostname.replace(/^www\./, '');
  if (host === 'wa.me' || host.endsWith('whatsapp.com')) return 'whatsapp';
  if (host === 't.me' || host === 'telegram.me') return 'telegram';
  if (host.endsWith('instagram.com')) return 'instagram';
  return 'link';
}

/** Действия по порядку: первое — главное. */
export function contactActions(contact: string, message = ''): ContactAction[] {
  const found = new Map<ContactKind, string>();
  const add = (kind: ContactKind, href: string) => {
    if (!found.has(kind)) found.set(kind, href);
  };
  let rest = contact;

  for (const email of rest.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? []) {
    add('email', `mailto:${email}`);
    rest = rest.replace(email, ' ');
  }
  for (const raw of rest.match(/(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s,;]*)?/gi) ?? []) {
    const url = normalizeSocialUrl(raw);
    if (url) add(kindOfLink(url), url);
    rest = rest.replace(raw, ' ');
  }
  for (const [, name] of rest.matchAll(/(?:^|[\s(:,])@([a-z][\w.]{3,31})/gi)) {
    if (/инст|insta/i.test(contact)) add('instagram', `https://instagram.com/${name}`);
    else add('telegram', `https://t.me/${name}`);
  }
  const wantsWhatsApp = /whats\s?app|в[ао][тц]\s?[сц]?ап/i.test(contact);
  for (const raw of rest.match(/\+?\d[\d\s().-]{8,18}\d/g) ?? []) {
    const phone = internationalPhone(raw);
    if (!phone) continue;
    add('phone', `tel:${phone}`);
    // Мобильный номер Казахстана: по нему почти всегда пишут, а не звонят.
    if (wantsWhatsApp || /^\+7(70\d|747|77\d)/.test(phone)) {
      add('whatsapp', `https://wa.me/${phone.slice(1)}${message ? `?text=${encodeURIComponent(message)}` : ''}`);
    }
  }

  const order: ContactKind[] = wantsWhatsApp
    ? ['whatsapp', 'phone', 'telegram', 'instagram', 'email', 'link']
    : ['phone', 'whatsapp', 'telegram', 'instagram', 'email', 'link'];
  return order.flatMap((kind) => {
    const href = found.get(kind);
    return href ? [{ kind, href, icon: ICON[kind] }] : [];
  });
}

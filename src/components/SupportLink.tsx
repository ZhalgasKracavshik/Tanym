'use client';

/** «Написать нам»: главный способ связи с командой. Контакта нет, нет и кнопки. */

import { Icon } from '@/components/Icon';
import { ButtonLink } from '@/components/ui';
import { contactActions } from '@/lib/contact';
import { useLang, type Dict } from '@/lib/i18n';
import { SUPPORT_CONTACT } from '@/lib/site';

const TEXT: Dict<string> = { ru: 'Написать нам', kk: 'Бізге жазу', en: 'Write to us' };

export const hasSupport = contactActions(SUPPORT_CONTACT).length > 0;

export function SupportLink({
  message = '',
  label,
  variant = 'secondary',
  className = '',
}: {
  /** Готовое начало письма: человеку не нужно объяснять, откуда он пишет. */
  message?: string;
  label?: string;
  variant?: 'primary' | 'soft' | 'secondary';
  className?: string;
}) {
  const lang = useLang();
  const action = contactActions(SUPPORT_CONTACT, message)[0];
  if (!action) return null;
  return (
    <ButtonLink external href={action.href} variant={variant} className={className}>
      <Icon name={action.icon} size={18} />
      {label ?? TEXT[lang]}
    </ButtonLink>
  );
}

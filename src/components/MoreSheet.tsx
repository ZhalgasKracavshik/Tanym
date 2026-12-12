'use client';

/**
 * Шторка «Ещё» на телефоне.
 *
 * Сверху — ты сам и ссылка в профиль, ниже плитки разделов, которым не
 * хватило места в нижней панели (у каждой роли свои), и две настройки,
 * которые меняют чаще остальных: язык и тема. Выход — тут же, внизу:
 * на телефоне его иначе пришлось бы искать в глубине настроек.
 */

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useStore } from './StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import type { Dict } from '@/lib/i18n';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { LanguageSwitch, ThemeSwitch } from './Switches';
import { sheetTiles } from './nav';
import { useIncomingRequests } from '@/lib/supabase/friends';

const TEXT: Dict<{ title: string; profile: string; language: string; theme: string; close: string; signOut: string }> = {
  ru: { title: 'Ещё', profile: 'Профиль', language: 'Язык', theme: 'Тема', close: 'Закрыть', signOut: 'Выйти из аккаунта' },
  kk: { title: 'Тағы', profile: 'Профиль', language: 'Тіл', theme: 'Тақырып', close: 'Жабу', signOut: 'Аккаунттан шығу' },
  en: { title: 'More', profile: 'Profile', language: 'Language', theme: 'Theme', close: 'Close', signOut: 'Sign out' },
};

export function MoreSheet({ open, onClose, subLabel }: { open: boolean; onClose: () => void; subLabel: string | null }) {
  const { state } = useStore();
  const { profile, signOut } = useSchoolAuth();
  const lang = state.language;
  const t = TEXT[lang];
  const panelRef = useRef<HTMLDivElement>(null);
  const requests = useIncomingRequests();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    // Страница под шторкой не должна прокручиваться вместе с пальцем.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const name = profile?.name ?? state.profile?.name ?? '';
  const tiles = sheetTiles(profile?.role, lang);

  return (
    <div className="fixed inset-0 z-50 md:hidden">
      <button
        type="button"
        aria-label={t.close}
        data-nopress
        onClick={onClose}
        className="t-sheet-backdrop absolute inset-0 bg-[#0d0c18]/45 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t.title}
        tabIndex={-1}
        className="t-sheet absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[28px] border-t border-line bg-surface px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-2.5 shadow-[var(--shadow-2)] outline-none"
      >
        <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-line-2" />

        {name && (
          <div className="flex items-center gap-3 px-1 pb-4">
            <Avatar
              name={name}
              colorId={profile?.avatar_color}
              photoUrl={state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile?.avatar_photo_path)}
              size={44}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold text-ink-900">{name}</p>
              {subLabel && <p className="truncate text-sm text-ink-3">{subLabel}</p>}
            </div>
            <Link href="/profile" className="rounded-lg px-2 py-1 text-sm font-semibold text-brand-ink outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
              {t.profile}
            </Link>
          </div>
        )}

        <ul className="grid grid-cols-2 gap-2.5">
          {tiles.map((tile) => (
            <li key={tile.href}>
              <Link
                href={tile.href}
                onClick={onClose}
                className="flex h-full min-h-[92px] flex-col justify-between gap-3 rounded-[var(--radius-card)] bg-surface-2 p-3.5 outline-none transition-colors duration-150 hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <Icon name={tile.icon} size={20} className="text-brand-ink" />
                <span>
                  <span className="block text-sm font-semibold text-ink-900">{tile.label}</span>
                  <span className={`block text-xs ${tile.requests && requests > 0 ? 'font-semibold text-gold-ink' : 'text-ink-3'}`}>
                    {tile.requests && requests > 0 ? `Новые заявки: ${requests}` : tile.hint}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-4 divide-y divide-line border-t border-line">
          <div className="flex items-center justify-between gap-4 py-3">
            <span className="text-sm text-ink-2">{t.language}</span>
            <LanguageSwitch className="w-44" />
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <span className="text-sm text-ink-2">{t.theme}</span>
            <ThemeSwitch className="w-44" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            void signOut();
          }}
          className="mt-1 flex w-full items-center gap-2 rounded-[var(--radius-control)] px-1 py-3 text-sm font-semibold text-hot outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Icon name="logout" size={17} />
          {t.signOut}
        </button>
      </div>
    </div>
  );
}

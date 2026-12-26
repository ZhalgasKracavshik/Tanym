'use client';

/**
 * Шторка «Ещё» на телефоне.
 *
 * Сверху — ты сам и переход в профиль, ниже разделы, которым не хватило
 * места в нижней панели (у каждой роли свои), и две настройки, которые
 * меняют чаще остальных: язык и тема. Выход — тут же, внизу.
 */

import Link from '@/lib/navigation';
import { useStore } from './StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import type { Dict } from '@/lib/i18n';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { CountBadge } from './ui/CountBadge';
import { LanguageSwitch, ThemeSwitch } from './Switches';
import { Button } from './ui';
import { Sheet } from './ui/Sheet';
import { sheetTiles } from './nav';
import { useIncomingRequests } from '@/lib/supabase/friends';

const TEXT: Dict<{ title: string; profile: string; language: string; theme: string; signOut: string; requests: (n: number) => string }> = {
  ru: { title: 'Ещё', profile: 'Открыть профиль', language: 'Язык', theme: 'Тема', signOut: 'Выйти из аккаунта', requests: (n) => `Новые заявки: ${n}` },
  kk: { title: 'Тағы', profile: 'Профильді ашу', language: 'Тіл', theme: 'Тақырып', signOut: 'Аккаунттан шығу', requests: (n) => `Жаңа өтінімдер: ${n}` },
  en: { title: 'More', profile: 'Open profile', language: 'Language', theme: 'Theme', signOut: 'Sign out', requests: (n) => `New requests: ${n}` },
};

export function MoreSheet({ open, onClose, subLabel }: { open: boolean; onClose: () => void; subLabel: string | null }) {
  const { state } = useStore();
  const { profile, signOut } = useSchoolAuth();
  const lang = state.language;
  const t = TEXT[lang];
  const requests = useIncomingRequests();

  const name = profile?.name ?? state.profile?.name ?? '';
  const tiles = sheetTiles(profile?.role, lang);

  return (
    <Sheet open={open} onClose={onClose} title={t.title} hideHeader>
      {name && (
        <Link
          href="/profile"
          onClick={onClose}
          data-press
          className="-mx-2 mb-3 flex items-center gap-3 rounded-[20px] p-2 outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Avatar
            name={name}
            colorId={profile?.avatar_color}
            photoUrl={state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile?.avatar_photo_path)}
            size={52}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg font-extrabold tracking-[-0.01em] text-ink">{name}</span>
            <span className="block truncate text-sm text-ink-3">{subLabel ?? t.profile}</span>
          </span>
          <Icon name="chevron-right" size={20} className="mr-1 text-ink-3" />
        </Link>
      )}

      <ul className="grid grid-cols-2 gap-2">
        {tiles.map((tile, index) => {
          const count = tile.requests ? requests : 0;
          return (
            <li key={tile.href} className="aj-rise last:odd:col-span-2" style={{ '--i': index } as React.CSSProperties}>
              <Link
                href={tile.href}
                onClick={onClose}
                data-press
                className="flex h-full min-h-[104px] flex-col justify-between gap-3 rounded-[22px] bg-surface-2 p-4 outline-none hover:bg-line focus-visible:ring-2 focus-visible:ring-brand"
              >
                <span className="flex items-center justify-between text-brand-ink">
                  <Icon name={tile.icon} size={23} />
                  <CountBadge count={count} />
                </span>
                <span>
                  <span className="block text-[15px] font-bold leading-tight text-ink">{tile.label}</span>
                  <span className={`mt-1 block text-[13px] leading-tight ${count > 0 ? 'font-semibold text-gold-ink' : 'text-ink-3'}`}>
                    {count > 0 ? t.requests(count) : tile.hint}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="mt-5 grid gap-2.5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[15px] font-semibold text-ink-2">{t.language}</span>
          <LanguageSwitch className="w-[168px]" fill />
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[15px] font-semibold text-ink-2">{t.theme}</span>
          <ThemeSwitch className="w-[168px]" fill />
        </div>
      </div>

      <Button
        variant="ghost"
        className="-ml-3 mt-3 !text-hot hover:!bg-hot-soft"
        onClick={() => {
          onClose();
          void signOut();
        }}
      >
        <Icon name="logout" size={19} />
        {t.signOut}
      </Button>
    </Sheet>
  );
}

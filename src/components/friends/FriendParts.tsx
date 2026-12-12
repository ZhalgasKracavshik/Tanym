'use client';

/**
 * Общие кусочки «Друзей»: кнопка действия по отношению, карточка-приглашение
 * и строка о приватности. Используются на /friends и на профиле ученика /u/[id].
 */

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { SITE_URL } from '@/lib/site';
import { friendRemove, friendRequest, friendRespond, inviteUrl, type Relation } from '@/lib/supabase/friends';

export function FriendAction({
  id,
  relation,
  code,
  onChange,
  size = 'sm',
}: {
  id: string;
  relation: Relation;
  /** Код из ссылки-приглашения — открывает заявку тому, кто скрыт из поиска. */
  code?: string | null;
  onChange: (next: Relation) => void;
  size?: 'sm' | 'md';
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const h = size === 'md' ? 'h-10 px-4 text-sm' : 'h-8 px-3 text-xs';

  async function run(action: () => Promise<Relation | null>) {
    setBusy(true);
    setError(null);
    const next = await action();
    setBusy(false);
    // Отказ раньше выглядел как «кнопка не нажалась».
    if (next) onChange(next);
    else setError('Не получилось, попробуй ещё раз.');
  }

  if (relation === 'friends') {
    return (
      <span className={`inline-flex items-center gap-1.5 rounded-[10px] bg-ok-soft font-semibold text-ok ${h}`}>
        <Icon name="userCheck" size={14} />
        В друзьях
      </span>
    );
  }
  if (relation === 'incoming') {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => run(async () => ((await friendRespond(id, true)) ? 'friends' : null))}
          className={`inline-flex items-center gap-1.5 rounded-[10px] bg-brand font-semibold text-on-brand disabled:opacity-60 ${h}`}
        >
          <Icon name="check" size={14} />
          Принять
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(async () => ((await friendRespond(id, false)) ? 'none' : null))}
          className={`inline-flex items-center rounded-[10px] font-semibold text-ink-2 hover:bg-surface-2 ${h}`}
        >
          Отклонить
        </button>
      </span>
    );
  }
  if (relation === 'outgoing') {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-[10px] bg-surface-2 font-semibold text-ink-2 ${h}`}>
          <Icon name="clock" size={14} />
          Заявка отправлена
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(async () => ((await friendRemove(id)) ? 'none' : null))}
          className="text-xs font-semibold text-ink-3 hover:text-hot"
        >
          Отменить
        </button>
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          run(async () => {
            const result = await friendRequest(id, code ?? undefined);
            if (!result.ok) {
              setError(result.error);
              return null;
            }
            return result.relation;
          })
        }
        className={`inline-flex items-center gap-1.5 rounded-[10px] bg-brand font-semibold text-on-brand disabled:opacity-60 ${h}`}
      >
        <Icon name="userPlus" size={14} />
        Добавить в друзья
      </button>
      {error && <span className="text-xs text-hot">{error}</span>}
    </span>
  );
}

export function InviteCard({ code }: { code: string | null | undefined }) {
  const [copied, setCopied] = useState(false);
  if (!code) return null;
  // Адрес сайта из настроек, а не window.location: иначе сервер и браузер
  // рисовали разные ссылки и React ругался на расхождение при гидратации.
  const url = inviteUrl(SITE_URL, code);
  const text = `Добавь меня в друзья в AltynJol — будем видеть, кто идёт на ту же олимпиаду: ${url}`;
  const share = 'inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-line-2 bg-raised text-xs font-semibold text-ink';
  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <div className="flex items-start gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand-ink">
          <Icon name="link" size={16} />
        </span>
        <div>
          <h2 className="text-[15px] font-semibold text-ink-900">Позвать друга</h2>
          <p className="text-xs text-ink-3">Ссылка добавляет вас друг другу — даже если ты скрыт из поиска</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-[10px] bg-surface-2 p-1.5 pl-3">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink-2">{url.replace(/^https?:\/\//, '')}</span>
        <button
          type="button"
          aria-label={copied ? 'Скопировано' : 'Скопировать ссылку'}
          onClick={() => void navigator.clipboard?.writeText(url).then(() => setCopied(true))}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-on-brand"
        >
          <Icon name={copied ? 'check' : 'copy'} size={15} />
        </button>
      </div>
      <div className="mt-2 flex gap-2">
        <a href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent('Добавь меня в друзья в AltynJol')}`} target="_blank" rel="noopener noreferrer" className={share}>
          <Icon name="send" size={14} />
          Telegram
        </a>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={share}>
          <Icon name="whatsapp" size={14} />
          WhatsApp
        </a>
      </div>
    </section>
  );
}

export function PrivacyNote() {
  return (
    <p className="flex gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-3 text-xs leading-relaxed text-ink-3">
      <Icon name="lock" size={14} className="mt-px shrink-0" />
      Не друзьям видны только имя, класс и интересы. Друзья видят ещё «О себе», соцсети и события, если ты их не скрыл. Телефон и код для
      родителей — никому.
    </p>
  );
}

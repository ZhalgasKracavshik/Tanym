'use client';

/**
 * «Родителям» в профиле ученика: одноразовый код и список связанных родителей.
 *
 * Код живёт сутки и работает один раз; новый код гасит прежний. Родитель
 * видит только сохранённые события и их сроки — не ответы в архиве и не
 * переписку, — и это сказано прямо здесь, чтобы ученик понимал, чем делится.
 *
 * Два вида: полный (раздел настроек «Семья») и компактный — карточка в
 * правой колонке профиля.
 */

import { useState } from 'react';
import { createParentInvite, formatParentCode, useFamily } from '@/lib/supabase/family';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { Skeleton } from './ui';

function expiresText(iso: string): string {
  const time = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Almaty',
  }).format(new Date(iso));
  return `Действует до ${time}, один раз`;
}

export function ParentLinkCard({ compact = false }: { compact?: boolean }) {
  const { members, unlink } = useFamily();
  const [invite, setInvite] = useState<{ code: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setBusy(true);
    setFailed(false);
    setCopied(false);
    const created = await createParentInvite();
    setBusy(false);
    if (created) setInvite(created);
    else setFailed(true);
  }

  return (
    <section className="rounded-[var(--radius-card)] border-2 border-edge bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink-900">Родителям</h2>
        <span className="inline-flex items-center gap-1 text-[11px] text-ink-3">
          <Icon name="lock" size={12} />
          видно только тебе
        </span>
      </div>
      {!compact && (
        <p className="mt-1 text-sm text-ink-3">
          Родитель вводит код при регистрации и видит твои сохранённые олимпиады, статусы и сроки.
        </p>
      )}

      <div className="mt-3 rounded-xl bg-surface-2 p-3">
        <p className="text-[11px] text-ink-3">Код для привязки</p>
        {invite ? (
          <>
            <div className="mt-1 flex items-center justify-between gap-2">
              <code className="font-mono text-2xl font-bold tracking-[0.18em] text-ink-900">{formatParentCode(invite.code)}</code>
              <button
                type="button"
                aria-label={copied ? 'Скопировано' : 'Скопировать код'}
                onClick={() => void navigator.clipboard?.writeText(invite.code).then(() => setCopied(true))}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand text-on-brand"
              >
                <Icon name={copied ? 'check' : 'copy'} size={16} />
              </button>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-ink-3">{expiresText(invite.expiresAt)}</span>
              <button type="button" onClick={() => void generate()} disabled={busy} className="font-semibold text-brand-ink hover:underline">
                Новый код
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => void generate()}
            disabled={busy}
            className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-[10px] bg-brand text-sm font-semibold text-on-brand disabled:opacity-60"
          >
            <Icon name="key" size={16} />
            {busy ? 'Создаём…' : 'Создать код'}
          </button>
        )}
        {failed && <p className="mt-2 text-xs text-hot">Не получилось. Попробуй ещё раз.</p>}
      </div>

      {members === null ? (
        <Skeleton className="mt-3 h-10" />
      ) : members.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {members.map((parent) => (
            <li key={parent.id} className="flex items-center gap-2.5">
              <Avatar name={parent.name} colorId={parent.avatarColor} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink-900">{parent.name}</span>
                <span className="block text-[11px] text-ink-3">видит твои события и сроки</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Отвязать ${parent.name}? Родитель перестанет видеть твои события.`)) void unlink(parent.id);
                }}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-ink-3 hover:bg-surface-2 hover:text-hot"
              >
                Отвязать
              </button>
            </li>
          ))}
        </ul>
      ) : (
        !compact && <p className="mt-3 text-sm text-ink-3">Пока никто не привязан. Отдай код родителю — он появится здесь.</p>
      )}

      <ul className="mt-3 space-y-1 border-t border-line pt-3 text-xs text-ink-3">
        <li className="flex gap-1.5">
          <Icon name="check" size={13} className="mt-px shrink-0 text-ok" />
          Видит сохранённые события, статусы и сроки
        </li>
        <li className="flex gap-1.5">
          <Icon name="close" size={13} className="mt-px shrink-0" />
          Не видит ответы в архиве, контакты и переписку
        </li>
      </ul>
    </section>
  );
}

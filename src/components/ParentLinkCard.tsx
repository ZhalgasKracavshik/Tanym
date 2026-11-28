'use client';

/**
 * «Родителям» в профиле ученика: одноразовый код и список связанных родителей.
 *
 * Код живёт сутки и работает один раз; новый код гасит прежний. Родитель
 * видит только сохранённые события и их сроки — не оценки и не переписку,
 * — и это сказано прямо здесь, чтобы ученик понимал, чем делится.
 */

import { useState } from 'react';
import { createParentInvite, formatParentCode, useFamily } from '@/lib/supabase/family';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { Button, Card, Skeleton } from './ui';

function expiresText(iso: string): string {
  const time = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Almaty',
  }).format(new Date(iso));
  return `Действует до ${time}, один раз.`;
}

export function ParentLinkCard() {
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
    <div className="space-y-6">
      <Card>
        <h2 className="text-base font-semibold text-ink-900">Код для родителя</h2>
        <p className="mt-1 text-sm text-ink-500">
          Родитель вводит его при регистрации на сайте и видит ваши сохранённые олимпиады и сроки регистрации. Оценок,
          сообщений и почты он не видит.
        </p>

        {invite ? (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-brand-50 p-4">
            <code className="font-mono text-2xl font-semibold tracking-[0.2em] text-brand-800">{formatParentCode(invite.code)}</code>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(invite.code).then(() => setCopied(true));
              }}
            >
              <Icon name={copied ? 'check' : 'copy'} size={15} />
              {copied ? 'Скопировано' : 'Скопировать'}
            </Button>
            <p className="w-full text-xs text-brand-700">{expiresText(invite.expiresAt)}</p>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={() => void generate()} disabled={busy} variant={invite ? 'secondary' : 'primary'}>
            {busy ? 'Создаём…' : invite ? 'Новый код' : 'Создать код'}
          </Button>
          {failed && <span className="text-sm text-danger-600">Не получилось. Попробуйте ещё раз.</span>}
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-ink-900">Связанные родители</h2>
        {members === null ? (
          <Skeleton className="mt-3 h-12" />
        ) : members.length === 0 ? (
          <p className="mt-1 text-sm text-ink-500">Пока никого. Отдайте код родителю — он появится здесь.</p>
        ) : (
          <ul className="mt-3 divide-y divide-ink-100">
            {members.map((parent) => (
              <li key={parent.id} className="flex items-center gap-3 py-3">
                <Avatar name={parent.name} colorId={parent.avatarColor} size={36} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-900">{parent.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Отвязать ${parent.name}? Он перестанет видеть ваши события.`)) void unlink(parent.id);
                  }}
                  className="tap rounded-lg px-2 py-1 text-sm font-semibold text-ink-500 hover:bg-ink-100 hover:text-ink-800"
                >
                  Отвязать
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

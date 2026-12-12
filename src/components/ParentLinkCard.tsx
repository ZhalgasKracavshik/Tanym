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
import { useLang, type Dict, type Language } from '@/lib/i18n';

const T: Dict<Record<string, string>> = {
  ru: {
    title: 'Родителям', onlyYou: 'видно только тебе',
    intro: 'Родитель вводит код при регистрации и видит твои сохранённые олимпиады, статусы и сроки.',
    code: 'Код для привязки', copied: 'Скопировано', copy: 'Скопировать код', newCode: 'Новый код',
    creating: 'Создаём…', create: 'Создать код', failed: 'Не получилось. Попробуй ещё раз.',
    sees: 'видит твои события и сроки', unlinkQ: 'Отвязать {name}? Родитель перестанет видеть твои события.',
    unlink: 'Отвязать', none: 'Пока никто не привязан. Отдай код родителю, он появится здесь.',
    yes: 'Видит сохранённые события, статусы и сроки', no: 'Не видит ответы в архиве, контакты и переписку',
    until: 'Действует до {time}, один раз',
  },
  kk: {
    title: 'Ата-аналарға', onlyYou: 'тек саған көрінеді',
    intro: 'Ата-ана тіркелу кезінде кодты енгізеді де, сақталған олимпиадаларыңды, мәртебелер мен мерзімдерді көреді.',
    code: 'Байланыстыру коды', copied: 'Көшірілді', copy: 'Кодты көшіру', newCode: 'Жаңа код',
    creating: 'Жасап жатырмыз…', create: 'Код жасау', failed: 'Болмады. Қайта көріп көр.',
    sees: 'іс-шараларың мен мерзімдерді көреді', unlinkQ: '{name} ажыратылсын ба? Ата-ана іс-шараларыңды көрмейтін болады.',
    unlink: 'Ажырату', none: 'Әзірге ешкім байланыспаған. Кодты ата-анаңа бер, ол осында шығады.',
    yes: 'Сақталған іс-шараларды, мәртебелер мен мерзімдерді көреді', no: 'Архивтегі жауаптарды, байланыстар мен хаттарды көрмейді',
    until: '{time} дейін жарамды, бір рет',
  },
  en: {
    title: 'For parents', onlyYou: 'only you see this',
    intro: 'A parent enters the code when signing up and sees your saved olympiads, statuses and deadlines.',
    code: 'Linking code', copied: 'Copied', copy: 'Copy code', newCode: 'New code',
    creating: 'Creating…', create: 'Create code', failed: 'That didn’t work. Try again.',
    sees: 'sees your events and deadlines', unlinkQ: 'Unlink {name}? They will stop seeing your events.',
    unlink: 'Unlink', none: 'No one is linked yet. Give the code to a parent and they will show up here.',
    yes: 'Sees saved events, statuses and deadlines', no: 'Does not see archive answers, contacts or messages',
    until: 'Valid until {time}, single use',
  },
};

function expiresText(iso: string, lang: Language): string {
  const time = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang === 'kk' ? 'kk-KZ' : 'ru-RU', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Almaty',
  }).format(new Date(iso));
  return T[lang].until.replace('{time}', time);
}

export function ParentLinkCard({ compact = false }: { compact?: boolean }) {
  const lang = useLang();
  const t = T[lang];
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
    <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink-900">{t.title}</h2>
        <span className="inline-flex items-center gap-1 text-[11px] text-ink-3">
          <Icon name="lock" size={12} />
          {t.onlyYou}
        </span>
      </div>
      {!compact && (
        <p className="mt-1 text-sm text-ink-3">
          {t.intro}
        </p>
      )}

      <div className="mt-3 rounded-xl bg-surface-2 p-3">
        <p className="text-[11px] text-ink-3">{t.code}</p>
        {invite ? (
          <>
            <div className="mt-1 flex items-center justify-between gap-2">
              <code className="font-mono text-2xl font-bold tracking-[0.18em] text-ink-900">{formatParentCode(invite.code)}</code>
              <button
                type="button"
                aria-label={copied ? t.copied : t.copy}
                onClick={() => void navigator.clipboard?.writeText(invite.code).then(() => setCopied(true))}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-marker text-on-marker"
              >
                <Icon name={copied ? 'check' : 'copy'} size={16} />
              </button>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-ink-3">{expiresText(invite.expiresAt, lang)}</span>
              <button type="button" onClick={() => void generate()} disabled={busy} className="font-semibold text-ink-900 hover:underline">
                {t.newCode}
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => void generate()}
            disabled={busy}
            className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-full bg-marker text-sm font-semibold text-on-marker disabled:opacity-60"
          >
            <Icon name="key" size={16} />
            {busy ? t.creating : t.create}
          </button>
        )}
        {failed && <p className="mt-2 text-xs text-hot">{t.failed}</p>}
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
                <span className="block text-[11px] text-ink-3">{t.sees}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(t.unlinkQ.replace('{name}', parent.name))) void unlink(parent.id);
                }}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-ink-3 hover:bg-surface-2 hover:text-hot"
              >
                {t.unlink}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        !compact && <p className="mt-3 text-sm text-ink-3">{t.none}</p>
      )}

      <ul className="mt-3 space-y-1 border-t border-line pt-3 text-xs text-ink-3">
        <li className="flex gap-1.5">
          <Icon name="check" size={13} className="mt-px shrink-0 text-ok" />
          {t.yes}
        </li>
        <li className="flex gap-1.5">
          <Icon name="close" size={13} className="mt-px shrink-0" />
          {t.no}
        </li>
      </ul>
    </section>
  );
}

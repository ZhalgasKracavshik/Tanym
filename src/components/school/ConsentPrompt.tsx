'use client';

/**
 * «Попроси родителя подтвердить» на «Моём пути».
 *
 * Только ученику и только пока согласия нет. Ничего не блокирует: ученик
 * берёт ссылку и пересылает её родителю в WhatsApp, родитель подтверждает
 * без аккаунта. Если школа уже собрала бумажные согласия, владелец отметит
 * класс сам, и строка пропадёт.
 */

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { createConsentRequest, fetchMyConsent } from '@/lib/supabase/schools';
import { consentUrl, describeSchoolError } from '@/lib/schools';
import { Icon } from '@/components/Icon';

const noSubscribe = () => () => {};
const readOrigin = () => window.location.origin;

export function ConsentPrompt() {
  const { profile } = useSchoolAuth();
  const student = profile?.role === 'student';
  const [needed, setNeeded] = useState<boolean | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const origin = useSyncExternalStore(noSubscribe, readOrigin, () => '');

  useEffect(() => {
    if (!student) return;
    let cancelled = false;
    fetchMyConsent().then((consent) => {
      if (!cancelled) setNeeded(consent === null);
    });
    return () => {
      cancelled = true;
    };
  }, [student]);

  if (!student || !needed) return null;

  async function getLink() {
    setError(null);
    const result = await createConsentRequest();
    if (!result.ok) {
      if (result.error.includes('already_confirmed')) setNeeded(false);
      else setError(describeSchoolError(result.error));
      return;
    }
    setCode(result.code);
  }

  const url = code && origin ? consentUrl(origin, code) : '';
  const message = `Мама/папа, подтверди, пожалуйста, что мне можно пользоваться AltynJol (олимпиады и конкурсы). Это минута: ${url}`;

  return (
    <div className="mt-4 rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-surface-2 text-ink-2">
          <Icon name="shield" size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-ink-900">Попроси родителя подтвердить</p>
          <p className="mt-0.5 text-sm text-ink-3">Мы храним твои данные, поэтому нужно согласие мамы или папы. Аккаунт им не нужен.</p>
          {!code ? (
            <button type="button" onClick={getLink} className="mt-3 text-sm font-semibold text-brand-ink hover:underline">
              Получить ссылку для родителя
            </button>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(message)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3 text-sm font-semibold text-on-brand"
              >
                <Icon name="whatsapp" size={15} />
                Отправить в WhatsApp
              </a>
              <button
                type="button"
                onClick={() => void navigator.clipboard?.writeText(url).then(() => setCopied(true))}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold text-ink-900 hover:bg-surface-2"
              >
                <Icon name={copied ? 'check' : 'copy'} size={15} />
                {copied ? 'Скопировано' : 'Скопировать'}
              </button>
            </div>
          )}
          {error && <p className="mt-2 text-sm font-semibold text-hot">{error}</p>}
        </div>
      </div>
    </div>
  );
}

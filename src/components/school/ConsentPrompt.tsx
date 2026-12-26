'use client';

/**
 * «Попроси родителя подтвердить» на «Моём пути».
 *
 * Только ученику и только пока согласия нет. Ничего не блокирует: ученик
 * берёт ссылку и пересылает её родителю в WhatsApp, родитель подтверждает
 * без аккаунта. Если школа уже собрала бумажные согласия, владелец отметит
 * класс сам, и строка пропадёт.
 */

import { useEffect, useState } from 'react';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { createConsentRequest, fetchMyConsent } from '@/lib/supabase/schools';
import { consentUrl, describeSchoolError } from '@/lib/schools';
import { Icon } from '@/components/Icon';
import { Alert, Button, ButtonLink } from '@/components/ui';
import { CopyButton } from '@/components/ui/CopyButton';
import { useLang, type Dict } from '@/lib/i18n';
import { SITE_URL } from '@/lib/site';

const TEXT: Dict<{ title: string; text: string; get: string; send: string; copy: string; ready: string; message: (url: string) => string }> = {
  ru: {
    title: 'Попроси родителя подтвердить',
    text: 'Мы храним твои данные, поэтому нужно согласие мамы или папы. Аккаунт им не нужен.',
    get: 'Получить ссылку для родителя',
    send: 'Отправить в WhatsApp',
    copy: 'Скопировать ссылку',
    ready: 'Ссылка готова, отправь её маме или папе.',
    message: (url) => `Мама/папа, подтверди, пожалуйста, что мне можно пользоваться AltynJol (олимпиады и конкурсы). Это минута: ${url}`,
  },
  kk: {
    title: 'Ата-анаңнан растауды сұра',
    text: 'Біз деректеріңді сақтаймыз, сондықтан анаңның не әкеңнің келісімі керек. Оларға аккаунт керек емес.',
    get: 'Ата-анаға сілтеме алу',
    send: 'WhatsApp арқылы жіберу',
    copy: 'Сілтемені көшіру',
    ready: 'Сілтеме дайын, оны анаңа не әкеңе жібер.',
    message: (url) => `Анашым/әкешім, AltynJol (олимпиадалар мен байқаулар) қолдануыма рұқсат бергеніңді растап жіберші. Бір минут кетеді: ${url}`,
  },
  en: {
    title: 'Ask a parent to confirm',
    text: 'We store your data, so your mum or dad needs to agree. They do not need an account.',
    get: 'Get a link for a parent',
    send: 'Send on WhatsApp',
    copy: 'Copy the link',
    ready: 'The link is ready, send it to your mum or dad.',
    message: (url) => `Mum/Dad, please confirm that I can use AltynJol (olympiads and contests). It takes a minute: ${url}`,
  },
};

/** onSettled: стало известно, нужна ли просьба (true). Страница ждёт этого, чтобы не подпрыгнуть. */
export function ConsentPrompt({ className = 'mt-5', onSettled }: { className?: string; onSettled?: (needed: boolean) => void }) {
  const lang = useLang();
  const t = TEXT[lang];
  const { profile } = useSchoolAuth();
  const student = profile?.role === 'student';
  const [needed, setNeeded] = useState<boolean | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!student) {
      onSettled?.(false);
      return;
    }
    let cancelled = false;
    fetchMyConsent().then((consent) => {
      if (cancelled) return;
      // Нет связи — не просим о том, что родитель, может быть, уже сделал.
      setNeeded(consent === null);
      onSettled?.(consent === null);
    });
    return () => {
      cancelled = true;
    };
  }, [student, onSettled]);

  if (!student || !needed) return null;

  async function getLink() {
    setError(null);
    setBusy(true);
    const result = await createConsentRequest();
    setBusy(false);
    if (result.ok) setCode(result.code);
    else if (result.error.includes('already_confirmed')) setNeeded(false);
    else setError(describeSchoolError(result.error, lang));
  }

  const url = code ? consentUrl(SITE_URL, code) : '';

  return (
    <section className={`aj-rise rounded-[var(--radius-card)] bg-surface p-5 ${className}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand-ink">
            <Icon name="shield" size={20} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[16px] font-bold text-ink">{t.title}</h2>
            <p className="mt-0.5 text-[15px] leading-snug text-ink-3" aria-live="polite">
              {url ? t.ready : t.text}
            </p>
          </div>
        </div>
        {url ? (
          <div className="aj-rise flex flex-wrap gap-2.5">
            <ButtonLink href={`https://wa.me/?text=${encodeURIComponent(t.message(url))}`} external className="flex-1 whitespace-nowrap sm:flex-none">
              <Icon name="whatsapp" size={18} />
              {t.send}
            </ButtonLink>
            <CopyButton value={url} label={t.copy} className="flex-1 whitespace-nowrap sm:flex-none" />
          </div>
        ) : (
          <Button variant="secondary" loading={busy} onClick={() => void getLink()} className="w-full sm:w-auto">
            {t.get}
          </Button>
        )}
      </div>
      {error && (
        <Alert tone="danger" className="mt-4">
          {error}
        </Alert>
      )}
    </section>
  );
}

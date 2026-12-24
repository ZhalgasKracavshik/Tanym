'use client';

import { useEffect, useTransition } from 'react';
import { useRouter } from '@/lib/navigation';
import { ErrorScreen } from '@/components/ErrorScreen';
import { Button, ButtonLink } from '@/components/ui';
import { useLang, type Dict } from '@/lib/i18n';

const TEXT: Dict<{ title: string; text: string; retry: string; events: string }> = {
  ru: {
    title: 'Страница не открылась',
    text: 'Попробуйте ещё раз, обычно это помогает. Всё сохранённое на месте.',
    retry: 'Попробовать ещё раз',
    events: 'К афише',
  },
  kk: {
    title: 'Бет ашылмады',
    text: 'Қайталап көріңіз, әдетте бұл көмектеседі. Сақталғанның бәрі орнында.',
    retry: 'Қайталап көру',
    events: 'Афишаға',
  },
  en: {
    title: 'The page did not open',
    text: 'Try again, it usually helps. Everything you saved is still there.',
    retry: 'Try again',
    events: 'To events',
  },
};

export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = TEXT[useLang()];
  const router = useRouter();
  const [retrying, startTransition] = useTransition();

  useEffect(() => {
    // Попадает в логи Vercel (Runtime Logs) — по digest находится серверная ошибка.
    console.error('[route-error]', error.digest ?? '', error);
  }, [error]);

  return (
    <ErrorScreen
      icon="alert"
      tone="hot"
      title={t.title}
      text={t.text}
      actions={
        <>
          <Button
            size="lg"
            loading={retrying}
            onClick={() =>
              // Одного reset() мало для ошибки с сервера: он перерисует тот же
              // ответ. refresh() заново запрашивает страницу.
              startTransition(() => {
                router.refresh();
                reset();
              })
            }
          >
            {t.retry}
          </Button>
          <ButtonLink href="/events" size="lg" variant="secondary" className="!bg-surface hover:!bg-line">
            {t.events}
          </ButtonLink>
        </>
      }
    />
  );
}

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

async function answers(): Promise<boolean> {
  try {
    return (await fetch(window.location.href, { method: 'HEAD', cache: 'no-store' })).ok;
  } catch {
    return false;
  }
}

export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = TEXT[useLang()];
  const router = useRouter();
  const [retrying, startTransition] = useTransition();

  useEffect(() => {
    // Попадает в логи Vercel (Runtime Logs) — по digest находится серверная ошибка.
    console.error('[route-error]', error.digest ?? '', error);
  }, [error]);

  function retry() {
    startTransition(async () => {
      /*
        Кусок кода мог исчезнуть вместе со старой версией сайта: человек держал
        вкладку открытой, пока выходила новая. Тогда помогает только полная
        перезагрузка. Без связи не перезагружаем: браузер показал бы свою ошибку.
      */
      const lost = /ChunkLoadError|load(ing)? chunk/i.test(`${error.name} ${error.message}`);
      if (lost && (await answers())) {
        window.location.reload();
        return;
      }
      startTransition(() => {
        // Одного reset() мало для ошибки с сервера: он перерисует тот же ответ.
        // refresh() заново запрашивает страницу.
        router.refresh();
        reset();
      });
    });
  }

  return (
    <ErrorScreen
      icon="alert"
      tone="hot"
      title={t.title}
      text={t.text}
      actions={
        <>
          <Button size="lg" loading={retrying} onClick={retry}>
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

'use client';

/**
 * Данные не загрузились: что случилось и кнопка «ещё раз».
 *
 * Без onRetry страница заново спрашивает сервер, не теряя того, что уже
 * набрано и открыто рядом.
 */

import { useTransition } from 'react';
import type { Dict } from '@/lib/i18n';
import { useRouter } from '@/lib/navigation';
import { useStore } from './StoreProvider';
import { Button, EmptyState } from './ui';

const TEXT: Dict<{ title: string; text: string; retry: string }> = {
  ru: { title: 'Не загрузилось', text: 'Похоже, пропала связь. Проверьте интернет и попробуйте ещё раз.', retry: 'Попробовать снова' },
  kk: { title: 'Жүктелмеді', text: 'Байланыс үзілген сияқты. Интернетті тексеріп, қайталап көріңіз.', retry: 'Қайталап көру' },
  en: { title: 'It did not load', text: 'The connection seems to be lost. Check your internet and try again.', retry: 'Try again' },
};

export function LoadFailed({ title, text, onRetry, as }: { title?: string; text?: string; onRetry?: () => void; as?: 'h1' | 'h2' }) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  return (
    <div role="alert">
      <EmptyState
        as={as}
        icon="alert"
        title={title ?? t.title}
        description={text ?? t.text}
        action={
          <Button size="lg" loading={refreshing} onClick={() => (onRetry ? onRetry() : refresh(() => router.refresh()))}>
            {t.retry}
          </Button>
        }
      />
    </div>
  );
}

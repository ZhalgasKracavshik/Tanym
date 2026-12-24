'use client';

/**
 * Данные не загрузились: что случилось и кнопка «ещё раз».
 *
 * Без onRetry страница заново спрашивает сервер, не теряя того, что уже
 * набрано и открыто рядом. Ученику текст на «ты», остальным на «вы».
 */

import { useTransition } from 'react';
import type { Dict } from '@/lib/i18n';
import { useRouter } from '@/lib/navigation';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useStore } from './StoreProvider';
import { Button, EmptyState } from './ui';

const TEXT: Dict<{ title: string; text: string; casual: string; retry: string }> = {
  ru: {
    title: 'Не загрузилось',
    text: 'Похоже, пропала связь. Проверьте интернет и попробуйте ещё раз.',
    casual: 'Похоже, пропала связь. Проверь интернет и попробуй ещё раз.',
    retry: 'Попробовать снова',
  },
  kk: {
    title: 'Жүктелмеді',
    text: 'Байланыс үзілген сияқты. Интернетті тексеріп, қайталап көріңіз.',
    casual: 'Байланыс үзілген сияқты. Интернетті тексеріп, қайталап көр.',
    retry: 'Қайталап көру',
  },
  en: {
    title: 'It did not load',
    text: 'The connection seems to be lost. Check your internet and try again.',
    casual: 'The connection seems to be lost. Check your internet and try again.',
    retry: 'Try again',
  },
};

/** Те же слова для мест, где свой макет. guestCasual: страница для учеников, и гостю на ней тоже «ты». */
export function useLoadFailedText(guestCasual = false) {
  const { state } = useStore();
  const { profile } = useSchoolAuth();
  const t = TEXT[state.language];
  const casual = profile ? profile.role === 'student' : guestCasual;
  return { title: t.title, text: casual ? t.casual : t.text, retry: t.retry };
}

export function LoadFailed({
  title,
  text,
  onRetry,
  as,
  guestCasual,
}: {
  title?: string;
  text?: string;
  onRetry?: () => void;
  as?: 'h1' | 'h2';
  guestCasual?: boolean;
}) {
  const t = useLoadFailedText(guestCasual);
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

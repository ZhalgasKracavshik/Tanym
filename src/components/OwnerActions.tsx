'use client';

/**
 * Убрать своё — или чужое, если ты администрация.
 *
 * Кто может убрать — решает база, а не этот компонент. Политики уже
 * разрешают удаление автору и администратору; здесь только кнопка.
 * Прятать её от остальных нужно затем, чтобы никто не жал на действие,
 * которое всё равно завершится отказом.
 */

import { isStaff } from '@/lib/roles';
import { useState } from 'react';
import type { Dict } from '@/lib/i18n';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { createClient } from '@/lib/supabase/client';
import { useStore } from './StoreProvider';
import { Button, IconButton } from './ui';
import { confirmAction } from './ui/Confirm';
import { toast } from './ui/Toast';
import { Icon } from './Icon';

const TEXT: Dict<{ remove: string; title: string; text: string; done: string; failed: string }> = {
  ru: { remove: 'Удалить', title: 'Удалить публикацию?', text: 'Она исчезнет у всех, вернуть её не получится.', done: 'Публикация удалена', failed: 'Не удалось удалить. Попробуйте ещё раз.' },
  kk: { remove: 'Өшіру', title: 'Жарияланымды өшіру керек пе?', text: 'Ол бәрінде жоғалады, қайтару мүмкін болмайды.', done: 'Жарияланым өшірілді', failed: 'Өшіру мүмкін болмады. Қайталап көріңіз.' },
  en: { remove: 'Delete', title: 'Delete this post?', text: 'It will disappear for everyone and cannot be restored.', done: 'Post deleted', failed: 'Could not delete. Try again.' },
};

export function OwnerActions({
  table,
  id,
  authorId,
  onRemoved,
  compact = false,
  className = '',
}: {
  /** Таблица, из которой удаляем. */
  table: 'published_announcements' | 'published_events' | 'published_listings' | 'archive_materials';
  id: string;
  /** Кто автор записи. Сравнивается с текущим пользователем. */
  authorId: string | null | undefined;
  onRemoved: () => void;
  /** Только значок корзины: в верхней строке страницы, рядом с «Поделиться». */
  compact?: boolean;
  className?: string;
}) {
  const { state } = useStore();
  const { profile } = useSchoolAuth();
  const t = TEXT[state.language];
  const [busy, setBusy] = useState(false);

  const canRemove = Boolean(profile && (isStaff(profile.role) || profile.id === authorId));
  if (!canRemove) return null;

  async function remove() {
    if (!(await confirmAction({ title: t.title, text: t.text, confirm: t.remove }))) return;
    setBusy(true);
    /*
      select('id'): удаление, которое политика RLS не пропустила, приходит
      без ошибки и с нулём строк. Без проверки человек улетал на список,
      а запись оставалась на месте.
    */
    const { data, error } = await createClient().from(table).delete().eq('id', id).select('id');
    setBusy(false);
    if (error || !data?.length) {
      if (error) console.error('owner remove:', error.message);
      toast.error(t.failed);
      return;
    }
    toast(t.done, { icon: 'trash' });
    // Список обновляет вызывающий: только он знает, где эта запись лежит.
    onRemoved();
  }

  if (compact) return <IconButton icon="trash" label={t.remove} tone="danger" disabled={busy} onClick={() => void remove()} className={className} />;
  return (
    <Button variant="ghost" onClick={() => void remove()} loading={busy} className={`!text-hot hover:!bg-hot-soft ${className}`}>
      <Icon name="trash" size={18} />
      {t.remove}
    </Button>
  );
}

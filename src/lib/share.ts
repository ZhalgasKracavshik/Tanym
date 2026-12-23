/**
 * Поделиться страницей.
 *
 * На телефоне открывается системное окно: там и WhatsApp, и Telegram, и
 * заметки. На компьютере ссылка просто копируется, и об этом говорит
 * уведомление. Если буфер закрыт, ссылка показывается сама.
 */

import { toast } from '@/components/ui/Toast';
import { haptic } from './haptics';

export async function shareLink({ url, title, text, copied }: { url: string; title: string; text?: string; copied: string }) {
  haptic();
  if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
    // Закрытое без выбора окно тоже приходит ошибкой: это не сбой.
    await navigator.share({ title, text, url }).catch(() => undefined);
    return;
  }
  await navigator.clipboard.writeText(url).then(
    () => toast(copied, { icon: 'link' }),
    () => toast.info(url, { icon: 'link' }),
  );
}

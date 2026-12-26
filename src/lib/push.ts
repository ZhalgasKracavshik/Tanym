'use client';

/**
 * Уведомления на телефон: включить и выключить на этом устройстве.
 *
 * Разрешение спрашивается только по нажатию. На iPhone уведомления есть
 * лишь у сайта, добавленного на экран «Домой» (iOS 16.4 и новее): во
 * вкладке Safari нужных функций просто нет, и мы показываем, как добавить.
 */

import type { Language } from './types';

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';

/** Ключей нет — функция ещё не включена, и сайт о ней молчит. */
export const PUSH_CONFIGURED = PUBLIC_KEY !== '';

export type PushState = 'on' | 'off' | 'denied' | 'install' | 'unsupported';

function isApplePhone(): boolean {
  // iPad представляется компьютером Mac, но у Mac нет сенсорного экрана.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function current(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function pushState(): Promise<PushState> {
  if (!supported()) return isApplePhone() && !window.matchMedia('(display-mode: standalone)').matches ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return Notification.permission === 'granted' && (await current()) ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const raw = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

/** Вызывать прямо из нажатия: иначе iPhone не покажет вопрос. */
export async function enablePush(lang: Language): Promise<'on' | 'denied' | 'failed'> {
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'failed';
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    const registration = await navigator.serviceWorker.ready;
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) }));
    const { endpoint, keys } = subscription.toJSON();
    const response = await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint, p256dh: keys?.p256dh, auth: keys?.auth, lang }),
    });
    if (response.ok) return 'on';
    // Сервер адрес не записал: на устройстве тоже не держим, иначе переключатель врал бы.
    await subscription.unsubscribe();
    return 'failed';
  } catch (error) {
    console.error('push:', error);
    return 'failed';
  }
}

/** Выключает на этом устройстве. Зовётся и при выходе из аккаунта. */
export async function disablePush(): Promise<void> {
  if (!PUSH_CONFIGURED || !supported()) return;
  try {
    const subscription = await current();
    if (!subscription) return;
    // Без связи запись на сервере останется, но адрес умрёт, и крон её удалит.
    await fetch('/api/push', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
      signal: AbortSignal.timeout(4000),
    }).catch(() => undefined);
    await subscription.unsubscribe();
  } catch (error) {
    console.error('push:', error);
  }
}

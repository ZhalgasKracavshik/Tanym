import type { MetadataRoute } from 'next';
import { SITE_NAME } from '@/lib/site';

/** «Добавить на главный экран» на телефоне: иконка, имя и цвет как у сайта. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} — афиша олимпиад и конкурсов`,
    short_name: `${SITE_NAME}`,
    description: 'Олимпиады, конкурсы и курсы для школьников Казахстана с датой окончания регистрации.',
    start_url: '/events',
    display: 'standalone',
    background_color: '#f7f4ee',
    theme_color: '#0b6e73',
    lang: 'ru',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}

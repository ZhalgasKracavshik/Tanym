/**
 * Фото для карточек: подготовка в браузере и загрузка в бакет card-covers.
 *
 * Снимок с телефона весит 5–12 МБ и хранит координаты места съёмки. Здесь
 * он уменьшается и пересохраняется: грузится за секунды, а координаты не
 * попадают в открытый бакет.
 */

import type { createClient } from '@/lib/supabase/client';
import { coverExtension } from '@/lib/storageKey';
import { isRefused } from '@/lib/supabase/refusal';

type Supabase = ReturnType<typeof createClient>;

/** Список конкретный, а не image/*: за ним прячется svg, а это документ со скриптами. */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Предел бакета. После уменьшения до него почти никогда не доходит. */
const MAX_BYTES = 4 * 1024 * 1024;
/** Длинная сторона: хватает экрану компьютера с двойной плотностью. */
const LONG_SIDE = 2000;

/** Фото в форме: уже загруженное (path) или только что выбранное (file). */
export interface Photo {
  key: string;
  /** Что показать в браузере. */
  url: string;
  path?: string;
  file?: File;
}

export type PhotoProblem = 'type' | 'size' | 'broken';

function decode(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  return image
    .decode()
    .then(() => image)
    .finally(() => URL.revokeObjectURL(url));
}

/**
 * Уменьшает и пересохраняет в JPEG. Возвращает готовый файл или причину
 * отказа. longSide: лицу в кружке хватает и восьмисот точек.
 *
 * Размер передаётся полем, а не вторым числом: files.map(preparePhoto)
 * подставлял на его место номер файла, и снимок сжимался в одну точку.
 */
export async function preparePhoto(file: File, { longSide = LONG_SIDE }: { longSide?: number } = {}): Promise<File | PhotoProblem> {
  if (!PHOTO_TYPES.includes(file.type)) return 'type';
  let image: HTMLImageElement;
  try {
    image = await decode(file);
  } catch {
    return 'broken';
  }
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!width || !height) return 'broken';

  const scale = Math.min(1, longSide / Math.max(width, height));
  // Небольшой PNG или WebP не трогаем: там схемы и афиши с мелким текстом.
  if (file.type !== 'image/jpeg' && scale === 1 && file.size < 1.5 * 1024 * 1024) return file;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) return file.size > MAX_BYTES ? 'size' : file;
  // У JPEG нет прозрачности: без подложки она стала бы чёрной.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  if (!blob) return 'broken';
  if (blob.size > MAX_BYTES) return 'size';
  return new File([blob], `${file.name.replace(/\.[^.]*$/, '') || 'photo'}.jpg`, { type: 'image/jpeg' });
}

export function photoUrl(supabase: Supabase, path: string): string {
  return supabase.storage.from('card-covers').getPublicUrl(path).data.publicUrl;
}

/** Уже загруженные фото для формы правки. */
export function keptPhotos(supabase: Supabase, paths: string[]): Photo[] {
  return paths.map((path) => ({ key: path, url: photoUrl(supabase, path), path }));
}

/** Что уже доехало: после сбоя повторная отправка не грузит те же файлы снова. */
const uploaded = new WeakMap<File, string>();

/**
 * Догружает новые файлы и возвращает пути всех фото по порядку. Хотя бы
 * одно не загрузилось — причина вместо путей: сохранять половину галереи
 * нельзя.
 */
export async function uploadPhotos(supabase: Supabase, uid: string, photos: Photo[]): Promise<string[] | 'failed' | 'refused'> {
  let problem: 'failed' | 'refused' | null = null;
  const paths = await Promise.all(
    photos.map(async ({ path, file }, position) => {
      if (path || !file) return path ?? '';
      const done = uploaded.get(file);
      if (done) return done;
      // Папка автора: политика бакета пускает запись только в <uid>/.
      const target = `${uid}/${Date.now()}-${position}-${Math.round(Math.random() * 1e6)}.${coverExtension(file.name)}`;
      const { error } = await supabase.storage.from('card-covers').upload(target, file, { contentType: file.type });
      if (error) {
        console.error('card-covers upload', error.message);
        problem = isRefused(error) ? 'refused' : (problem ?? 'failed');
        return '';
      }
      uploaded.set(file, target);
      return target;
    }),
  );
  return problem ?? paths.filter(Boolean);
}

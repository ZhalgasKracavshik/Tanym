'use client';

/**
 * Фото карточки: первое становится обложкой.
 *
 * Большие снимки с телефона уменьшаются сами (lib/photos.ts), а не
 * отвергаются. Нажатие на любое фото делает его обложкой: оно перелетает
 * на большое место. Уже загруженные и новые фото лежат в одном списке.
 */

import { AnimatePresence, motion } from 'framer-motion';
import { useId, useRef, useState, type DragEvent } from 'react';
import { useStore } from '@/components/StoreProvider';
import { Icon } from '@/components/Icon';
import { haptic } from '@/lib/haptics';
import type { Dict } from '@/lib/i18n';
import { PHOTO_TYPES, preparePhoto, type Photo, type PhotoProblem } from '@/lib/photos';
import { FieldShell } from './fields';

const TEXT: Dict<{
  add: string;
  more: string;
  drop: string;
  formats: string;
  cover: string;
  makeCover: (n: number) => string;
  remove: (n: number) => string;
  replace: string;
  hint: string;
  limit: (n: number) => string;
  problem: Record<PhotoProblem, string>;
}> = {
  ru: {
    add: 'Добавить фото',
    more: 'Ещё фото',
    drop: 'или перетащите сюда',
    formats: 'JPG, PNG или WebP',
    cover: 'Обложка',
    makeCover: (n) => `Сделать фото ${n} обложкой`,
    remove: (n) => `Убрать фото ${n}`,
    replace: 'Заменить фото',
    hint: 'Нажмите на фото, чтобы сделать его обложкой',
    limit: (n) => `Помещается ${n} фото, лишние не добавлены`,
    problem: {
      type: 'Подойдут JPG, PNG и WebP',
      size: 'Файл слишком большой, даже после сжатия',
      broken: 'Не получилось открыть этот файл',
    },
  },
  kk: {
    add: 'Фото қосу',
    more: 'Тағы фото',
    drop: 'немесе осында сүйреңіз',
    formats: 'JPG, PNG немесе WebP',
    cover: 'Мұқаба',
    makeCover: (n) => `${n}-фотоны мұқаба ету`,
    remove: (n) => `${n}-фотоны алып тастау`,
    replace: 'Фотоны ауыстыру',
    hint: 'Мұқаба ету үшін фотоны басыңыз',
    limit: (n) => `${n} фото сыяды, артығы қосылмады`,
    problem: {
      type: 'JPG, PNG және WebP жарайды',
      size: 'Файл сығылғаннан кейін де тым үлкен',
      broken: 'Бұл файлды ашу мүмкін болмады',
    },
  },
  en: {
    add: 'Add photos',
    more: 'Add more',
    drop: 'or drop them here',
    formats: 'JPG, PNG or WebP',
    cover: 'Cover',
    makeCover: (n) => `Make photo ${n} the cover`,
    remove: (n) => `Remove photo ${n}`,
    replace: 'Replace the photo',
    hint: 'Tap a photo to make it the cover',
    limit: (n) => `Up to ${n} photos fit, the rest were not added`,
    problem: {
      type: 'JPG, PNG and WebP work here',
      size: 'The file is too big even after compression',
      broken: 'This file could not be opened',
    },
  },
};

let nextKey = 1;

export function PhotosField({
  label,
  hint,
  value,
  onChange,
  max = 5,
  optional = true,
  className,
}: {
  label: string;
  hint?: string;
  value: Photo[];
  onChange: (value: Photo[]) => void;
  max?: number;
  optional?: boolean;
  className?: string;
}) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const single = max === 1;
  const room = (single ? 1 : max - value.length) - busy;

  async function add(list: FileList | null | undefined) {
    const picked = [...(list ?? [])];
    if (!picked.length || room <= 0) return;
    const taken = picked.slice(0, room);
    setProblem(picked.length > taken.length ? t.limit(max) : null);
    setBusy((count) => count + taken.length);
    const ready = await Promise.all(taken.map((file) => preparePhoto(file)));
    setBusy((count) => count - taken.length);
    const good = ready.filter((item): item is File => typeof item !== 'string');
    const bad = ready.find((item): item is PhotoProblem => typeof item === 'string');
    if (bad) setProblem(t.problem[bad]);
    if (!good.length) return;
    const photos = good.map((file): Photo => ({ key: `new-${nextKey++}`, url: URL.createObjectURL(file), file }));
    onChange(single ? photos : [...value, ...photos]);
  }

  function dropFiles(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    void add(event.dataTransfer.files);
  }

  const dragging = {
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      setOver(true);
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: dropFiles,
  };

  const empty = value.length === 0 && busy === 0;
  const pick = () => inputRef.current?.click();
  const tileSize = (cover: boolean) => `aspect-[16/9] ${cover ? 'col-span-2 sm:row-span-2 sm:aspect-auto' : ''}`;

  return (
    <FieldShell id={id} label={label} hint={hint ?? (value.length > 1 ? t.hint : undefined)} error={problem} optional={optional} className={className}>
      <input
        ref={inputRef}
        id={id}
        type="file"
        multiple={!single}
        accept={PHOTO_TYPES.join(',')}
        tabIndex={-1}
        className="sr-only"
        onChange={(event) => {
          void add(event.target.files);
          event.target.value = '';
        }}
      />

      {empty ? (
        <button
          type="button"
          onClick={pick}
          {...dragging}
          className={`flex w-full items-center gap-4 rounded-[20px] p-4 text-left outline-none [--press:.985] focus-visible:ring-2 focus-visible:ring-brand sm:flex-col sm:justify-center sm:gap-3 sm:py-9 sm:text-center ${
            over ? 'bg-brand-soft' : 'bg-surface-2 hover:bg-line'
          }`}
        >
          <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-[18px] bg-surface text-brand-ink transition-transform duration-300 ease-(--ease-spring) ${over ? '-translate-y-1 scale-105' : ''}`}>
            <Icon name="image" size={24} />
          </span>
          <span>
            <span className="block text-[15px] font-bold text-ink">{t.add}</span>
            <span className="mt-0.5 block text-sm text-ink-3">
              {t.formats}
              <span className="hidden pointer-fine:inline"> {t.drop}</span>
            </span>
          </span>
        </button>
      ) : (
        <ul {...dragging} className={`grid gap-2 rounded-[20px] ${single ? '' : 'grid-cols-2 sm:grid-cols-4'} ${over ? 'outline-2 outline-offset-4 outline-brand' : ''}`}>
          <AnimatePresence initial={false} mode="popLayout">
            {value.map((photo, index) => {
              const cover = index === 0;
              return (
                <motion.li
                  key={photo.key}
                  layout
                  initial={{ opacity: 0, scale: 0.86 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.86 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                  className={`relative overflow-hidden rounded-[18px] bg-surface-2 ${single ? 'aspect-[16/9]' : tileSize(cover)}`}
                >
                  <button
                    type="button"
                    data-nopress
                    aria-label={cover ? t.replace : t.makeCover(index + 1)}
                    disabled={cover && !single}
                    onClick={() => {
                      if (single) return pick();
                      haptic();
                      onChange([photo, ...value.filter((item) => item !== photo)]);
                    }}
                    className="group absolute inset-0 rounded-[18px] outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-brand disabled:cursor-default"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- файл с устройства или публичная ссылка бакета */}
                    <img src={photo.url} alt="" className="h-full w-full object-cover" />
                    {!cover && <span aria-hidden className="absolute inset-0 bg-[#031826]/0 transition-colors duration-200 group-hover:bg-[#031826]/25" />}
                  </button>
                  {cover && !single && (
                    <motion.span layout="position" className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-full bg-glass px-3 py-1.5 text-[13px] font-bold text-ink backdrop-blur-md">
                      {t.cover}
                    </motion.span>
                  )}
                  {/* Кружок небольшой, а нажимается область 44 px. */}
                  <button
                    type="button"
                    aria-label={t.remove(index + 1)}
                    onClick={() => {
                      setProblem(null);
                      onChange(value.filter((item) => item !== photo));
                    }}
                    className="absolute right-0 top-0 grid h-11 w-11 place-items-center outline-none [--press:.86] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-[#031826]/70 text-white backdrop-blur-sm">
                      <Icon name="close" size={14} strokeWidth={2.6} />
                    </span>
                  </button>
                </motion.li>
              );
            })}
            {Array.from({ length: busy }, (_, index) => (
              <li key={`busy-${index}`} aria-hidden className={`aj-skeleton rounded-[18px] ${single ? 'aspect-[16/9]' : tileSize(value.length === 0 && index === 0)}`} />
            ))}
            {!single && room > 0 && (
              <motion.li key="add" layout transition={{ type: 'spring', stiffness: 420, damping: 36 }} className={tileSize(false)}>
                <button
                  type="button"
                  onClick={pick}
                  className={`grid h-full w-full place-items-center content-center gap-1 rounded-[18px] text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-brand hover:text-ink ${over ? 'bg-brand-soft' : 'bg-surface-2 hover:bg-line'}`}
                >
                  <Icon name="plus" size={22} />
                  <span className="text-[13px] font-semibold">{t.more}</span>
                </button>
              </motion.li>
            )}
          </AnimatePresence>
        </ul>
      )}
    </FieldShell>
  );
}

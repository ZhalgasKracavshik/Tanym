/**
 * Обложка материала архива: сборник с экзамена вместо картинки.
 *
 * У заданий нет фотографий, а выдумывать их незачем: сборники узнают по
 * слову на обложке, цвету и году. Рисунок внизу подсказывает, что внутри:
 * бланк ответов, чертёж, текст с выделенной строкой, график, тетрадь.
 * Всё считается от ширины, поэтому обложка одинакова в списке и на странице.
 */

import { ViewTransition, type ReactNode } from 'react';
import type { ArchiveCategory } from '@/lib/archive';
import type { Dict, Language } from '@/lib/i18n';

const WORD: Dict<Record<ArchiveCategory, string>> = {
  ru: { ent: 'ЕНТ', olympiad: 'Олим\u00adпиада', ielts: 'IELTS', sat: 'SAT', 'sor-soch': 'ТЖБ БЖБ' },
  kk: { ent: 'ҰБТ', olympiad: 'Олим\u00adпиада', ielts: 'IELTS', sat: 'SAT', 'sor-soch': 'ТЖБ БЖБ' },
  en: { ent: 'UNT', olympiad: 'Olym\u00adpiad', ielts: 'IELTS', sat: 'SAT', 'sor-soch': 'Term tests' },
};

/** Цвет бумаги и чернил. Чернила подобраны под бумагу: слово читается и в списке. */
const LOOK: Record<ArchiveCategory, { paper: string; ink: string; word: string }> = {
  ent: { paper: '#0b5f7a', ink: '#ffffff', word: 'text-[30cqw]' },
  olympiad: { paper: '#2f6fe0', ink: '#ffffff', word: 'text-[19cqw]' },
  ielts: { paper: '#c8406e', ink: '#ffffff', word: 'text-[24cqw]' },
  sat: { paper: '#ffb21c', ink: '#3a2500', word: 'text-[33cqw]' },
  'sor-soch': { paper: '#14804f', ink: '#ffffff', word: 'text-[22cqw]' },
};

/** Рисунок в нижней половине: поле 100 на 62, линии цветом чернил. */
const DRAWING: Record<ArchiveCategory, ReactNode> = {
  // Бланк ответов: в каждой строке закрашен один кружок.
  ent: [1, 3, 0, 2].map((answer, row) =>
    [0, 1, 2, 3, 4].map((column) => (
      <circle key={`${row}-${column}`} cx={12 + column * 19} cy={8 + row * 15.5} r={5.4} fill={column === answer ? 'currentColor' : 'none'} />
    )),
  ),
  // Чертёж: треугольник, вписанная окружность и высота.
  olympiad: (
    <>
      <path d="M8 57 38 4l54 53Z" />
      <circle cx="42.6" cy="36.8" r="20.2" opacity=".55" />
      <path d="M38 4v53M38 50h7v7" opacity=".55" />
    </>
  ),
  // Текст, в котором одна строка подчёркнута маркером.
  ielts: (
    <>
      <path d="M6 32h62" strokeWidth="11" opacity=".32" strokeLinecap="butt" />
      <path d="M6 6h84M6 19h72M6 32h62M6 45h84M6 58h40" />
    </>
  ),
  // График: оси, парабола и касательная.
  sat: (
    <>
      <path d="M10 2v56h84" opacity=".55" />
      <path d="M20 10c9 54 41 54 56 0" />
      <path d="M46 57 94 9" opacity=".55" />
      <circle cx="59" cy="44" r="4.6" fill="currentColor" stroke="none" />
    </>
  ),
  // Лист в клетку и отметка «верно».
  'sor-soch': (
    <>
      <path d="M4 6h92M4 23h92M4 40h92M4 57h92M12 0v62M31 0v62M50 0v62M69 0v62M88 0v62" opacity=".34" strokeWidth="1.6" />
      <path d="m30 33 15 15 30-34" strokeWidth="6" />
    </>
  ),
};

export function Booklet({
  category,
  year,
  lang,
  className = '',
  morph,
}: {
  category: ArchiveCategory;
  year: number | null;
  lang: Language;
  /** Ширина. Высота считается сама. */
  className?: string;
  /** Имя перехода: обложка перетекает из списка в шапку страницы. */
  morph?: string;
}) {
  const look = LOOK[category];
  const cover = (
    <span
      aria-hidden
      className={`relative block aspect-[3/4] shrink-0 [container-type:inline-size] ${className}`}
    >
      {/* Страницы выглядывают из-под обложки справа и снизу. */}
      <span className="absolute inset-0 translate-x-[3cqw] translate-y-[2.5cqw] rounded-[4cqw_9cqw_9cqw_4cqw] bg-[#cfdde1]" />
      <span className="absolute inset-0 translate-x-[1.5cqw] translate-y-[1.2cqw] rounded-[4cqw_9cqw_9cqw_4cqw] bg-[#f3f8f9]" />
      <span
        className="absolute inset-0 overflow-hidden rounded-[4cqw_9cqw_9cqw_4cqw]"
        style={{ background: look.paper, color: look.ink }}
      >
        {/* Корешок: тёмная полоса и блик на сгибе. */}
        <span className="absolute inset-y-0 left-0 w-[7cqw] bg-black/15" />
        <span className="absolute inset-y-0 left-[7cqw] w-[1.6cqw] bg-white/20" />
        <span className="absolute inset-y-[9cqw] left-[17cqw] right-[9cqw] flex flex-col justify-between">
          <span className={`block font-extrabold uppercase leading-[.92] tracking-[-0.04em] ${look.word}`}>{WORD[lang][category]}</span>
          <span className="block">
            <svg viewBox="0 0 100 62" className="w-full" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
              {DRAWING[category]}
            </svg>
            {year && <span className="mt-[7cqw] block text-[14cqw] font-bold leading-none tracking-[-0.02em]">{year}</span>}
          </span>
        </span>
      </span>
    </span>
  );
  if (!morph) return cover;
  return (
    <ViewTransition name={morph} share="morph" default="none">
      {cover}
    </ViewTransition>
  );
}

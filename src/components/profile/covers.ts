/**
 * Обложки профиля — полоса над аватаром.
 *
 * Только готовые варианты: свои картинки на пилоте не загружаются, а
 * пустая полоса без обложки выглядела бы недоделанной. Рисуются CSS, без
 * файлов: работают в обеих темах и ничего не весят.
 */

export type CoverStyle = 'indigo' | 'waves' | 'circles' | 'stars';

export const COVERS: { id: CoverStyle; title: Record<'ru' | 'kk' | 'en', string>; background: string }[] = [
  {
    id: 'indigo',
    title: { ru: 'Индиго', kk: 'Индиго', en: 'Indigo' },
    background:
      'radial-gradient(rgba(255,255,255,.10) 1px, transparent 1.2px) 0 0/16px 16px, linear-gradient(120deg, #1f1b4e 0%, #2e2785 55%, #4338ca 100%)',
  },
  {
    id: 'waves',
    title: { ru: 'Волны', kk: 'Толқын', en: 'Waves' },
    background:
      'repeating-radial-gradient(circle at 0% 120%, rgba(255,255,255,.10) 0 2px, transparent 2px 22px), linear-gradient(120deg, #0f4c5c 0%, #1c7466 60%, #2b9b88 100%)',
  },
  {
    id: 'circles',
    title: { ru: 'Круги', kk: 'Шеңбер', en: 'Circles' },
    background:
      'radial-gradient(circle at 85% 30%, rgba(255,255,255,.16) 0 18%, transparent 18.5%), radial-gradient(circle at 15% 90%, rgba(255,255,255,.10) 0 24%, transparent 24.5%), linear-gradient(120deg, #6b2150 0%, #b0406a 100%)',
  },
  {
    id: 'stars',
    title: { ru: 'Созвездие', kk: 'Шоқжұлдыз', en: 'Stars' },
    background:
      'radial-gradient(1.5px 1.5px at 20% 30%, #f4c150 50%, transparent 51%), radial-gradient(1.5px 1.5px at 70% 60%, #fff 50%, transparent 51%), radial-gradient(1px 1px at 45% 80%, #fff 50%, transparent 51%), radial-gradient(1px 1px at 85% 20%, #f4c150 50%, transparent 51%), radial-gradient(1px 1px at 35% 55%, #fff 50%, transparent 51%), linear-gradient(160deg, #0d0c18 0%, #1c1946 60%, #2b2468 100%)',
  },
];

export function coverFor(id: string | null | undefined): string {
  return (COVERS.find((cover) => cover.id === id) ?? COVERS[0]).background;
}

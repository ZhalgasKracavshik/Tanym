/**
 * Город фоном «визитки» (школа, профиль): кладётся в контейнер с
 * `relative isolate overflow-hidden`, содержимое остаётся поверх. Слева кадр
 * затемнён, чтобы белый текст читался и днём, и ночью.
 */

import { CityArt, type CityShot } from './CityArt';

export function CityBackdrop({ shot = 'wide' }: { shot?: CityShot }) {
  return (
    <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
      <CityArt shot={shot} className="h-full w-full" imgClassName="aj-drift" />
      <span className="absolute inset-0 bg-[linear-gradient(90deg,rgb(3_38_52/.86),rgb(3_38_52/.52)_55%,rgb(3_38_52/.22))]" />
    </div>
  );
}

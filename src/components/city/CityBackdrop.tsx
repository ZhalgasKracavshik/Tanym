/**
 * Город фоном «визитки» (школа, профиль): кладётся в контейнер с
 * `relative isolate overflow-hidden`, содержимое остаётся поверх. Слева и
 * снизу кадр затемнён, чтобы белый текст читался и днём, и ночью.
 */

import { CityArt, type CityShot } from './CityArt';

export function CityBackdrop({ shot = 'wide' }: { shot?: CityShot }) {
  return (
    <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
      <CityArt shot={shot} className="h-full w-full" imgClassName="aj-drift" />
      <span className="absolute inset-0 bg-[linear-gradient(0deg,rgb(3_38_52/.5),transparent_62%),linear-gradient(90deg,rgb(3_38_52/.82),rgb(3_38_52/.46)_55%,rgb(3_38_52/.18))]" />
    </div>
  );
}

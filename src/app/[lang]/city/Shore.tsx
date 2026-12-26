import { CityArt } from '@/components/city/CityArt';
import s from './city.module.css';

/** Море и размытый город: видны сразу, пока сервер и 3D собирают настоящий. */
export function Shore() {
  return (
    <div className={s.shore} aria-hidden>
      <CityArt shot="grow1" sizes="200vw" priority className={s.backdrop} />
    </div>
  );
}

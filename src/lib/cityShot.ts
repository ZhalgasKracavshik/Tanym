/**
 * Какой кадр города стоит на обложке события.
 *
 * Район выбирает та же функция, что строит город ученика (districtFor):
 * карточка сразу показывает, какое здание вырастет за это событие. Ракурс
 * берётся по id, чтобы соседние карточки реже повторялись. У академии их
 * шесть, а не три: туда попадает большинство олимпиад.
 */

import type { CityShot } from '@/components/city/CityArt';
import type { SchoolEvent } from './events';
import type { Listing, ListingType } from './listings';
import { districtFor, type District } from './city';

export function eventDistrict(event: Pick<SchoolEvent, 'title' | 'subjectId'>): District {
  return districtFor(event.subjectId ?? null, event.title);
}

function shot(district: number, id: string): CityShot {
  let sum = 0;
  for (const char of id) sum = (sum * 31 + char.charCodeAt(0)) % 9973;
  return `d${district}${sum % (district === 0 ? 6 : 3)}` as CityShot;
}

/** Здание района: первый уровень, с которого оно и начнёт расти. */
export const buildingShot = (district: number) => `d${district}0` as CityShot;

export function eventShot(event: Pick<SchoolEvent, 'id' | 'title' | 'subjectId'>): CityShot {
  return shot(eventDistrict(event), event.id);
}

const LISTING_DISTRICT: Record<ListingType, District> = {
  'school-club': 6,
  'teacher-course': 0,
  'student-service': 5,
  'external-center': 2,
};

/** Кадр для объявления без своей картинки: по направлению, а если оно незнакомо, по виду. */
export function listingShot({ id, type, title, category }: Pick<Listing, 'id' | 'type' | 'title' | 'category'>): CityShot {
  const text = `${category} ${title}`;
  const known = districtFor(null, text);
  return shot(known || (/математ|math/i.test(text) ? 0 : LISTING_DISTRICT[type] ?? 0), id);
}
